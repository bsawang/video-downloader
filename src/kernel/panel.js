import { dirApiSupported, dirNames, dirLabel, pickDir, clearDir } from "./settings.js";

// 设置面板：TM 在 @grant none 下没有原生菜单可用，界面只能自己画；
// 用 Shadow DOM 隔离站点样式，避免被播放器/弹层的全局 CSS 污染。
const PANEL_CSS = `
:host{all:initial}
.mask{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;
  font:13px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#f3f4f6}
.panel{width:380px;max-width:calc(100vw - 32px);background:#1f2937;border:1px solid #374151;border-radius:12px;
  box-shadow:0 12px 40px rgba(0,0,0,.55);overflow:hidden}
.head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #374151}
.head h2{margin:0;font-size:14px;font-weight:600}
.close{background:none;border:none;color:#9ca3af;font-size:16px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px}
.close:hover{background:#374151;color:#f3f4f6}
.body{padding:6px 14px 12px}
.row{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #2b3543}
.row:last-of-type{border-bottom:none}
.name{width:34px;flex:none;color:#9ca3af}
.path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e5e7eb}
.path.empty{color:#6b7280}
button.act{flex:none;background:#374151;color:#f3f4f6;border:none;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px}
button.act:hover{background:#4b5563}
button.act:disabled{opacity:.45;cursor:not-allowed}
button.act.ghost{background:none;color:#9ca3af}
button.act.ghost:hover{background:#374151;color:#f3f4f6}
.tip{margin:10px 0 0;font-size:11px;line-height:1.6;color:#9ca3af}
`;

let settingsHost = null;

function renderRows(root) {
  const names = dirNames();
  const supported = dirApiSupported();
  for (const kind of ["image", "video"]) {
    const row = root.querySelector(`[data-row="${kind}"]`);
    if (!row) continue;
    const path = row.querySelector(".path");
    const pick = row.querySelector('[data-act="pick"]');
    const clear = row.querySelector('[data-act="clear"]');
    const name = names[kind];
    path.textContent = name || (supported ? "未设置 · 浏览器默认下载目录" : "当前浏览器不支持");
    path.classList.toggle("empty", !name);
    pick.disabled = !supported;
    pick.textContent = name ? "更换…" : "选择目录…";
    clear.style.display = name ? "" : "none";
  }
  root.querySelector(".tip").textContent = supported
    ? "首次选择后浏览器会要求一次目录授权；清除浏览器站点数据后需重选。未设置的类别落默认下载目录。"
    : "目录选择仅支持 Chrome / Edge 桌面版，其它浏览器只能使用默认下载目录。";
}

export function openSettings() {
  if (settingsHost && settingsHost.isConnected) {
    renderRows(settingsHost.shadowRoot);
    return settingsHost;
  }
  const host = document.createElement("div");
  host.setAttribute("data-dl-settings", "1");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>${PANEL_CSS}</style>
    <div class="mask">
      <section class="panel" role="dialog" aria-label="下载设置">
        <div class="head"><h2>下载设置</h2><button class="close" data-act="close" title="关闭">✕</button></div>
        <div class="body">
          ${["image", "video"]
            .map(
              (kind) => `
            <div class="row" data-row="${kind}">
              <span class="name">${dirLabel(kind)}</span>
              <span class="path"></span>
              <button class="act" data-act="pick">选择目录…</button>
              <button class="act ghost" data-act="clear">清除</button>
            </div>`
            )
            .join("")}
          <p class="tip"></p>
        </div>
      </section>
    </div>`;

  const close = () => {
    host.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey, true);
  root.querySelector(".mask").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) close();
  });
  root.querySelectorAll('[data-act="close"]').forEach((b) => b.addEventListener("click", close));

  for (const kind of ["image", "video"]) {
    const row = root.querySelector(`[data-row="${kind}"]`);
    row.querySelector('[data-act="pick"]').addEventListener("click", async () => {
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
      await clearDir(kind);
      renderRows(root);
    });
  }

  document.documentElement.appendChild(host);
  settingsHost = host;
  renderRows(root);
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
export function mountSettingsEntry() {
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
