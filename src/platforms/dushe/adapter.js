import { dusheRules } from "./rules.js";
import { dusheLoadItem, dusheOnPlaylist, dusheOnSegment, dusheFilename } from "./toolkit.js";
import { dusheDownloadPoints } from "./points.js";
import { defineAdapter } from "../../adapter-kit/define-adapter.js";

export const dusheAdapter = defineAdapter({
  ...dusheRules,
  label: "毒舌电影",
  sources: [],
  downloadPoints: dusheDownloadPoints,
  loadItem: dusheLoadItem,
  onPlaylist: dusheOnPlaylist,
  onSegment: dusheOnSegment,
  filename: dusheFilename,
  streamToDisk: true,
});
