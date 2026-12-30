import {
  dirApiSupported,
  dirNames,
  dirLabel,
  pickDir,
  clearDir,
  namingFormat,
  setNamingFormat,
  DEFAULT_NAMING_FORMAT,
  NAMING_KINDS,
} from "./settings.js";
import { NAMING_TAG_GROUPS, namingTagGroups, formatBaseName } from "./naming.js";

// 设置面板：TM 在 @grant none 下没有原生菜单可用，界面只能自己画；
// 用 Shadow DOM 隔离站点样式，避免被播放器/弹层的全局 CSS 污染。
const PANEL_CSS = `
:host{all:initial}
.mask{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;
  font:13px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#f3f4f6}
.panel{width:420px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);overflow:auto;background:#1f2937;border:1px solid #374151;border-radius:12px;
  box-shadow:0 12px 40px rgba(0,0,0,.55)}
.head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #374151}
.head h2{display:flex;align-items:center;gap:8px;margin:0;font-size:14px;font-weight:600}
.site{padding:1px 8px;border-radius:999px;background:#111827;border:1px solid #374151;color:#9ca3af;font-size:11px;font-weight:400}
.close{background:none;border:none;color:#9ca3af;font-size:16px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px}
.close:hover{background:#374151;color:#f3f4f6}
.body{padding:4px 14px 12px}
.section{padding:10px 0 12px;border-bottom:1px solid #2b3543}
.section:last-of-type{border-bottom:none;padding-bottom:2px}
.section-title{display:flex;align-items:center;gap:6px;margin:0 0 8px;color:#9ca3af;font-size:11px;letter-spacing:.04em}
.section-title::before{content:"";width:3px;height:11px;border-radius:2px;background:#f97316}
.row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #2b3543}
.row:first-of-type{padding-top:0}
.row:last-of-type{border-bottom:none;padding-bottom:0}
.name{width:34px;flex:none;color:#9ca3af}
.path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e5e7eb;font-size:12px}
.path.empty{color:#6b7280}
button.act{flex:none;background:#374151;color:#f3f4f6;border:none;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px}
button.act:hover{background:#4b5563}
button.act:disabled{opacity:.45;cursor:not-allowed}
button.act.ghost{background:none;color:#9ca3af}
button.act.ghost:hover{background:#374151;color:#f3f4f6}
.tabs{display:flex;gap:6px;margin:2px 0 10px}
.tab{flex:1;background:#111827;border:1px solid #374151;color:#9ca3af;border-radius:8px;padding:6px 0;font-size:12px;cursor:pointer}
.tab:hover{color:#e5e7eb}
.tab.active{background:rgba(249,115,22,.14);border-color:rgba(249,115,22,.55);color:#fdba74}
.naming-wrap{position:relative;display:flex;align-items:center;gap:6px}
.fmt{flex:1;min-width:0;width:100%;background:#111827;color:#f3f4f6;border:1px solid #374151;border-radius:6px;padding:6px 8px;font-size:12px;
  font-family:ui-monospace,SFMono-Regular,Consolas,monospace;outline:none}
.fmt:focus{border-color:#f97316;box-shadow:0 0 0 2px rgba(249,115,22,.18)}
.tag-btn{flex:none;background:#374151;color:#f3f4f6;border:none;border-radius:6px;padding:6px 8px;cursor:pointer;font-size:12px;white-space:nowrap}
.tag-btn:hover{background:#4b5563}
.tag-menu{display:none;position:absolute;right:0;top:calc(100% + 6px);z-index:5;width:250px;background:#111827;border:1px solid #374151;
  border-radius:8px;box-shadow:0 12px 32px rgba(0,0,0,.5);padding:6px;max-height:300px;overflow:auto}
.tag-menu.open{display:block}
.tag-group{padding:4px 6px 2px;color:#6b7280;font-size:11px}
.tag-item{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:none;background:none;color:#e5e7eb;
  padding:5px 6px;border-radius:6px;cursor:pointer;font-size:12px;text-align:left}
.tag-item:hover{background:#1f2937}
.tag-item code{color:#fdba74;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px}
.tag-item span{color:#9ca3af;font-size:11px}
.preview-box{margin-top:8px;background:#111827;border:1px solid #2b3543;border-radius:8px;padding:10px 12px}
.preview-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.preview-title{color:#9ca3af;font-size:12px}
.file-line{display:flex;gap:8px;align-items:baseline;padding:3px 0}
.file-line .dot{width:5px;height:5px;border-radius:50%;background:#f97316;flex:none;transform:translateY(-1px)}
.file-line code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;color:#f9fafb;word-break:break-all}
.preview-note{margin-top:8px;padding-top:8px;border-top:1px dashed #2b3543;color:#6b7280;font-size:11px;line-height:1.6}
.warn{color:#fbbf24}
.tip{margin:10px 0 0;font-size:11px;line-height:1.6;color:#9ca3af}
`;

