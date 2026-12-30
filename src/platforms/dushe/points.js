// 毒舌电影下载点标准化：详情播放页只有视频下载点。
import { dusheVideoId } from "./rules.js";
import { dusheResolveDownload, dusheSourceUrl, dusheStub } from "./toolkit.js";

export const dusheDownloadPoints = [
  {
    id: "video-detail",
    type: "video",
    label: "视频",
    metaTags: ["title", "platform", "id", "quality", "kind"],
    resolve: dusheResolveDownload,
    sourceUrl: dusheSourceUrl,
    stub: dusheStub,
    page: { id: "detail", path: /^\/play\// },
    dom: {
      anchors: [
        {
          selector: ".xgplayer",
          idFrom: () => dusheVideoId(),
          kind: "detail",
          // 播放器盒子是 position:relative，按钮直接挂在里面
          mount: ["self"],
          // 底部是控制条，按钮放在控制条上方
          pos: { right: 16, bottom: 64 },
        },
      ],
    },
  },
];
