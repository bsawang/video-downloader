// YouTube 下载点标准化：播放页、Shorts 与卡片列表拆成独立下载点。
import { ytCardVideoId, ytCurrentVideoId } from "./rules.js";
import { ytResolveDownload, ytSourceUrl, ytStub } from "./toolkit.js";

const YT_VIDEO_META = ["title", "author", "platform", "id", "quality", "kind", "published"];
const ytVideoBase = {
  type: "video",
  label: "视频",
  metaTags: YT_VIDEO_META,
  resolve: ytResolveDownload,
  sourceUrl: ytSourceUrl,
  stub: ytStub,
};

export const ytDownloadPoints = [
  {
    ...ytVideoBase,
    id: "video-watch",
    page: { id: "watch", path: /^\/watch/ },
    dom: {
      anchors: [
        {
          selector: "#movie_player",
          idFrom: () => ytCurrentVideoId(),
          kind: "detail",
          mount: ["self"],
          // 右上角是播放器信息条（悬浮时才出，且在左上），12px 内缩不压底部控制条
          pos: { top: 12, right: 12 },
        },
      ],
    },
  },
  {
    ...ytVideoBase,
    id: "video-shorts",
    page: { id: "shorts", path: /^\/shorts/ },
    dom: {
      anchors: [
        {
          // Shorts 页的 #movie_player 是 0×0 隐藏节点，实际播放器是竖屏 #shorts-player。
          // 顶部 12px 一排是站点控件（左：播放/静音，右：全屏等），按钮下移让开它们的 48px 高度
          selector: "#shorts-player",
          idFrom: () => ytCurrentVideoId(),
          kind: "detail",
          mount: ["self"],
          pos: { top: 70, right: 12 },
        },
      ],
    },
  },
  {
    ...ytVideoBase,
    id: "video-card",
    page: { id: "all" },
    dom: {
      anchors: [
        // 卡片按钮常显：hover 预览是覆盖在缩略图上的全局层（#video-preview），
        // 指针进入预览层后卡片不再 :hover，hover 揭示会把按钮藏掉
        {
          selector: "yt-lockup-view-model",
          idFrom: ytCardVideoId,
          kind: "card",
          mount: ["yt-thumbnail-view-model", "self"],
          alwaysShow: true,
        },
        {
          // Shorts 货架把卡片包在带 transform 的横向滚动容器里，卡片内的按钮压不过
          // 全局预览层，必须挂到页面级浮层（overlay）才能保持可见可点
          selector: "ytm-shorts-lockup-view-model",
          idFrom: ytCardVideoId,
          kind: "card",
          mount: ["yt-thumbnail-view-model", "self"],
          alwaysShow: true,
          overlay: true,
        },
        {
          selector: "ytd-video-renderer",
          idFrom: ytCardVideoId,
          kind: "card",
          mount: ["#thumbnail", "self"],
          alwaysShow: true,
        },
        {
          selector: "ytd-compact-video-renderer",
          idFrom: ytCardVideoId,
          kind: "card",
          mount: ["#thumbnail", "self"],
          alwaysShow: true,
        },
        {
          selector: "ytd-reel-item-renderer",
          idFrom: ytCardVideoId,
          kind: "card",
          mount: ["#thumbnail", "self"],
          alwaysShow: true,
          overlay: true,
        },
      ],
    },
  },
];
