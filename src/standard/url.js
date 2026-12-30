// 标准工具集：跨站点通用的地址/域名与页面判断方法。
export function currentLocation() {
  try {
    return globalThis.location || null;
  } catch (e) {
    return null;
  }
}

export function currentUrl() {
  const loc = currentLocation();
  return String((loc && loc.href) || "");
}

export function currentPath() {
  const loc = currentLocation();
  return String((loc && loc.pathname) || "");
}

export function currentHost() {
  const loc = currentLocation();
  return String((loc && loc.hostname) || "");
}

export function currentDomain() {
  return currentHost();
}

export function currentOrigin() {
  const loc = currentLocation();
  return String((loc && loc.origin) || "");
}

export function pageMatches(page) {
  if (!page) return true;
  const path = currentPath();
  if (page.path && !page.path.test(path)) return false;
  if (typeof page.match === "function" && !page.match({ path, url: currentUrl(), host: currentHost(), origin: currentOrigin() })) {
    return false;
  }
  return true;
}
