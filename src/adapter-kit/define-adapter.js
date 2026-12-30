// 站点适配工具集：把各站点重复的声明、下载点描述与校验收敛到一处，
// 站点适配器只保留差异部分（发现规则、取流、直链解析）。
export function defineDownloadPoints(points) {
  const out = {};
  for (const [kind, point] of Object.entries(points || {})) {
    out[kind] = {
      kind,
      label: point.label || kind,
      metaTags: Array.isArray(point.metaTags) ? [...point.metaTags] : [],
      sourceUrl: typeof point.sourceUrl === "function" ? point.sourceUrl : () => "",
    };
  }
  return out;
}

export function defineAdapter(def) {
  if (!def || !def.id) throw new Error("适配器缺少 id");
  if (!Array.isArray(def.matches) || !def.matches.length) throw new Error("适配器缺少 matches");
  return {
    ...def,
    label: def.label || def.id,
    downloadPoints: defineDownloadPoints(def.downloadPoints || {}),
  };
}
