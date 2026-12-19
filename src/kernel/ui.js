import { openSettings } from "./panel.js";

let activePop = null;
let toastEl = null;
let hoverStyle = null;

// hover 揭示走 CSS 而不是 mouseenter 监听：按钮挂载时指针可能已经停在卡片上，
// 浏览器不会再补发 mouseenter，监听方案会出现「不动鼠标就一直不显示」。
export function ensureHoverStyle() {
  if (hoverStyle && hoverStyle.isConnected) return;
  const root = document.head || document.documentElement;
  if (!root) return;
  hoverStyle = document.createElement("style");
  hoverStyle.textContent = "[data-dl-hover]:hover>[data-dl-icon]{display:block!important}";
  root.appendChild(hoverStyle);
}

const SIDES = ["top", "right", "bottom", "left"];

// pos 只收数字像素值，避免平台配置写进任意 CSS
function sideCss(pos, fallback) {
  const css = pos
    ? SIDES.filter((k) => typeof pos[k] === "number")
        .map((k) => k + ":" + pos[k] + "px;")
        .join("")
    : "";
  return css || fallback;
}

// 按钮继承站点字体，小红书正文栈把 emoji 字体排在前面，⬇ 会被渲染成彩色 emoji；
// 这里钉死纯文本栈（含 Symbols 字体才画得出 ⬇），保持原来的单色箭头
const FONT = 'font-family:system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",' +
  '"Segoe UI Symbol","Apple Symbols","Noto Sans Symbols 2",sans-serif;';

// 卡片按钮用图标而不是文字：⬇ 在不同站点字体会被 emoji 化，且文字按钮更挡缩略图。
// 只留一个向下的箭头，不画托盘：26px 的圆里图形占中心约 9px，够认且不糊。
const CARD_ICON =
  '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<circle cx="12" cy="12" r="10.7" fill="rgba(0,0,0,.62)" stroke="rgba(255,255,255,.8)" stroke-width="1.2"/>' +
  '<path d="M12 7.8v7.1" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>' +
  '<path d="M9 11.9 12 14.9l3-3" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
  "</svg>";

// 详情按钮沿用卡片图标那套语言：半透明黑底 + 白描边 + 白箭头，只是多了「下载」两个字
const DETAIL_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"' +
  ' style="vertical-align:-2px;margin-right:5px">' +
  '<path d="M12 4.6v11" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +
  '<path d="M7.4 10.9 12 15.5l4.6-4.6" fill="none" stroke="#fff" stroke-width="2.4"' +
  ' stroke-linecap="round" stroke-linejoin="round"/>' +
  "</svg>";

export function createButton(item, { isDetail, onPick, onOpen, iconRight, pos, alwaysShow, fixed }) {
  const btn = document.createElement("button");
  btn.setAttribute("data-dl-icon", "1");
  if (isDetail) btn.innerHTML = DETAIL_ICON + "下载";
  else btn.innerHTML = CARD_ICON;
  btn.title = (item.title || "").slice(0, 30);
  // text-indent:0：站点有 [title^=「] 之类的规则，会把带 title 的按钮按标题排缩进
  // fixed：挂到页面级浮层（内核负责定位），用于站点覆盖层会盖住卡片按钮的场景
  const cardPos = fixed ? "position:fixed;pointer-events:auto;" : "position:absolute;top:8px;right:8px;";
  btn.style.cssText = isDetail
    ? "position:absolute;" + sideCss(pos, "right:16px;bottom:16px;") + "z-index:99999;text-indent:0;" + FONT +
      "background:rgba(0,0,0,.62);color:#fff;border:1px solid rgba(255,255,255,.8);border-radius:10px;" +
      "padding:5px 11px;font-size:13px;font-weight:600;cursor:pointer;" +
      "box-shadow:0 2px 6px rgba(0,0,0,.45);"
    : cardPos + "z-index:99999;padding:0;line-height:0;background:none;border:none;cursor:pointer;" +
      "filter:drop-shadow(0 1px 3px rgba(0,0,0,.45));";
  // 站点 hover 预览会用覆盖层盖住缩略图、让 :hover 失效（YouTube #video-preview），
  // 这类卡片改常显，按钮自身的 z-index 高于覆盖层即可保持可点
  btn.style.display = alwaysShow ? "block" : "none";
  // 卡片右上角常被站点自己的 hover 控件（如「稍后再看」）占用，按规则让位
  if (!isDetail && iconRight != null) btn.style.right = iconRight + "px";
  // onOpen：占位条目（卡片页只知 bvid）在弹层前现取档位，可能等接口
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    let cur = item;
    if (onOpen) {
      try {
        cur = await onOpen();
      } catch (err) {
        return;
      }
    }
    if (!cur || !cur.streams || !cur.streams.length || !btn.isConnected) return;
    openPopover(btn, cur, (stream) => onPick(stream, cur));
  });
  return btn;
}