let settingsHost = null;
let activeSite = "";
let activeLabel = "";
let activeKind = "video";
let activeDownloadPoints = null;

export function setSettingsAdapter(adapter) {
  if (!adapter) return;
  if (typeof adapter === "string") {
    activeSite = adapter;
    activeLabel = adapter;
    activeDownloadPoints = null;
  } else {
    activeSite = String(adapter.id || "");
    activeLabel = String(adapter.label || activeSite);
    activeDownloadPoints = adapter.downloadPoints || null;
  }
}

function availableKinds() {
  if (!activeDownloadPoints) return NAMING_KINDS;
  const types = new Set(activeDownloadPoints.map((p) => p.type));
  const kinds = NAMING_KINDS.filter((k) => types.has(k));
  return kinds.length ? kinds : NAMING_KINDS;
}

const PREVIEW_KNOWN_TAGS = new Set(NAMING_TAG_GROUPS.flatMap((g) => g.items.map((i) => i.tag)));

const PREVIEW_SAMPLES = {
  video: {
    ext: ".mp4",
    lines: 1,
    meta: {
      item: {
        videoId: "7600000000000000001",
        title: "一个非常非常长的视频标题用来测试文件名清洗效果",
        author: "作者甲",
        publishedAt: "2026-12-20T10:00:00+08:00",
      },
      stream: { label: "1080p" },
      platform: "douyin",
    },
    batch: { date: "20261221", seq: 1 },
  },
  image: {
    ext: ".webp",
    lines: 2,
    meta: {
      item: { videoId: "n1", title: "图文作品标题", author: "作者甲", images: ["a", "b"] },
      stream: { kind: "all", label: "全部（2 张）" },
      platform: "douyin",
    },
    batch: { date: "20261221", seq: 1 },
  },
  audio: {
    ext: ".mp3",
    lines: 1,
    meta: {
      item: { videoId: "m1", title: "原声配乐", author: "歌手乙", music: true },
      stream: { label: "原声音频" },
      platform: "douyin",
    },
    batch: { date: "20261221", seq: 2 },
  },
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function renderNamingPreview(root) {
  const input = root.querySelector(".fmt");
  const formatter = input.value.trim() || DEFAULT_NAMING_FORMAT;
  const sample = PREVIEW_SAMPLES[activeKind] || PREVIEW_SAMPLES.video;
  const meta = {
    ...sample.meta,
    platform: activeSite || sample.meta.platform,
    platformLabel: activeLabel,
    downloadPoint: { type: activeKind },
  };
  const lines = [];
  for (let i = 0; i < sample.lines; i++) {
    const base = formatBaseName(formatter, meta, sample.batch);
    lines.push(sample.lines > 1 ? base + "_" + String(i + 1).padStart(2, "0") + sample.ext : base + sample.ext);
  }
  root.querySelector(".files").innerHTML = lines
    .map((name) => `<div class="file-line"><span class="dot"></span><code>${escapeHtml(name)}</code></div>`)
    .join("");
  const tokens = [...new Set([...formatter.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]))];
  const available = new Set(namingTagGroups(activeDownloadPoints, activeKind).flatMap((g) => g.items.map((i) => i.tag)));
  const unknown = tokens.filter((k) => !PREVIEW_KNOWN_TAGS.has(k));
  const unavailable = tokens.filter((k) => PREVIEW_KNOWN_TAGS.has(k) && !available.has(k));
  const notes = [];
  if (unknown.length) notes.push(`<span class="warn">未知标签 ${unknown.map((k) => `{${k}}`).join("、")} 会原样保留</span>`);
  if (unavailable.length) notes.push(`<span class="warn">当前站点/类型不提供 ${unavailable.map((k) => `{${k}}`).join("、")}</span>`);
  if (sample.lines > 1) notes.push("图文多文件保存时自动追加 _01、_02… 编号，无需写进命名格式");
  notes.push("扩展名自动补；非法字符替换为 _；连续分隔符会合并；空标签不留多余下划线");
  root.querySelector(".preview-note").innerHTML = notes.join("<br>");
}

