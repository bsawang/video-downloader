# 生成品牌资产：README 头图 + 一页使用规范（圆形黑底斜向微渐变 + 橙 V）
import pathlib

ROOT = pathlib.Path(__file__).parent
D = "M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z"
FONT = "Segoe UI, Microsoft YaHei, sans-serif"
ORANGE, DEEP, INK = "#FF4700", "#C23600", "#15171C"
G1, G2 = "#2E323C", "#0E1014"


def defs():
    return (
        "<defs>"
        f'<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{G1}"/><stop offset="1" stop-color="{G2}"/>'
        "</linearGradient></defs>"
    )


def mark(fill, size, x, y):
    return f'<g transform="translate({x} {y}) scale({size / 1024})"><path fill="{fill}" fill-rule="evenodd" d="{D}"/></g>'


def badge(size, x, y, shape="circle", stroke=0.08, fill="url(#g)"):
    """(x, y) 为左上角"""
    cx, cy = x + size / 2, y + size / 2
    st = f' stroke="rgba(255,255,255,{stroke})" stroke-width="{size / 128:.2f}"' if stroke else ""
    if shape == "circle":
        bg = f'<circle cx="{cx}" cy="{cy}" r="{size / 2:.2f}" fill="{fill}"{st}/>'
    else:
        bg = f'<rect x="{x}" y="{y}" width="{size}" height="{size}" rx="{size * 0.2237:.2f}" fill="{fill}"{st}/>'
    k = 0.60 * size / 868.0
    return bg + (
        f'<g transform="translate({cx - 512 * k:.2f} {cy - 532 * k:.2f}) scale({k:.5f})">'
        f'<path fill="{ORANGE}" fill-rule="evenodd" d="{D}"/></g>'
    )


# --- README / Release 头图 1200×320 ---
h = [f'<rect width="1200" height="320" fill="{INK}"/>', defs(), '<rect x="0" y="0" width="8" height="320" fill="#FF4700"/>']
h.append(badge(112, 72, 104))
h.append(f'<text x="216" y="176" font-family="{FONT}" font-size="40" font-weight="700" fill="#f5f6f8">短视频下载器</text>')
h.append(f'<text x="218" y="212" font-family="{FONT}" font-size="17" fill="#9aa2ad">抖音 / B站 / 小红书 / YouTube · 视频与图文下载 · 无后端</text>')
h.append(f'<text x="218" y="248" font-family="{FONT}" font-size="14" fill="#FF4700">Tampermonkey userscript · @grant none</text>')
(ROOT / "readme-header.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320" width="1200" height="320">' + "".join(h) + "</svg>",
    encoding="utf-8",
)

# --- 一页规范 1240×1120 ---
W, H = 1240, 1250
p = [f'<rect width="{W}" height="{H}" fill="#ffffff"/>', defs()]
p.append(f'<text x="48" y="62" font-family="{FONT}" font-size="30" font-weight="700" fill="{INK}">短视频下载器 · 品牌规范</text>')
p.append(f'<text x="48" y="90" font-family="{FONT}" font-size="15" fill="#6b7280">圆形 · 斜向微渐变黑底 · 橙色 V；Apple 场合用圆角矩形备选</text>')

# 色彩
p.append(f'<text x="48" y="136" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">色彩</text>')
p.append(f'<rect x="48" y="152" width="268" height="96" rx="12" fill="url(#g)" stroke="#e3e6ea"/>')
p.append(f'<text x="64" y="188" font-family="{FONT}" font-size="15" font-weight="600" fill="#ffffff">渐变底</text>')
p.append(f'<text x="64" y="212" font-family="Segoe UI, sans-serif" font-size="13" fill="#ffffff" opacity=".85">#2E323C → #0E1014</text>')
p.append(f'<text x="64" y="234" font-family="{FONT}" font-size="12" fill="#ffffff" opacity=".7">135° · 明度差 ≤ 15%</text>')
sw = [(ORANGE, "主色", "V / 图标标", "#ffffff"), (DEEP, "深橙", "一色印刷", "#ffffff"), (INK, "墨黑", "小尺寸纯色底 / 文字", "#ffffff")]
x = 332
for fill, name, use, fg in sw:
    p.append(f'<rect x="{x}" y="152" width="268" height="96" rx="12" fill="{fill}" stroke="#e3e6ea"/>')
    p.append(f'<text x="{x + 16}" y="188" font-family="{FONT}" font-size="15" font-weight="600" fill="{fg}">{name}</text>')
    p.append(f'<text x="{x + 16}" y="212" font-family="Segoe UI, sans-serif" font-size="13" fill="{fg}" opacity=".85">{fill}</text>')
    p.append(f'<text x="{x + 16}" y="234" font-family="{FONT}" font-size="12" fill="{fg}" opacity=".7">{use}</text>')
    x += 284