export function openPopover(anchorEl, item, onPick) {
  closePopover();
  const rect = anchorEl.getBoundingClientRect();
  const pop = document.createElement("div");
  pop.setAttribute("data-dl-pop", "1");
  pop.style.cssText =
    "position:fixed;z-index:999999;background:#1f2937;color:#f3f4f6;" +
    "border-radius:10px;padding:6px;box-shadow:0 6px 20px rgba(0,0,0,.5);" +
    "font-size:13px;min-width:150px;" + FONT;
  const popW = 165;
  let left = rect.right - popW;
  if (left < 8) left = 8;
  let top = rect.bottom + 6;
  if (top + 175 > window.innerHeight) top = rect.top - 6 - 175;
  pop.style.left = left + "px";
  pop.style.top = top + "px";

  const title = document.createElement("div");
  title.textContent = (item.title || "").slice(0, 22);
  title.style.cssText =
    "font-weight:600;padding:6px 8px;border-bottom:1px solid #374151;margin-bottom:4px;" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;";
  pop.appendChild(title);

  for (const stream of item.streams) {
    const row = document.createElement("button");
    row.textContent = "⬇ " + stream.label;
    row.style.cssText =
      "display:block;width:100%;text-align:left;background:none;color:#f3f4f6;" +
      "border:none;padding:7px 8px;border-radius:6px;cursor:pointer;";
    row.addEventListener("mouseenter", () => (row.style.background = "#374151"));
    row.addEventListener("mouseleave", () => (row.style.background = "none"));
    row.addEventListener("click", (e) => {
      e.stopPropagation();
      onPick(stream);
      closePopover();
    });
    pop.appendChild(row);
  }

  // 设置入口：档位菜单是用户最容易看到的地方，齿轮入口在页面上另有固定一份
  const gear = document.createElement("button");
  gear.textContent = "⚙ 下载设置…";
  gear.setAttribute("data-dl-gear-row", "1");
  gear.style.cssText =
    "display:block;width:100%;text-align:left;background:none;color:#9ca3af;border:none;" +
    "border-top:1px solid #374151;margin-top:4px;padding:7px 8px;border-radius:6px;cursor:pointer;font-size:12px;";
  gear.addEventListener("mouseenter", () => (gear.style.background = "#374151"));
  gear.addEventListener("mouseleave", () => (gear.style.background = "none"));
  gear.addEventListener("click", (e) => {
    e.stopPropagation();
    closePopover();
    openSettings();
  });
  pop.appendChild(gear);

  document.documentElement.appendChild(pop);
  activePop = pop;
  setTimeout(() => document.addEventListener("click", onDocClick, true), 0);
  window.addEventListener("scroll", closePopover, { capture: true, once: true });
}

function onDocClick(e) {
  if (e.target.closest("[data-dl-pop]") || e.target.closest("[data-dl-icon]")) return;
  closePopover();
}

export function closePopover() {
  if (activePop) {
    activePop.remove();
    activePop = null;
  }
  document.removeEventListener("click", onDocClick, true);
}

export function toast(msg) {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.setAttribute("data-dl-toast", "1");
    toastEl.style.cssText =
      "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
      "background:#111827;color:#fff;padding:10px 18px;border-radius:8px;font-size:13px;" +
      "box-shadow:0 4px 16px rgba(0,0,0,.4);";
  }
  if (!toastEl.isConnected) document.documentElement.appendChild(toastEl);
  toastEl.textContent = msg;
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.remove(), 2500);
}
