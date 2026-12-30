// 毒舌电影站点适配工具集：站点级能力封装，供该站点的下载点复用。
import { dusheQualityLabel, dusheTitle } from "./rules.js";
import { parsePlaylist } from "../../kernel/hls.js";
import { sanitizeName } from "../../standard/extract.js";
import { hlsPlan } from "../../standard/plan.js";
import { currentUrl } from "../../standard/url.js";

// 播放地址带签名（绑定路径 + timestamp），换集或刷新都会变，只保留最新一条
const state = { playlist: "", segmentOrigin: "" };

export function dusheGetUserInfo() {
  return { id: "", name: "" };
}

export function dusheSourceUrl() {
  return currentUrl();
}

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

export function dusheFilename(item, stream) {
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
    filename: dusheFilename(item, stream),
  });
}

export function dusheStub(videoId) {
  return { videoId, title: dusheTitle(), author: "", streams: [] };
}
