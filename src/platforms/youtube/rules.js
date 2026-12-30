// YouTube（www.youtube.com）的全部平台常量集中在此文件。kernel 不得引用本文件的任何字符串。
// 播放页内联的 ytInitialPlayerResponse 已只下发 SABR，逐档直链要自己问 InnerTube（见 adapter）。
const YT_ID = /[?&]v=([A-Za-z0-9_-]{11})/;
const YT_SHORTS_ID = /\/shorts\/([A-Za-z0-9_-]{11})/;

export function ytVideoIdFromUrl(href) {
  const s = String(href || "");
  const m = s.match(YT_ID) || s.match(YT_SHORTS_ID);
  return m ? m[1] : null;
}

export function ytCurrentVideoId(loc = globalThis.location) {
  return ytVideoIdFromUrl(((loc && loc.pathname) || "") + ((loc && loc.search) || ""));
}

// 新版首页/相关推荐用 yt-lockup-view-model，Shorts 货架用 ytm-shorts-lockup-view-model，
// 搜索结果仍有 ytd-video-renderer；频道、播放列表等卡片内部没有视频链接，自然取不到 id。
export function ytCardVideoId(el) {
  if (!el || typeof el.querySelectorAll !== "function") return null;
  for (const a of el.querySelectorAll("a[href]")) {
    const id = ytVideoIdFromUrl(a.getAttribute("href"));
    if (id) return id;
  }
  return null;
}

export function ytCardTitle(el) {
  if (!el || !el.querySelector) return "";
  for (const sel of ["#video-title", "yt-formatted-string#video-title", "h3", ".ytLockupMetadataViewModelTitle"]) {
    const node = el.querySelector(sel);
    const text = node && String(node.textContent || "").trim();
    if (text) return text;
  }
  const img = el.querySelector("img[alt]");
  return (img && String(img.getAttribute("alt") || "").trim()) || "";
}

export function ytPageTitle() {
  return String((globalThis.document && globalThis.document.title) || "").replace(/\s*-\s*YouTube\s*$/, "");
}

export const ytRules = {
  id: "youtube",
  matches: ["*://www.youtube.com/*", "*://youtube.com/*"],
  cdnPattern: /googlevideo\.com/,
  ssrSelector: null,
  perfPattern: null,
  qualityMap: {},
  isVideo: (o) => !!(o && o.videoId),
  fallback: { title: "YouTube 视频", author: "当前播放", label: "当前清晰度" },
};
