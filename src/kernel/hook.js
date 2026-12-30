import { collect } from "../standard/extract.js";

export function debug(...args) {
  if (globalThis.__DL_DEBUG) console.log("[dl]", ...args);
}

function feed(url, text, adapter, store) {
  const matched = adapter.sources.filter((s) => s.match(url));
  for (const s of matched) {
    const items = collect(text, s, adapter);
    debug("source", s.id, "items", items.length, url.slice(0, 80));
    for (const item of items) store.upsert(item);
  }
}

// m3u8 地址只出现在网络请求里（MSE 播放，video.src 是 blob:），
// 所以嗅探放在 feed 之外：不需要响应体，只要地址。
function looksLikePlaylist(url, contentType) {
  return /mpegurl/i.test(contentType || "") || /\.m3u8(?:[?#]|$)/i.test(String(url || ""));
}

function notifyPlaylist(adapter, url, contentType) {
  if (typeof adapter.onPlaylist !== "function") return;
  if (!looksLikePlaylist(url, contentType)) return;
  try {
    adapter.onPlaylist(url);
    debug("playlist", String(url).slice(0, 90));
  } catch (e) {}
}

// 分片地址里带着站点实际使用的媒体源：有些站点清单和分片不在同一台机器上，
// 记录它才能把清单里的相对地址还原成可下载的地址。
function notifySegment(adapter, url) {
  if (typeof adapter.onSegment !== "function") return;
  if (!/\.(?:ts|m4s)(?:[?#]|$)/i.test(String(url || ""))) return;
  try {
    adapter.onSegment(url);
  } catch (e) {}
}

export function installNetworkHooks(adapter, store) {
  const nativeFetch = window.fetch;

  window.fetch = async function (...args) {
    const resp = await nativeFetch.apply(this, args);
    try {
      const url = typeof args[0] === "string" ? args[0] : (args[0] && args[0].url) || "";
      notifyPlaylist(adapter, url, resp.headers.get("content-type"));
      notifySegment(adapter, url);
      if (adapter.sources.some((s) => s.match(url))) {
        feed(url, await resp.clone().text(), adapter, store);
      }
    } catch (e) {}
    return resp;
  };

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__dlUrl = String(url);
    notifySegment(adapter, this.__dlUrl);
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", () => {
      try {
        const url = this.__dlUrl || "";
        notifyPlaylist(adapter, url, this.getResponseHeader("content-type"));
        const text = this.responseText;
        if (text) feed(url, text, adapter, store);
      } catch (e) {}
    });
    return origSend.apply(this, args);
  };

  return nativeFetch;
}

export function scanSSR(adapter, store) {
  if (!adapter.ssrSelector) return;
  const el = document.querySelector(adapter.ssrSelector);
  if (!el) return;
  let data = null;
  try {
    data = JSON.parse(el.textContent);
  } catch (e) {
    try {
      data = JSON.parse(decodeURIComponent(el.textContent));
    } catch (e2) {
      return;
    }
  }
  feed("", JSON.stringify(data), adapter, store);
}

export function scanPerformance(adapter) {
  if (!adapter.perfPattern) return null;
  const urls = performance
    .getEntriesByType("resource")
    .map((e) => e.name)
    .filter((u) => adapter.perfPattern.test(u));
  return urls.length ? urls[urls.length - 1] : null;
}

function sameStreams(a, b) {
  if (a.length !== b.length) return false;
  return a.every((s, i) => s.label === b[i].label && s.url === b[i].url);
}

// DOM 数据源：站点把接口数据归一化进组件树后，网络响应里已无原始字段，
// 只能从组件 props 取。每轮只在与仓库不同的情况下写入，避免空转触发重渲染。
export function scanDomSources(adapter, store) {
  for (const src of adapter.domSources || []) {
    let items = [];
    try {
      items = src.scan(globalThis.document) || [];
    } catch (e) {
      continue;
    }
    let changed = 0;
    for (const item of items) {
      const prev = store.get(item.videoId);
      if (prev && sameStreams(prev.streams, item.streams)) continue;
      store.upsert(item);
      changed++;
    }
    debug("domSource", src.id, "items", items.length, "changed", changed);
  }
}
