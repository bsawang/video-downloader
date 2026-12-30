// 浏览器不允许脚本静默指定下载目录（chrome.downloads 只给扩展用）。
// 能"真指定"的只有 File System Access API：用户选一次文件夹，句柄存 IndexedDB 长期复用，
// 之后按类别（图片/视频）直接写进该目录；没配置就退回 <a download> 的默认下载目录。

const SETTINGS_DB = "dl-settings";
const SETTINGS_STORE = "dirs";
const SETTINGS_KEY = "dl:dirs";
const DIR_LABELS = { image: "图片", video: "视频", audio: "配乐" };
export const NAMING_KINDS = ["video", "image", "audio"];
const NAMING_PREFIX = "dl:naming";
export const DEFAULT_NAMING_FORMAT = "VD_{date}_{seq}";
const LEGACY_NAMING_FORMAT = "{author}_{title}_{quality}";

// 同一产品常拆在多个子域（www.douyin.com 与 creator.douyin.com），localStorage 按 origin 隔离：
// 在 www 上设的命名格式，到 creator 配乐面板读不到就退回默认值。轻量设置额外写一份父域 Cookie，
// 让同一父域下的子域都能读到同一份配置（文件目录句柄是 origin 绑定的，只能各子域分别选）。
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60;
const COOKIE_PREFIX = "dlkv_";

function rootDomain() {
  const host = String((globalThis.location && globalThis.location.hostname) || "").toLowerCase();
  if (!host || host === "localhost" || /^[\d.]+$/.test(host)) return "";
  const parts = host.split(".");
  return parts.length >= 2 ? parts.slice(-2).join(".") : "";
}

// Cookie 名不能用分隔符（":" 等），拼一个稳定且合法的名字
function cookieName(key) {
  return COOKIE_PREFIX + String(key).replace(/[^A-Za-z0-9_.-]/g, "_");
}

function readCookie(name) {
  let raw = "";
  try {
    raw = String((globalThis.document && globalThis.document.cookie) || "");
  } catch (e) {
    return null;
  }
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(i + 1).trim());
    } catch (e) {
      return null;
    }
  }
  return null;
}

function writeCookie(name, value, maxAge) {
  if (!globalThis.document) return;
  const attrs = ["path=/", "SameSite=Lax"];
  const domain = rootDomain();
  if (domain) attrs.push("domain=." + domain);
  const body =
    value == null
      ? name + "=; Max-Age=0; " + attrs.join("; ")
      : name + "=" + encodeURIComponent(String(value)) + "; Max-Age=" + (maxAge || COOKIE_MAX_AGE) + "; " + attrs.join("; ");
  try {
    globalThis.document.cookie = body;
  } catch (e) {}
}

// 跨子域读：父域 Cookie 优先（另一子域可能刚改过），没有就退回本 origin 的 localStorage
export function sharedGet(key) {
  const fromCookie = readCookie(cookieName(key));
  if (fromCookie != null && fromCookie !== "") return fromCookie;
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

export function sharedSet(key, value, maxAge) {
  try {
    if (value == null || value === "") localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  } catch (e) {}
  writeCookie(cookieName(key), value == null || value === "" ? null : value, maxAge);
}

export function normalizeSite(site) {
  return String(site == null ? "" : site).trim().toLowerCase() || "default";
}

export function normalizeKind(kind) {
  return NAMING_KINDS.includes(kind) ? kind : "video";
}

function namingKey(site, kind) {
  return NAMING_PREFIX + ":" + normalizeSite(site) + ":" + normalizeKind(kind);
}

// 命名格式按站点 + 文件类型分别保存：抖音的视频格式不影响 B 站，视频格式也不影响配乐。
// 同一站点的子域（如 www.douyin.com 与 creator.douyin.com）仍通过父域 Cookie 共享同一份格式。
export function namingFormat(site, kind) {
  const v = sharedGet(namingKey(site, kind));
  if (!v || v === "vd") return DEFAULT_NAMING_FORMAT;
  if (v === "legacy") return LEGACY_NAMING_FORMAT;
  return v;
}

export function setNamingFormat(site, kind, format) {
  const next = String(format == null ? "" : format).trim() || DEFAULT_NAMING_FORMAT;
  sharedSet(namingKey(site, kind), next === DEFAULT_NAMING_FORMAT ? "" : next);
  return next;
}

function settingsDb() {
  // 隐私模式/嵌入上下文可能没有 IndexedDB：直接拒绝，由调用方退回默认下载目录
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB 不可用"));
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SETTINGS_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(SETTINGS_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function settingsTx(mode, fn) {
  return settingsDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(SETTINGS_STORE, mode);
        const req = fn(tx.objectStore(SETTINGS_STORE));
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = () => reject(tx.error);
      })
  );
}

