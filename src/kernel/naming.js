// 自定义命名格式：{date}、{seq}、{title} 等采集端元数据标签占位。
// 批次号仍为 VD_YYYYMMDD_NNN（写进元数据 batch），文件名按用户格式生成。
import { namingFormat, sharedGet, sharedSet, normalizeSite, normalizeKind } from "./settings.js";
import { workKind, kindLabel } from "./work-info.js";

export const DEFAULT_FORMAT = "VD_{date}_{seq}";

// 下拉里的标签分组；序列编号（_01、_02）由保存流程自动追加，不属于命名标签
export const NAMING_TAG_GROUPS = [
  {
    group: "批次",
    items: [
      { tag: "date", label: "下载日期", desc: "20261221" },
      { tag: "seq", label: "当日序号", desc: "001" },
    ],
  },
  {
    group: "作品",
    items: [
      { tag: "title", label: "标题", desc: "作品完整标题" },
      { tag: "author", label: "作者", desc: "作者昵称" },
      { tag: "platform", label: "来源平台", desc: "抖音 / 哔哩哔哩 等" },
      { tag: "id", label: "作品 ID", desc: "平台作品 ID" },
      { tag: "quality", label: "清晰度", desc: "本次下载档位" },
      { tag: "kind", label: "类型", desc: "视频 / 图片 / 音频" },
      { tag: "published", label: "发布日期", desc: "20261220" },
      { tag: "music", label: "配乐名", desc: "抖音配乐标题" },
    ],
  },
];

const KNOWN_TAGS = new Set(NAMING_TAG_GROUPS.flatMap((g) => g.items.map((i) => i.tag)));

// 可选标签由各站点适配器声明的 downloadPoints（每个下载点声明可获取元数据）决定；
// date/seq 是下载时生成的通用字段，所有类型始终可用。
export function namingTagGroups(downloadPoints, kind) {
  const k = normalizeKind(kind);
  const points = Array.isArray(downloadPoints) ? downloadPoints : [];
  const hasCaps = points.length > 0;
  const allowed = hasCaps
    ? new Set(points.filter((p) => p.type === k).flatMap((p) => (Array.isArray(p.metaTags) ? p.metaTags : [])))
    : null;
  return NAMING_TAG_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.tag === "date" || item.tag === "seq") return true;
      return allowed ? allowed.has(item.tag) : true;
    }),
  })).filter((group) => group.items.length);
}

function pad(n, width) {
  let s = String(n);
  while (s.length < width) s = "0" + s;
  return s;
}

export function dateStamp(d = new Date()) {
  return String(d.getFullYear()) + pad(d.getMonth() + 1, 2) + pad(d.getDate(), 2);
}

export function batchName(date, seq) {
  return "VD_" + date + "_" + pad(seq, 3);
}

function seqFromName(name, date) {
  const m = String(name || "").match(/^VD_(\d{8})_(\d{3,})(?:_\d+|\.|$)/);
  if (!m || m[1] !== date) return 0;
  return Number(m[2]) || 0;
}

async function maxSeqInDir(handle, date) {
  if (!handle || typeof handle.values !== "function") return 0;
  let max = 0;
  try {
    for await (const entry of handle.values()) {
      if (entry && entry.kind === "file") max = Math.max(max, seqFromName(entry.name, date));
    }
  } catch (e) {}
  return max;
}

function seqKey(date, site, kind) {
  return "dl:seq:" + normalizeSite(site) + ":" + normalizeKind(kind) + ":" + date;
}

// 当日序号按站点 + 类型分别计数：同一站点的子域共享，视频/图片/配乐互不干扰
const SEQ_MAX_AGE = 7 * 24 * 60 * 60;

function readSeq(date, site, kind) {
  return Number(sharedGet(seqKey(date, site, kind))) || 0;
}

function writeSeq(date, seq, site, kind) {
  sharedSet(seqKey(date, site, kind), String(seq), SEQ_MAX_AGE);
}

export async function allocateBatch(date, dirHandle, site, kind) {
  const day = date || dateStamp();
  const max = Math.max(await maxSeqInDir(dirHandle, day), readSeq(day, site, kind));
  const seq = max + 1;
  writeSeq(day, seq, site, kind);
  return { date: day, seq, name: batchName(day, seq) };
}

export function extOf(name) {
  const s = String(name || "");
  const dot = s.lastIndexOf(".");
  if (dot <= 0 || dot === s.length - 1) return "";
  return s.slice(dot);
}

function publishedStamp(value) {
  if (!value) return "";
  const m = String(value).match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return m[1] + m[2] + m[3];
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return dateStamp(d);
}

export function namingVars(meta, batch) {
  const item = (meta && meta.item) || {};
  const stream = (meta && meta.stream) || {};
  const b = batch || {};
  const kind = (meta && meta.downloadPoint && meta.downloadPoint.type) || workKind(item, stream);
  const music =
    item.music && typeof item.music === "object"
      ? item.music.title || ""
      : item.music === true
        ? item.title || ""
        : "";
  return {
    date: b.date || dateStamp(),
    seq: pad(b.seq || 0, 3),
    title: item.fullTitle || item.title || "",
    author: item.author || "",
    platform: (meta && (meta.platformLabel || meta.platform)) || "",
    id: item.videoId || item.id || "",
    quality: stream.label || "",
    kind: kindLabel(kind),
    published: publishedStamp(item.publishedAt),
    music,
  };
}

function sanitizeBase(raw) {
  let out = String(raw || "").replace(/[\\/:*?"<>|\r\n]/g, "_");
  out = out.replace(/_+/g, "_");
  out = out.replace(/^[\s_.-]+|[\s_.-]+$/g, "");
  if (out.length > 120) out = out.slice(0, 120).replace(/[\s_.-]+$/g, "");
  return out;
}

// 解析格式串并清洗成不含扩展名的文件名主体
export function formatBaseName(formatter, meta, batch) {
  const item = (meta && meta.item) || {};
  const stream = (meta && meta.stream) || {};
  const kind = (meta && meta.downloadPoint && meta.downloadPoint.type) || workKind(item, stream);
  const site = (meta && meta.platform) || "";
  const template =
    String(formatter == null ? "" : formatter).trim() || namingFormat(site, kind) || DEFAULT_FORMAT;
  const vars = namingVars(meta, batch);
  let out = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, key) => {
    if (!KNOWN_TAGS.has(key)) return m;
    return vars[key] == null ? "" : String(vars[key]);
  });
  // 空标签导致的分隔符塌缩 / 首尾清理
  out = out.replace(/([_-])[_-]+/g, "$1").replace(/^[_\-\s]+|[_\-\s]+$/g, "");
  return sanitizeBase(out) || "file";
}

// 只改文件名，不动 url / 计划类型；series 每个文件共享同一批次，自动追加 _01、_02…
export function renamePlan(plan, batch, fallbackName, meta, formatter) {
  if (!plan || !batch) return plan;
  const base = formatBaseName(formatter, meta, batch);
  if ((plan.type === "series" || plan.series) && Array.isArray(plan.files)) {
    const width = Math.max(2, String(plan.files.length).length);
    return {
      ...plan,
      files: plan.files.map((f, i) => ({
        ...f,
        filename: base + "_" + pad(i + 1, width) + (extOf(f.filename) || extOf(fallbackName) || ".bin"),
      })),
    };
  }
  return {
    ...plan,
    filename: base + (extOf(plan.filename) || extOf(fallbackName) || ".bin"),
  };
}
