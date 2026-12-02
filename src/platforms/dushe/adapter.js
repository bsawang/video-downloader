import { dusheRules, dusheTitle, dusheQualityLabel } from "./rules.js";
import { parsePlaylist } from "../../kernel/hls.js";
import { sanitizeName } from "../../kernel/extract.js";

// 播放地址带签名（绑定路径 + timestamp），换集或刷新都会变，只保留最新一条
const state = { playlist: "" };

export function dusheOnPlaylist(url) {
  if (url) state.playlist = url;
}

function fileName(item, stream) {
  return sanitizeName((item.title || "视频") + "_" + (stream.label || "")) + ".ts";
}

// 点击时现取清单：签名过期在下载前就报出来，不用等分片全挂
export async function dusheLoadItem(videoId, store) {
  const playlist = state.playlist;
  if (!playlist) throw new Error("还没拿到播放地址，请先播放几秒再试");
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
  return {
    merge: "hls",
    playlist: stream.url,
    credentials: "omit",
    filename: fileName(item, stream),
  };
}

export const dusheAdapter = {
  ...dusheRules,
  sources: [],
  // 详情页只挂一个占位条目，档位等点击时现取（见 loadItem）
  stub: (videoId) => ({ videoId, title: dusheTitle(), author: "", streams: [] }),
  loadItem: dusheLoadItem,
  onPlaylist: dusheOnPlaylist,
  resolveDownload: dusheResolveDownload,
  filename: fileName,
  streamToDisk: true,
};
