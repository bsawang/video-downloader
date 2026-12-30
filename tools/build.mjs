// 把 src 下的 ESM 模块按固定拓扑序拼成单文件 user.js（零第三方依赖）。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { douyinAdapter } from "../src/platforms/douyin/adapter.js";
import { bilibiliAdapter } from "../src/platforms/bilibili/adapter.js";
import { xiaohongshuAdapter } from "../src/platforms/xiaohongshu/adapter.js";
import { youtubeAdapter } from "../src/platforms/youtube/adapter.js";
import { dusheAdapter } from "../src/platforms/dushe/adapter.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// 更新源：GitHub Releases 固定别名（latest/download/<asset>），换版本只需重发同名资产，
// 脚本头的 URL 不用改。dist/ 不入库，必须发到 Releases 才能被 TM 拉取。
const UPDATE_URL = "https://github.com/bsawang/video-downloader/releases/latest/download/douyin.user.js";

// TM 脚本列表的图标只能从 URL 取（本地文件无效）。cdn.jsdelivr / raw.githubusercontent
// 在国内网络常不可达，统一挂到 Releases 固定别名上，和脚本本体走同一台机器。
const ICON_URL = "https://github.com/bsawang/video-downloader/releases/latest/download/icon.png";

// 顺序即依赖序：被依赖者在前。
const ORDER = [
  "standard/url.js",
  "standard/extract.js",
  "standard/plan.js",
  "kernel/store.js",
  "kernel/settings.js",
  "kernel/media-meta.js",
  "kernel/work-info.js",
  "kernel/naming.js",
  "kernel/hook.js",
  "kernel/mount.js",
  "kernel/ui.js",
  "kernel/panel.js",
  "kernel/merge.js",
  "kernel/hls.js",
  "kernel/download.js",
  "kernel/core.js",
  "adapter-kit/define-adapter.js",
  "platforms/douyin/rules.js",
  "platforms/douyin/toolkit.js",
  "platforms/douyin/points.js",
  "platforms/douyin/adapter.js",
  "platforms/bilibili/rules.js",
  "platforms/bilibili/toolkit.js",
  "platforms/bilibili/points.js",
  "platforms/bilibili/adapter.js",
  "platforms/xiaohongshu/rules.js",
  "platforms/xiaohongshu/toolkit.js",
  "platforms/xiaohongshu/points.js",
  "platforms/xiaohongshu/adapter.js",
  "platforms/youtube/rules.js",
  "platforms/youtube/toolkit.js",
  "platforms/youtube/points.js",
  "platforms/youtube/adapter.js",
  "platforms/dushe/rules.js",
  "platforms/dushe/toolkit.js",
  "platforms/dushe/points.js",
  "platforms/dushe/adapter.js",
  "entry/tm.js",
];

const DECL = /^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/;

// media-meta 是独立 submodule（vendor/media-meta），单文件构建时把它的源码内联成一个 IIFE，
// 避免内部工具函数与主脚本重名；kernel/media-meta.js 在 Node 侧只是 ESM re-export。
const MEDIA_META_SRC = path.join(ROOT, "vendor", "media-meta", "src");
// 只把下载端实际用到的符号解构到顶层，避免与主脚本已有函数重名（如 fourcc / concatBytes）
const MEDIA_META_USED = ["detectFormat", "writeMeta", "trailingMeta"];
const MEDIA_META_ORDER = [
  "util.js",
  "core.js",
  "carriers/jpeg.js",
  "carriers/png.js",
  "carriers/webp.js",
  "carriers/isobmff.js",
  "carriers/id3.js",
  "carriers/aac.js",
  "carriers/ts.js",
  "index.js",
];