export function dirApiSupported() {
  return typeof globalThis.showDirectoryPicker === "function";
}

export function dirLabel(kind) {
  return DIR_LABELS[kind] || kind;
}

// 目录名单独记在 localStorage：面板要在开库之前就能渲染出「当前目录」
export function dirNames() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch (e) {
    return {};
  }
}

function setDirName(kind, name) {
  const all = dirNames();
  if (name) all[kind] = name;
  else delete all[kind];
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(all));
  } catch (e) {}
}

export function hasDir(kind) {
  return !!dirNames()[kind];
}

export async function pickDir(kind) {
  if (!dirApiSupported()) {
    throw new Error("当前浏览器不支持选择目录（需 Chrome/Edge 桌面版）");
  }
  const handle = await globalThis.showDirectoryPicker({ mode: "readwrite", id: "dl-" + kind });
  await settingsTx("readwrite", (s) => s.put(handle, kind));
  setDirName(kind, handle.name);
  return handle.name;
}

export async function clearDir(kind) {
  try {
    await settingsTx("readwrite", (s) => s.delete(kind));
  } catch (e) {}
  setDirName(kind, null);
}

async function readHandle(kind) {
  try {
    return await settingsTx("readonly", (s) => s.get(kind));
  } catch (e) {
    return null;
  }
}

// 句柄跨会话会回到 "prompt"，而 Chrome 只允许在用户手势里重新授权：
// 必须在点击下载的那一刻调（fetch 之后再请求就没有激活态了）。
// 返回授权通过的句柄（不只是 true）：后续写盘直接用这个句柄，避免再读一次时状态又变回 prompt。
export async function grantDir(kind) {
  if (!hasDir(kind)) return null;
  const handle = await readHandle(kind);
  if (!handle) {
    setDirName(kind, null);
    return null;
  }
  try {
    let state = await handle.queryPermission({ mode: "readwrite" });
    if (state !== "granted") state = await handle.requestPermission({ mode: "readwrite" });
    return state === "granted" ? handle : null;
  } catch (e) {
    return null;
  }
}

// 文件系统对文件名的限制比 <a download> 严：控制字符、Windows 保留字符、结尾的点/空格都会让
// getFileHandle 抛 TypeError；超长名字在 Windows 上也可能直接失败。写盘前统一收一遍。
function fsSafeName(name) {
  let s = String(name)
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_")
    .replace(/[. ]+$/, "");
  if (!s) s = "download";
  const dot = s.lastIndexOf(".");
  const ext = dot > 0 ? s.slice(dot) : "";
  let base = dot > 0 ? s.slice(0, dot) : s;
  const enc = new TextEncoder();
  while (base && enc.encode(base + ext).length > 180) base = base.slice(0, -1);
  return base + ext;
}

// 同目录重名时浏览器下载会自动加 (1)，直接写文件系统会覆盖，这里自己让位
async function uniqueName(dir, name) {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? name : base + "-" + i + ext;
    try {
      await dir.getFileHandle(candidate);
    } catch (e) {
      // 只有「不存在」才算名字可用；非法名字等错误必须抛出去，否则会拿一个写不进去的名字
      if (e && e.name === "NotFoundError") return candidate;
      throw e;
    }
  }
  return base + "-" + Date.now().toString(36) + ext;
}

// 返回的 sink 与 download.js 里的写入器同形（write/close/abort），大文件可以边下边写
export async function openDirWrite(kind, name, grantedHandle) {
  if (!name) return null;
  const handle = grantedHandle || (await readHandle(kind));
  if (!handle) {
    if (hasDir(kind)) throw new Error("目录句柄已失效，请在右下角设置里重新选择目录");
    return null;
  }
  let state = await handle.queryPermission({ mode: "readwrite" });
  if (state !== "granted") {
    try {
      state = await handle.requestPermission({ mode: "readwrite" });
    } catch (e) {
      state = "denied";
    }
  }
  if (state !== "granted") throw new Error("目录未授权（浏览器重启后需在设置里重新确认）");
  const target = await uniqueName(handle, fsSafeName(name));
  const fh = await handle.getFileHandle(target, { create: true });
  const writer = await fh.createWritable();
  return {
    write: (chunk) => writer.write(chunk),
    close: () => writer.close(),
    abort: async () => {
      try {
        await writer.abort();
      } catch (e) {}
    },
  };
}

export async function saveDirBlob(kind, name, blob, handle) {
  const sink = await openDirWrite(kind, name, handle);
  if (!sink) return false;
  await sink.write(blob);
  await sink.close();
  return true;
}
