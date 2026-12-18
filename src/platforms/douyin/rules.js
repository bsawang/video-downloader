import { parseLooseJSON } from "../../kernel/extract.js";

// 详情弹层右侧「作者作品」列表的卡片没有 id 属性，内部 a 也没有 href（SPA onClick 跳转），
// 卡片数据只存在于 React fiber 的 memoizedProps.awemeInfo（camelCase，与接口原始 JSON 不同构）。
export function readAwemeInfo(el) {
  const host = el.querySelector("a") || el;
  const key = Object.keys(host).find((k) => k.startsWith("__reactFiber$"));
  if (!key) return null;
  let fiber = host[key];
  for (let i = 0; fiber && i < 15; i++, fiber = fiber.return) {
    const info = fiber.memoizedProps && fiber.memoizedProps.awemeInfo;
    if (info && info.awemeId) return info;
  }
  return null;
}

export function readFiberAwemeId(el) {
  const info = readAwemeInfo(el);
  return info ? String(info.awemeId) : null;
}

// creator 发布页「选择音乐」面板：每张配乐卡片的组件 props 里直接带着 CDN 原声地址
// （play_url，实测两种形态：/obj/ies-music/<id>.mp3 与无扩展名的 /obj/tos-cn-ve-2774/<hash>），
// 正在试听/已选用的那一行 isSelected 为 true，其余为 false。
export function readCreatorMusic(el) {
  const host = el.querySelector('[class*="cover-container-"]') || el;
  const key = Object.keys(host).find((k) => k.startsWith("__reactFiber$"));
  if (!key) return null;
  let fiber = host[key];
  for (let i = 0; fiber && i < 12; i++, fiber = fiber.return) {
    const p = fiber.memoizedProps;
    if (!p || typeof p.play_url !== "string" || !p.play_url) continue;
    return {
      id: String(p.id || p.play_url),
      title: String(p.title || ""),
      author: String(p.author || ""),
      url: p.play_url,
      selected: p.isSelected === true,
    };
  }
  return null;
}

// 试听行同时有 active 边框标记，props 读不到时用它兜底（类名带哈希，只能前缀匹配）
export function isCreatorMusicTarget(el, music) {
  if (!music) return false;
  if (music.selected) return true;
  return !!el.querySelector('[class*="playing-border"][class*="active-"]');
}

// 图文作品（awemeType 68）：卡片 props 的 images 里每张图 urlList = [webp, webp(另一节点), jpeg]，
// 实测三者分辨率一致（如 1440×2560），webp 体积约为 jpeg 的 1/3，所以优先 webp。
export function readNoteImages(el) {
  const info = readAwemeInfo(el);
  if (!info || !Array.isArray(info.images) || !info.images.length) return null;
  const urls = info.images
    .map((im) => {
      const list = (im && im.urlList) || [];
      return list.find((u) => /\.webp(?:[?#]|$)/i.test(String(u))) || list[0] || "";
    })
    .filter(Boolean);
  if (!urls.length) return null;
  return {
    id: String(info.awemeId),
    title: String(info.desc || ""),
    author: (info.authorInfo && info.authorInfo.nickname) || "",
    urls,
  };
}

// 文字大按钮只属于「详情播放」：信息流的每个卡片都有自己的播放器（精选页就有一堆
// basePlayerContainer），光看播放器结构分不开，必须认弹层容器或独立详情页路径。
export function inDetailPlayback(el) {
  if (el.closest('[data-e2e="modal-video-container"]')) return true;
  const path = (globalThis.location && globalThis.location.pathname) || "";
  return /^\/(?:video|note)\/\d+/.test(path);
}

// 抖音的全部平台差异集中在此文件。kernel 不得引用本文件的任何字符串。
export const sources = [
  {
    id: "network",
    priority: 0,
    reachableInPage: true,
    match: () => true,
    extract: parseLooseJSON,
  },
];

export const rules = {
  id: "douyin",
  matches: ["*://*.douyin.com/*"],
  cdnPattern: /douyinvod\.com/,
  perfPattern: /douyinvod\.com\/.*\/video\//,
  ssrSelector: "script#RENDER_DATA",
  qualityMap: {},
  isVideo: (o) => !!(o && o.aweme_id && o.video && o.video.bit_rate && o.video.bit_rate.length),
  anchors: [
    {
      selector: "[data-aweme-id]",
      idFrom: { type: "attr", name: "data-aweme-id" },
      kind: "card",
      mount: [".videoImage", "self"],
    },
    {
      selector: '[id^="waterfall_item_"]',
      idFrom: { type: "idPrefix", prefix: "waterfall_item_" },
      kind: "card",
      mount: [".videoImage", "self"],
    },
    {
      selector: '[class*="video_"]',
      idFrom: { type: "className", pattern: /video_(\d+)/ },
      kind: "detail",
      gate: inDetailPlayback,
      // 弹层的滑动容器恒为整屏宽；右侧面板展开后收窄的是播放器，按钮必须挂在播放器盒子里才跟着动
      mount: [".videoImage", ".douyin-player-video-container", ".basePlayerContainer", "self"],
      // 播放控制条恒占底部 48px（xgplayer-controls），按钮压在控制条上会挡住倍速/清屏；
      // 右侧 45px 是「听抖音/分享/更多…」图标列，right:72 让按钮整体退到图标列左侧
      pos: { right: 72, bottom: 64 },
    },
    {
      selector: "video",
      idFrom: { type: "mediaSrc", pattern: /__vid=(\d+)/ },
      kind: "detail",
      gate: inDetailPlayback,
      resolve: (el) =>
        el.closest(".douyin-player-video-container") || el.closest(".basePlayerContainer") || el.parentElement,
      mount: [".videoImage", "self"],
      pos: { right: 72, bottom: 64 },
    },
    {
      selector: 'ul[data-e2e="scroll-list"] > li',
      pageScope: /^\/user\//,
      note: true,
      idFrom: { type: "innerHref", selector: 'a[href*="/note/"]', pattern: /\/note\/(\d+)/ },
      kind: "card",
      // 与视频卡片同一套挂载链：图文卡片没有 .videoImage，最终落到相对定位的 <a>
      mount: [".videoImage", "self", 'a[href*="/note/"]'],
    },
    {
      selector: 'ul[data-e2e="scroll-list"] > li',
      pageScope: /^\/user\//,
      idFrom: { type: "innerHref", selector: 'a[href*="/video/"]', pattern: /\/video\/(\d+)/ },
      kind: "card",
      mount: [".videoImage", "self", 'a[href*="/video/"]'],
    },
    {
      selector: '[data-e2e="author-card-list"] li',
      idFrom: readFiberAwemeId,
      kind: "card",
      mount: ["self"],
    },
    {
      // creator 发布页配乐面板：只给正在试听的那一行挂按钮，整列不嗅探。
      // 按钮挂在封面角上——卡片内只有封面是定位元素，挂在别处绝对定位会跑到页面左上角。
      selector: '[class*="card-wrapper-"]',
      pageScope: /^\/creator-micro\//,
      music: true,
      idFrom: (el) => {
        const music = readCreatorMusic(el);
        return isCreatorMusicTarget(el, music) ? music.id : null;
      },
      kind: "card",
      mount: ['[class*="cover-container-"]'],
    },
  ],
  fallback: { title: "抖音视频", author: "当前播放", label: "当前清晰度" },
};
