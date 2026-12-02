// 毒舌电影（dushe03）播放页：xgplayer + xgplayer-hls，MSE 播放（<video src="blob:">），
// 播放地址只出现在网络请求里，靠 kernel 的 hook 嗅探（见 adapter.onPlaylist）。

// 地址形如 /play/54942-41-1519053.html，取整段作为 videoId（同一集才复用下载地址）
export function dusheVideoId(loc = globalThis.location) {
  const m = String((loc && loc.pathname) || "").match(/\/play\/([\d-]+)\.html/);
  return m ? m[1] : null;
}

// 站点只有一路码率，档位按播放器实际分辨率取，取不到时按详情页常见档位兜底
export function dusheQualityLabel(doc) {
  const video = doc && doc.querySelector ? doc.querySelector("video") : null;
  const width = (video && video.videoWidth) || 0;
  if (width >= 1400) return "1080p";
  if (width >= 900) return "720p";
  return width > 0 ? width + "p" : "1080p";
}

export function dusheTitle(doc = globalThis.document) {
  const full = String((doc && doc.title) || "").trim();
  const h1 = doc && doc.querySelector ? doc.querySelector("h1") : null;
  const head = (h1 && String(h1.textContent || "").trim()) || "";
  const base = head || full.replace(/\s*[-_|]\s*毒舌电影\s*$/, "").trim();
  return base || "视频";
}

export const dusheRules = {
  id: "dushe",
  // 只放这一个站点：其他站点还没验证过，不要扩大匹配范围
  matches: ["*://www.dushe03.com/*"],
  anchors: [
    {
      selector: ".xgplayer",
      idFrom: () => dusheVideoId(),
      kind: "detail",
      pageScope: /^\/play\//,
      // 播放器盒子是 position:relative，按钮直接挂在里面
      mount: ["self"],
      // 底部是控制条，按钮放在控制条上方
      pos: { right: 16, bottom: 64 },
    },
  ],
  fallback: { title: "当前视频", author: "", label: "当前清晰度" },
};
