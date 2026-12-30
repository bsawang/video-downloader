// B 站下载点标准化：视频详情页与卡片列表拆成独立下载点。
import { biliCardBvid, readBiliPage } from "./rules.js";
import { biliResolveDownload, biliSourceUrl, biliStub } from "./toolkit.js";

const BILI_VIDEO_META = ["title", "author", "platform", "id", "quality", "kind", "published"];

export const bilibiliDownloadPoints = [
  {
    id: "video-detail",
    type: "video",
    label: "视频",
    metaTags: BILI_VIDEO_META,
    resolve: biliResolveDownload,
    sourceUrl: biliSourceUrl,
    page: { id: "detail", path: /^\/video\// },
    dom: {
      anchors: [
        {
          selector: "#bilibili-player",
          // videoId 只在打开播放页后才拿得到（cid 随分P切换变化），所以用函数式 idFrom
          idFrom: () => {
            const page = readBiliPage();
            return page ? page.cid : null;
          },
          kind: "detail",
          mount: [".bpx-player-video-area", ".bpx-player-container", "self"],
          // 右上角是站内「反馈」按钮（.bpx-player-top-issue，12px 内缩 36×24），按钮让到它左侧并垂直居中
          pos: { top: 12, right: 56 },
        },
      ],
    },
  },
  {
    id: "video-card",
    type: "video",
    label: "视频",
    metaTags: BILI_VIDEO_META,
    resolve: biliResolveDownload,
    sourceUrl: biliSourceUrl,
    stub: biliStub,
    page: { id: "all" },
    dom: {
      anchors: [
        // 卡片类：视频Id 用 bvid，cid 与档位在点开时经接口现取（见 toolkit.biliLoadCard）
        // iconRight：卡片右上角是站内「稍后再看」，按钮左移让位
        { selector: ".bili-video-card", idFrom: biliCardBvid, kind: "card", iconRight: 44, mount: ["self"] },
        {
          selector: ".video-card",
          idFrom: biliCardBvid,
          kind: "card",
          iconRight: 44,
          mount: [".video-card__content", "self"],
        },
        { selector: ".rank-item", idFrom: biliCardBvid, kind: "card", iconRight: 44, mount: [".img", "self"] },
        // 详情页右侧「相关推荐」：结构与首页卡片不同，挂在缩略图上
        {
          selector: ".video-page-card-small",
          idFrom: biliCardBvid,
          kind: "card",
          iconRight: 44,
          mount: [".pic", "self"],
        },
      ],
    },
  },
];