function renderRows(root) {
  const names = dirNames();
  const supported = dirApiSupported();
  const row = root.querySelector('[data-row="dir"]');
  if (!row) return;
  const kind = activeKind;
  row.dataset.kind = kind;
  row.querySelector(".name").textContent = dirLabel(kind);
  const path = row.querySelector(".path");
  const pick = row.querySelector('[data-act="pick"]');
  const clear = row.querySelector('[data-act="clear"]');
  const name = names[kind];
  path.textContent = name || (supported ? "未设置 · 浏览器默认下载目录" : "当前浏览器不支持");
  path.classList.toggle("empty", !name);
  pick.disabled = !supported;
  pick.textContent = name ? "更换…" : "选择目录…";
  clear.style.display = name ? "" : "none";
  root.querySelector('[data-tip="dirs"]').textContent = supported
    ? "命名格式与目录均按当前站点、按类型分别保存；同一站点的子域共享命名格式，目录由浏览器按站点分别授权。"
    : "目录选择仅支持 Chrome / Edge 桌面版，其它浏览器只能使用默认下载目录。";
}

function renderTagMenu(root) {
  const menu = root.querySelector('[data-role="tag-menu"]');
  if (!menu) return;
  menu.innerHTML = namingTagGroups(activeDownloadPoints, activeKind)
    .map(
      (g) => `
      <div class="tag-group">${g.group}</div>
      ${g.items
        .map(
          (item) =>
            `<button class="tag-item" type="button" data-tag="${item.tag}"><code>{${item.tag}}</code><span>${item.label} · ${item.desc}</span></button>`
        )
        .join("")}`
    )
    .join("");
}

function renderKind(root) {
  root.querySelectorAll(".tab").forEach((btn) => btn.classList.toggle("active", btn.dataset.kind === activeKind));
  const input = root.querySelector(".fmt");
  const stored = namingFormat(activeSite, activeKind);
  input.value = stored === DEFAULT_NAMING_FORMAT ? "" : stored;
  renderTagMenu(root);
  renderRows(root);
  renderNamingPreview(root);
}

