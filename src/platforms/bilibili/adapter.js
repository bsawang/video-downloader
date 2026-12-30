import { biliRules } from "./rules.js";
import {
  biliParse,
  biliNormalizeStreams,
  biliFilename,
  biliRefresh,
  biliLoadCard,
  biliPrefetch,
} from "./toolkit.js";
import { bilibiliDownloadPoints } from "./points.js";
import { defineAdapter } from "../../adapter-kit/define-adapter.js";

export const bilibiliAdapter = defineAdapter({
  ...biliRules,
  label: "哔哩哔哩",
  sources: [],
  domSources: [],
  parse: biliParse,
  normalizeStreams: biliNormalizeStreams,
  downloadPoints: bilibiliDownloadPoints,
  filename: biliFilename,
  refresh: biliRefresh,
  loadItem: biliLoadCard,
  prefetch: biliPrefetch,
  // 长视频有 3GB+ 的单文件，blob 会整份驻留内存；落盘走 File System Access。
  streamToDisk: true,
});
