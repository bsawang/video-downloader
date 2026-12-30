// 站点适配工具集：把各站点重复的适配器与下载点声明收敛到一处。
// 下载点是一份完整配置：类型 / 页面 / DOM / 取链方法 / 可获取元数据列表。
export function defineDownloadPoints(points) {
  return (Array.isArray(points) ? points : []).map((point) => {
    const type = point.type || "video";
    const page = point.page || {};
    return {
      ...point,
      id: point.id || type + (page.id ? "-" + page.id : ""),
      type,
      label: point.label || type,
      page,
      dom: { anchors: Array.isArray(point.dom && point.dom.anchors) ? point.dom.anchors : [] },
      metaTags: Array.isArray(point.metaTags) ? [...point.metaTags] : [],
      resolve: typeof point.resolve === "function" ? point.resolve : () => null,
      sourceUrl: typeof point.sourceUrl === "function" ? point.sourceUrl : () => "",
    };
  });
}

export function defineAdapter(def) {
  if (!def || !def.id) throw new Error("适配器缺少 id");
  if (!Array.isArray(def.matches) || !def.matches.length) throw new Error("适配器缺少 matches");
  return {
    ...def,
    label: def.label || def.id,
    downloadPoints: defineDownloadPoints(def.downloadPoints || []),
  };
}
