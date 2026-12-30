// 标准工具集：标准下载计划契约，所有下载点都产出同一种判别联合，
// 下载器只按 type 分派，不再猜 plan.series / plan.merge 等隐式标记。
export function singlePlan(plan) {
  const out = {
    type: "single",
    kind: plan.kind || "video",
    url: plan.url,
    credentials: plan.credentials || "omit",
  };
  if (plan.filename) out.filename = plan.filename;
  if (plan.headers) out.headers = plan.headers;
  if (plan.cache) out.cache = plan.cache;
  return out;
}

export function seriesPlan(plan) {
  return {
    type: "series",
    kind: plan.kind || "image",
    files: Array.isArray(plan.files) ? plan.files : [],
  };
}

export function fmp4Plan(plan) {
  const out = {
    type: "fmp4",
    kind: plan.kind || "video",
    parts: Array.isArray(plan.parts) ? plan.parts : [],
  };
  if (plan.filename) out.filename = plan.filename;
  return out;
}

export function hlsPlan(plan) {
  const out = {
    type: "hls",
    kind: plan.kind || "video",
    playlist: plan.playlist,
    credentials: plan.credentials || "omit",
  };
  if (plan.segmentOrigin) out.segmentOrigin = plan.segmentOrigin;
  if (plan.filename) out.filename = plan.filename;
  if (plan.headers) out.headers = plan.headers;
  return out;
}

// 兼容测试或历史形态（series / merge / fileKind），统一收敛到标准计划
export function normalizeDownloadPlan(plan, fallbackKind) {
  if (!plan) return plan;
  const kind = plan.kind || plan.fileKind || fallbackKind || "video";
  if (plan.type) return { ...plan, kind };
  if (plan.series) return { ...plan, type: "series", kind };
  if (plan.merge === "fmp4") return { ...plan, type: "fmp4", kind };
  if (plan.merge === "hls") return { ...plan, type: "hls", kind };
  return { ...plan, type: "single", kind };
}
