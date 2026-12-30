import { rules, sources } from "./rules.js";
import { douyinParse, douyinNormalizeStreams, douyinDomSources } from "./toolkit.js";
import { douyinDownloadPoints } from "./points.js";
import { defineAdapter } from "../../adapter-kit/define-adapter.js";

export const douyinAdapter = defineAdapter({
  ...rules,
  label: "抖音",
  sources,
  domSources: douyinDomSources,
  parse: douyinParse,
  normalizeStreams: douyinNormalizeStreams,
  downloadPoints: douyinDownloadPoints,
});
