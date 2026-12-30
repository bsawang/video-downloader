// 采集端字段表：把作品信息整理成 media-meta 标准载荷（自描述 fields）。
// schema 只是采集端自用标识，使用端按 fields 的 label/value/type/group 通用渲染。

const PLATFORM_LABELS = {
  douyin: "抖音",
  bilibili: "哔哩哔哩",
  xiaohongshu: "小红书",
  youtube: "YouTube",
  dushe: "毒舌电影",
};

export function workKind(item, stream) {
  if (item && item.images) return "image";
  if (item && item.music === true) return "audio";
  if (stream && stream.kind === "audio") return "audio";
  return "video";
}

export function platformLabel(platform) {
  return PLATFORM_LABELS[platform] || platform || "";
}

export function kindLabel(kind) {
  return kind === "image" ? "图片" : kind === "audio" ? "音频" : kind === "video" ? "视频" : "";
}

function currentHref() {
  try {
    return String((globalThis.location && globalThis.location.href) || "");
  } catch (e) {
    return "";
  }
}

function sourceUrl(item, platform, kind) {
  if (item && typeof item.url === "string" && item.url) return item.url;
  if (platform === "dushe") return currentHref();
  if (platform === "douyin" && kind === "audio") return currentHref();
  const id = String((item && (item.videoId || item.id)) || "");
  if (!id) return "";
  if (platform === "douyin") return "https://www.douyin.com/" + (kind === "image" ? "note" : "video") + "/" + id;
  if (platform === "bilibili") {
    const bvid = item && item.bvid;
    if (!bvid) return "";
    return "https://www.bilibili.com/video/" + bvid + (item.page > 1 ? "?p=" + item.page : "");
  }
  if (platform === "xiaohongshu") return "https://www.xiaohongshu.com/explore/" + id;
  if (platform === "youtube") return "https://www.youtube.com/watch?v=" + id;
  return "";
}

function formatDuration(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return "";
  const total = Math.round(n);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (v) => (v < 10 ? "0" + v : String(v));
  return h ? h + ":" + two(m) + ":" + two(s) : m + ":" + two(s);
}

export function buildWorkPayload(meta, batch, opts = {}) {
  const item = (meta && meta.item) || {};
  const stream = (meta && meta.stream) || {};
  const platform = (meta && meta.platform) || "";
  const kind = workKind(item, stream);
  const fields = [];
  const add = (key, label, type, group, value) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value) && !value.length) return;
    fields.push({ key, label, type, group, value });
  };

  add("title", "标题", "text", "作品", item.fullTitle || item.title);
  add("author", "作者", "text", "作品", item.author);
  if (item.desc && item.desc !== item.title) add("desc", "文案", "text", "作品", item.desc);
  if (Array.isArray(item.tags) && item.tags.length) add("tags", "标签", "list", "作品", item.tags.map(String));
  if (item.music && (item.music.title || item.music.author)) {
    add("music", "配乐", "text", "作品", [item.music.title, item.music.author].filter(Boolean).join(" - "));
  }
  add("publishedAt", "发布时间", "datetime", "作品", item.publishedAt);
  add("durationSec", "时长", "text", "作品", formatDuration(item.durationSec));
  add("platform", "来源平台", "text", "作品", platformLabel(platform));
  add("authorId", "作者 ID", "text", "作品", item.authorId);
  add("id", "作品 ID", "text", "作品", item.videoId || item.id);
  add("sourceUrl", "来源地址", "url", "作品", sourceUrl(item, platform, kind));
  if (item.pageCount > 1 && item.page) {
    add("part", "分P", "text", "作品", "P" + item.page + (item.part ? " " + item.part : "") + " / " + item.pageCount);
  }
  if (opts.total > 1 && opts.index) add("index", "序号", "text", "作品", opts.index + " / " + opts.total);

  add("quality", "清晰度", "text", "下载", stream.label);
  add("kind", "类型", "text", "下载", kindLabel(kind));
  add("downloadedAt", "下载时间", "datetime", "下载", opts.downloadedAt || new Date().toISOString());
  add("batch", "批次", "text", "下载", batch && batch.name);

  return { producer: "video-downloader", schema: "vdl.work/1", fields };
}