export function openSettings(adapter) {
  if (adapter != null && adapter !== "") setSettingsAdapter(adapter);
  if (settingsHost && settingsHost.isConnected) {
    renderKind(settingsHost.shadowRoot);
    return settingsHost;
  }
  const kinds = availableKinds();
  if (!kinds.includes(activeKind)) activeKind = kinds[0];
  const host = document.createElement("div");
  host.setAttribute("data-dl-settings", "1");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
  const root = host.attachShadow({ mode: "open" });
  const siteLabel = activeLabel;
  root.innerHTML = `
    <style>${PANEL_CSS}</style>
    <div class="mask">
      <section class="panel" role="dialog" aria-label="下载设置">
        <div class="head"><h2>下载设置${siteLabel ? `<span class="site">${escapeHtml(siteLabel)}</span>` : ""}</h2><button class="close" data-act="close" title="关闭">✕</button></div>
        <div class="body">
          <div class="tabs">
            ${kinds.map((kind) => `<button class="tab" data-kind="${kind}" type="button">${dirLabel(kind)}</button>`).join("")}
          </div>
          <div class="section">
            <div class="section-title">命名格式</div>
            <div class="naming-wrap">
              <input class="fmt" data-act="naming" type="text" spellcheck="false" autocomplete="off" aria-label="命名格式" placeholder="默认 ${DEFAULT_NAMING_FORMAT}">
              <button class="tag-btn" data-act="tag-toggle" type="button">＋ 标签 ▾</button>
              <div class="tag-menu" data-role="tag-menu" role="menu"></div>
            </div>
            <div class="preview-box">
              <div class="preview-head"><span class="preview-title">文件名预览</span></div>
              <div class="files"></div>
              <div class="preview-note"></div>
            </div>
          </div>
          <div class="section">
            <div class="section-title">保存目录</div>
            <div class="row" data-row="dir">
              <span class="name"></span>
              <span class="path"></span>
              <button class="act" data-act="pick">选择目录…</button>
              <button class="act ghost" data-act="clear">清除</button>
            </div>
            <p class="tip" data-tip="dirs"></p>
          </div>
        </div>
      </section>
    </div>`;

  const input = root.querySelector(".fmt");
  const menu = root.querySelector('[data-role="tag-menu"]');

  const closeMenu = () => menu.classList.remove("open");
  const onDocClick = () => closeMenu();
  const close = () => {
    host.remove();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("click", onDocClick);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("click", onDocClick);
  root.querySelector(".mask").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) close();
  });
  root.querySelectorAll('[data-act="close"]').forEach((b) => b.addEventListener("click", close));

  input.addEventListener("input", () => {
    setNamingFormat(activeSite, activeKind, input.value);
    renderNamingPreview(root);
  });
  input.addEventListener("blur", () => {
    input.value = input.value.trim() ? namingFormat(activeSite, activeKind) : "";
    renderNamingPreview(root);
  });
  root.querySelector('[data-act="tag-toggle"]').addEventListener("click", (e) => {
    e.stopPropagation();
    menu.classList.toggle("open");
  });
  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    const btn = e.target && e.target.closest ? e.target.closest(".tag-item") : null;
    if (!btn) return;
    const token = `{${btn.dataset.tag}}`;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + token + input.value.slice(end);
    const pos = start + token.length;
    input.focus();
    input.setSelectionRange(pos, pos);
    closeMenu();
    setNamingFormat(activeSite, activeKind, input.value);
    renderNamingPreview(root);
  });
  root.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeKind = btn.dataset.kind;
      closeMenu();
      renderKind(root);
    });
  });
  const row = root.querySelector('[data-row="dir"]');
  row.querySelector('[data-act="pick"]').addEventListener("click", async () => {
    const kind = activeKind;
    const btn = row.querySelector('[data-act="pick"]');
    btn.disabled = true;
    try {
      const name = await pickDir(kind);
      toastLite(root, "✓ " + dirLabel(kind) + "目录：" + name);
    } catch (e) {
      if (!e || e.name !== "AbortError") toastLite(root, "✗ " + (e && e.message ? e.message : e));
    } finally {
      renderRows(root);
    }
  });
  row.querySelector('[data-act="clear"]').addEventListener("click", async () => {
    await clearDir(activeKind);
    renderRows(root);
  });

  document.documentElement.appendChild(host);
  settingsHost = host;
  renderKind(root);
  return host;
}

// 面板自己的轻提示：这个上下文里没有 kernel 的 toast，别为一行字反向依赖 ui.js
function toastLite(root, msg) {
  let el = root.querySelector(".lite-toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "lite-toast";
    el.style.cssText =
      "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);background:#111827;color:#fff;" +
      "padding:8px 14px;border-radius:8px;font-size:12px;max-width:70vw;box-shadow:0 4px 16px rgba(0,0,0,.4);";
    root.appendChild(el);
  }
  el.textContent = msg;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.remove(), 2600);
}

// 品牌标记：主 logo 的 V（顶部开口 + 内凹箭头）单条闭合路径，1024 网格
const LOGO_PATH =
  "M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z";

const GEAR_SVG =
  '<svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">' +
  `<path fill="#FF4700" fill-rule="evenodd" d="${LOGO_PATH}"/></svg>`;

// 页内固定入口：贴右下角，圆形黑底斜向微渐变 + 橙色 V（描边只做深底分离，尽量浅）
export function mountSettingsEntry(adapter) {
  setSettingsAdapter(adapter);
  if (document.querySelector("[data-dl-gear]")) return;
  const btn = document.createElement("button");
  btn.setAttribute("data-dl-gear", "1");
  btn.title = "短视频下载器 · 下载设置";
  btn.innerHTML = GEAR_SVG;
  btn.style.cssText =
    "position:fixed;right:16px;bottom:16px;z-index:99998;width:32px;height:32px;padding:0;line-height:0;" +
    "display:grid;place-items:center;border-radius:50%;" +
    "background:linear-gradient(135deg,#2E323C 0%,#0E1014 100%);" +
    "border:1px solid rgba(255,255,255,.08);cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.45);" +
    "opacity:.92;transition:opacity .15s;";
  btn.addEventListener("mouseenter", () => (btn.style.opacity = "1"));
  btn.addEventListener("mouseleave", () => (btn.style.opacity = ".92"));
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openSettings();
  });
  document.documentElement.appendChild(btn);
}
