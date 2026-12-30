// 抖音下载点标准化：每个下载点包含类型、页面范围、DOM 锚点、取链方法、元数据列表。
import { inDetailPlayback, readFiberAwemeId, readCreatorMusic, isCreatorMusicTarget } from "./rules.js";
import {
  douyinResolveVideo,
  douyinResolveImage,
  douyinResolveAudio,
  douyinVideoUrl,
  douyinNoteUrl,
  douyinCurrentUrl,
  douyinMusicItem,
  douyinNoteItem,
} from "./toolkit.js";

const DOUYIN_VIDEO_META = ["title", "author", "platform", "id", "quality", "kind", "published"];
const DOUYIN_IMAGE_META = ["title", "author", "platform", "id", "kind"];
const DOUYIN_AUDIO_META = ["title", "author", "platform", "id", "kind", "music"];

const douyinVideoBase = {
  type: "video",
  label: "视频",
  metaTags: DOUYIN_VIDEO_META,
  resolve: douyinResolveVideo,
  sourceUrl: douyinVideoUrl,
};

const detailAnchors = [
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
];

export const douyinDownloadPoints = [
  {
    ...douyinVideoBase,
    id: "video-card",
    page: { id: "all" },
    dom: {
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
          selector: '[data-e2e="author-card-list"] li',
          idFrom: readFiberAwemeId,
          kind: "card",
          mount: ["self"],
        },
      ],
    },
  },
  {
    ...douyinVideoBase,
    id: "video-user-list",
    page: { id: "user", path: /^\/user\// },
    dom: {
      anchors: [
        {
          selector: 'ul[data-e2e="scroll-list"] > li',
          idFrom: { type: "innerHref", selector: 'a[href*="/video/"]', pattern: /\/video\/(\d+)/ },
          kind: "card",
          mount: [".videoImage", "self", 'a[href*="/video/"]'],
        },
      ],
    },
  },
  {
    ...douyinVideoBase,
    id: "video-detail",
    page: { id: "all" },
    dom: { anchors: detailAnchors },
  },
  {
    id: "image-card",
    type: "image",
    label: "图片",
    metaTags: DOUYIN_IMAGE_META,
    resolve: douyinResolveImage,
    sourceUrl: douyinNoteUrl,
    stub: douyinNoteItem,
    page: { id: "user", path: /^\/user\// },
    dom: {
      anchors: [
        {
          selector: 'ul[data-e2e="scroll-list"] > li',
          note: true,
          idFrom: { type: "innerHref", selector: 'a[href*="/note/"]', pattern: /\/note\/(\d+)/ },
          kind: "card",
          // 与视频卡片同一套挂载链：图文卡片没有 .videoImage，最终落到相对定位的 <a>
          mount: [".videoImage", "self", 'a[href*="/note/"]'],
        },
      ],
    },
  },
  {
    id: "audio-creator",
    type: "audio",
    label: "配乐",
    metaTags: DOUYIN_AUDIO_META,
    resolve: douyinResolveAudio,
    sourceUrl: douyinCurrentUrl,
    stub: douyinMusicItem,
    page: { id: "creator", path: /^\/creator-micro\// },
    dom: {
      anchors: [
        {
          // creator 发布页配乐面板：只给正在试听的那一行挂按钮，整列不嗅探。
          // 按钮挂在封面角上——卡片内只有封面是定位元素，挂在别处绝对定位会跑到页面左上角。
          selector: '[class*="card-wrapper-"]',
          music: true,
          idFrom: (el) => {
            const music = readCreatorMusic(el);
            return isCreatorMusicTarget(el, music) ? music.id : null;
          },
          kind: "card",
          mount: ['[class*="cover-container-"]'],
        },
      ],
    },
  },
];