# 形状
p.append(f'<text x="48" y="300" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">形状</text>')
p.append(f'<rect x="48" y="316" width="560" height="196" rx="12" fill="#fafbfc" stroke="#e3e6ea"/>')
p.append(badge(96, 84, 366))
p.append(badge(48, 208, 414))
p.append(badge(24, 282, 438))
p.append(badge(16, 330, 446))
p.append(f'<text x="392" y="392" font-family="{FONT}" font-size="13" fill="#4b5563">标准标志：圆形</text>')
p.append(f'<text x="392" y="418" font-family="{FONT}" font-size="13" fill="#4b5563">TM 列表 / favicon / 页内按钮</text>')
p.append(f'<text x="392" y="444" font-family="{FONT}" font-size="13" fill="#4b5563">16px 纯色 #101216，不描边</text>')
p.append(f'<text x="392" y="470" font-family="{FONT}" font-size="13" fill="#4b5563">描边 rgba(255,255,255,.08)</text>')
p.append(f'<rect x="632" y="316" width="560" height="196" rx="12" fill="#fafbfc" stroke="#e3e6ea"/>')
p.append(badge(96, 668, 366, shape="squircle"))
p.append(badge(40, 786, 402, shape="squircle"))
p.append(f'<text x="884" y="392" font-family="{FONT}" font-size="13" fill="#4b5563">Apple 场合备选：圆角矩形</text>')
p.append(f'<text x="884" y="418" font-family="{FONT}" font-size="13" fill="#4b5563">圆角 = 边长 × 22.37%</text>')
p.append(f'<text x="884" y="444" font-family="{FONT}" font-size="13" fill="#4b5563">iOS 主屏 / macOS / App Store</text>')
p.append(f'<text x="884" y="470" font-family="{FONT}" font-size="13" fill="#4b5563">apple-touch 导出满幅，圆角交给系统</text>')

# 尺寸与留白
p.append(f'<text x="48" y="560" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">最小尺寸与留白</text>')
p.append(f'<rect x="48" y="576" width="560" height="200" rx="12" fill="#fafbfc" stroke="#e3e6ea"/>')
for s, bx in ((96, 84), (48, 208), (32, 282), (24, 330), (16, 372)):
    p.append(badge(s, bx, 676 - s / 2))
for tx, lb in ((84, "96"), (208, "48"), (282, "32"), (330, "24"), (372, "16")):
    p.append(f'<text x="{tx}" y="748" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{lb}</text>')
p.append(f'<text x="424" y="646" font-family="{FONT}" font-size="13" fill="#4b5563">UI 最小 24px</text>')
p.append(f'<text x="424" y="670" font-family="{FONT}" font-size="13" fill="#4b5563">16px 只保留 V 与圆形底</text>')
p.append(f'<text x="424" y="694" font-family="{FONT}" font-size="13" fill="#4b5563">留白 ≥ 徽标直径的 1/4</text>')
p.append(f'<rect x="632" y="576" width="560" height="200" rx="12" fill="{INK}"/>')
p.append(badge(88, 668, 632))
p.append(f'<text x="792" y="668" font-family="{FONT}" font-size="14" fill="#f2f4f7">深色页面靠 .08 描边分离</text>')
p.append(f'<text x="792" y="694" font-family="{FONT}" font-size="13" fill="#9aa2ad">对比度来自 V 本身，不描黑边</text>')
p.append(f'<text x="792" y="720" font-family="{FONT}" font-size="13" fill="#9aa2ad">浅色页面直接放圆形，无需描边</text>')

# 用法正误
p.append(f'<text x="48" y="826" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">允许 / 禁止</text>')
ok = ["圆形黑底 + 橙色 V（标准）", "Apple 场合用圆角矩形", "小尺寸（16/24）纯色底、无描边", "一色印刷时 V 用 #C23600"]
no = ["不得用橙色做整块底", "不得给 V 加描边 / 阴影 / 彩虹渐变", "不得把箭头负形填成实心", "不得两种外形混用同一套尺寸表"]
p.append(f'<rect x="48" y="842" width="560" height="212" rx="12" fill="#f6fdf9" stroke="#34d399"/>')
p.append(f'<rect x="632" y="842" width="560" height="212" rx="12" fill="#fff6f4" stroke="#FF4700"/>')
p.append(f'<text x="72" y="874" font-family="{FONT}" font-size="14" font-weight="600" fill="#0f7c4f">✓ 正确</text>')
p.append(f'<text x="656" y="874" font-family="{FONT}" font-size="14" font-weight="600" fill="{DEEP}">✕ 错误</text>')
for i, t in enumerate(ok):
    p.append(f'<text x="72" y="{910 + i * 34}" font-family="{FONT}" font-size="13" fill="#134e3a">· {t}</text>')
for i, t in enumerate(no):
    p.append(f'<text x="656" y="{910 + i * 34}" font-family="{FONT}" font-size="13" fill="#7c2d12">· {t}</text>')

# 交付清单
p.append(f'<text x="48" y="1102" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">交付文件</text>')
files = [
    "vdl-app-icon.svg / 16–512.png（圆形标准标志）· vdl-square.svg（圆角矩形备选）",
    "icon.png 128（TM 列表 / Release 资产）· icon-192 / icon-512 / maskable-512.png",
    "favicon.svg · favicon.ico（16/24/32/48/64）· apple-touch-icon.png 180（满幅）· site.webmanifest",
    "vdl-mono-#FF4700 / vdl-black / vdl-white（透明底纯 V，用于水印与单色场景）· readme-header.png",
]
for i, t in enumerate(files):
    p.append(f'<text x="48" y="{1136 + i * 24}" font-family="{FONT}" font-size="12" fill="#6b7280">· {t}</text>')

(ROOT / "brand-spec.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(p) + "</svg>",
    encoding="utf-8",
)
print("wrote readme-header.svg, brand-spec.svg")
