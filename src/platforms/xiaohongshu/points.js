// 小红书下载点标准化：视频详情与卡片列表拆成独立下载点。
import { xhsIsVideoNote, xhsNoteIdFromPath, xhsStateNote } from "./rules.js";
import { xhsResolveDownload, xhsSourceUrl, xhsStub } from "./toolkit.js";

const XHS_VIDEO_META = ["title", "author", "platform", "id", "quality", "kind", "published"];

export const xhsDownloadPoints = [
  {
    id: "video-detail",
    type: "video",
    label: "视频",
    metaTags: XHS_VIDEO_META,
    resolve: xhsResolveDownload,
    sourceUrl: xhsSourceUrl,
    stub: xhsStub,
    page: { id: "detail", path: /^\/(?:explore|discovery\/item|red_video)\/[0-9A-Za-z]{24}/ },
    dom: {
      anchors: [
        {
          selector: "#noteContainer",
          // 图文笔记没有播放器可下，等 noteDetailMap 就绪后只认 video 类型；
          // 新版弹层从接口取数据、不写 __INITIAL_STATE__，此时按容器里是否已有播放器判断；
          // .player-container 比 video 先插入，等 video 会白等一次站点取流
          idFrom: (el) => {
            const loc = globalThis.location;
            const id = xhsNoteIdFromPath(loc && loc.pathname);
            if (!id) return null;
            if (xhsIsVideoNote(xhsStateNote(id))) return id;
            return el && el.querySelector && el.querySelector(".player-container, .video-player-media, video")
              ? id
              : null;
          },
          kind: "detail",
          mount: [".player-container", ".media-container", "self"],
          // 播放器控件都在底部，右上角留空；按钮放播放器右上角
          pos: { top: 12, right: 12 },
        },
      ],
    },
  },
  {
    id: "video-card",
    type: "video",
    label: "视频",
    metaTags: XHS_VIDEO_META,
    resolve: xhsResolveDownload,
    sourceUrl: xhsSourceUrl,
    stub: xhsStub,
    page: { id: "all" },
    dom: {
      anchors: [
        // 卡片页：只有笔记 id 与 xsec_token，档位在 hover/点击时按需取（见 toolkit.xhsLoadNote）
        {
          selector: ".note-item",
          // .play-icon 是站内给视频笔记打的角标，图文笔记不注入
          idFrom: (el) =>
            el && el.querySelector && el.querySelector(".play-icon") ? el.getAttribute("data-note-id") : null,
          kind: "card",
          mount: ["self"],
        },
      ],
    },
  },
];
