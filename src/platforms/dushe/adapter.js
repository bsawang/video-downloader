import { dusheRules, dusheTitle, dusheQualityLabel } from "./rules.js";
import { parsePlaylist } from "../../kernel/hls.js";
import { sanitizeName } from "../../kernel/extract.js";
import { hlsPlan } from "../../kernel/plan.js";
import { defineAdapter, defineDownloadPoints } from "../../adapter-kit/define-adapter.js";

// 播放地址带签名（绑定路径 + timestamp），换集或刷新都会变，只保留最新一条
const state = { playlist: "", segmentOrigin: "" };

export function dusheOnPlaylist(url) {
  if (url) state.playlist = url;
}

// 清单源和分片源不是同一台机器：清单源对分片只回 3 字节 "OK"，
// 必须记住播放器实际请求分片用的源，下载时把相对地址换过去
export function dusheOnSegment(url) {
  const text = String(url || "");
  if (!/^https?:\/\//i.test(text)) return;
  try {
    state.segmentOrigin = new URL(text).origin;
  } catch (e) {}
}

function fileName(item, stream) {
  return sanitizeName((item.title || "视频") + "_" + (stream.label || "")) + ".ts";
}

// 点击时现取清单：签名过期在下载前就报出来，不用等分片全挂
export async function dusheLoadItem(videoId, store) {
  const playlist = state.playlist;
  if (!playlist) throw new Error("还没拿到播放地址，请先播放几秒再试");
  if (!state.segmentOrigin) throw new Error("还没加载到视频分片，请先播放几秒再试");
  const resp = await fetch(playlist, { credentials: "omit" });
  if (!resp.ok) {
    throw new Error(resp.status === 403 ? "视频地址已过期，请刷新页面" : "HTTP " + resp.status);
  }
  parsePlaylist(await resp.text(), playlist);
  const item = {
    videoId,
    title: dusheTitle(),
    author: "",
    streams: [{ label: dusheQualityLabel(globalThis.document), url: playlist }],
  };
  if (store) store.upsert(item);
  return item;
}

export function dusheResolveDownload(item, stream) {
  return hlsPlan({
    kind: "video",
    playlist: stream.url,
    segmentOrigin: state.segmentOrigin,
    credentials: "omit",
    filename: fileName(item, stream),
  });
}

export const dusheAdapter = defineAdapter({
  ...dusheRules,
  label: "毒舌电影",
  sources: [],
  // 下载点标准化：毒舌电影只有视频下载点，且没有作者与发布时间
  downloadPoints: defineDownloadPoints({
    video: {
      label: "视频",
      metaTags: ["title", "platform", "id", "quality", "kind"],
      sourceUrl: () => {
        try {
          return String((globalThis.location && globalThis.location.href) || "");
        } catch (e) {
          return "";
        }
      },
    },
  }),
  // 详情页只挂一个占位条目，档位等点击时现取（见 loadItem）
  stub: (videoId) => ({ videoId, title: dusheTitle(), author: "", streams: [] }),
  loadItem: dusheLoadItem,
  onPlaylist: dusheOnPlaylist,
  onSegment: dusheOnSegment,
  resolveDownload: dusheResolveDownload,
  filename: fileName,
  streamToDisk: true,
});