function inlineMediaMeta() {
  const names = new Set();
  const chunks = [];
  for (const rel of MEDIA_META_ORDER) {
    const source = readFileSync(path.join(MEDIA_META_SRC, rel), "utf8").replace(/\r\n/g, "\n");
    for (const m of source.matchAll(/^export\s+(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) {
      names.add(m[1]);
    }
    const lines = source.split("\n");
    const out = [];
    let inBlock = false;
    for (const line of lines) {
      if (inBlock) {
        if (/^\s*\}\s*;?\s*$/.test(line)) inBlock = false;
        continue;
      }
      if (/^\s*import\s/.test(line)) continue;
      if (/^\s*export\s*\{/.test(line)) {
        if (!/\}\s*;?\s*$/.test(line)) inBlock = true;
        continue;
      }
      out.push(line.replace(/^(\s*)export\s+/, "$1"));
    }
    chunks.push(out.join("\n").trim());
  }
  const list = [...names];
  for (const name of MEDIA_META_USED) {
    if (!names.has(name)) throw new Error(`media-meta 缺少导出 ${name}`);
  }
  const body = chunks.join("\n\n").split("\n").map((line) => "  " + line).join("\n");
  return [
    `// 内联自 vendor/media-meta submodule（${MEDIA_META_ORDER.length} 个源文件）`,
    `const { ${MEDIA_META_USED.join(", ")} } = (function () {`,
    '  "use strict";',
    body,
    "",
    `  return { ${list.join(", ")} };`,
    "})();",
  ].join("\n");
}

function stripModuleSyntax(source, file) {
  const lines = source.split("\n");
  const out = [];
  let inImport = false;
  for (const line of lines) {
    if (inImport) {
      if (/\bfrom\s+["'][^"']+["']\s*;?\s*$/.test(line)) inImport = false;
      continue;
    }
    if (/^\s*import\s/.test(line)) {
      // 单行 import 直接跳过；多行 import 继续吞掉直到 from "..." 结尾
      const single = /\bfrom\s+["'][^"']+["']\s*;?\s*$/.test(line) || /^\s*import\s+["'][^"']+["']\s*;?\s*$/.test(line);
      if (!single) inImport = true;
      continue;
    }
    if (/^\s*export\s*\{/.test(line)) throw new Error(`${file}: 不支持 export {} 形式`);
    out.push(line.replace(/^(\s*)export\s+/, "$1"));
  }
  return out.join("\n");
}

export function build() {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const chunks = [];
  const declared = new Map();

  for (const rel of ORDER) {
    const code =
      rel === "kernel/media-meta.js"
        ? inlineMediaMeta()
        : stripModuleSyntax(readFileSync(path.join(ROOT, "src", rel), "utf8"), rel);
    for (const line of code.split("\n")) {
      const m = line.match(DECL);
      if (!m) continue;
      if (declared.has(m[1])) {
        throw new Error(`顶层重复声明 ${m[1]}: ${declared.get(m[1])} 与 ${rel}`);
      }
      declared.set(m[1], rel);
    }
    chunks.push(`// ---- ${rel} ----\n${code.trim()}`);
  }

  const matches = [
    ...new Set([
      ...douyinAdapter.matches,
      ...bilibiliAdapter.matches,
      ...xiaohongshuAdapter.matches,
      ...youtubeAdapter.matches,
      ...dusheAdapter.matches,
    ]),
  ];
  const matchLines = matches.map((m) => `// @match        ${m}`).join("\n");
  const header = [
    "// ==UserScript==",
    "// @name         短视频下载器",
    "// @namespace    https://github.com/bsawang/video-downloader",
    `// @version      ${pkg.version}`,
    "// @description  页面附着的视频下载（抖音/B站/小红书/YouTube/毒舌电影，无后端）",
    `// @updateURL    ${UPDATE_URL}`,
    `// @downloadURL  ${UPDATE_URL}`,
    `// @icon         ${ICON_URL}`,
    matchLines,
    "// @run-at       document-start",
    "// @grant        none",
    "// ==/UserScript==",
  ].join("\n");

  const body = ["(function () {", '"use strict";', chunks.join("\n\n"), "})();"].join("\n");
  return `${header}\n\n${body}\n`;
}

const out = process.argv[2] || path.join(ROOT, "dist", "douyin.user.js");
mkdirSync(path.dirname(out), { recursive: true });
const code = build();
writeFileSync(out, code, "utf8");
console.log(`built ${path.relative(ROOT, out)} (${(code.length / 1024).toFixed(1)} KB)`);
