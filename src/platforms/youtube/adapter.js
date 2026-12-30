import { ytRules } from "./rules.js";
import {
  ytParse,
  ytNormalizeStreams,
  ytFilename,
  ytRefresh,
  ytLoadVideo,
} from "./toolkit.js";
import { ytDownloadPoints } from "./points.js";
import { defineAdapter } from "../../adapter-kit/define-adapter.js";

export const youtubeAdapter = defineAdapter({
  ...ytRules,
  label: "YouTube",
  sources: [],
  domSources: [],
  parse: ytParse,
  normalizeStreams: ytNormalizeStreams,
  downloadPoints: ytDownloadPoints,
  filename: ytFilename,
  refresh: ytRefresh,
  loadItem: ytLoadVideo,
  // 4K 单档可达数百 MB，blob 整份驻留内存不可用；落盘走 File System Access
  streamToDisk: true,
});
