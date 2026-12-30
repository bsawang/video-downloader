import { xhsRules } from "./rules.js";
import {
  xhsParse,
  xhsNormalizeStreams,
  xhsFilename,
  xhsRefresh,
  xhsLoadNote,
  xhsPrefetch,
} from "./toolkit.js";
import { xhsDownloadPoints } from "./points.js";
import { defineAdapter } from "../../adapter-kit/define-adapter.js";

export const xiaohongshuAdapter = defineAdapter({
  ...xhsRules,
  label: "小红书",
  sources: [],
  domSources: [],
  parse: xhsParse,
  normalizeStreams: xhsNormalizeStreams,
  downloadPoints: xhsDownloadPoints,
  filename: xhsFilename,
  refresh: xhsRefresh,
  loadItem: xhsLoadNote,
  prefetch: xhsPrefetch,
});
