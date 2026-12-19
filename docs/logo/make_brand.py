# 生成品牌资产：README 头图 + 一页使用规范（橙黑两色体系）
import pathlib

ROOT = pathlib.Path(__file__).parent
D = "M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z"
FONT = "Segoe UI, Microsoft YaHei, sans-serif"
ORANGE, DEEP, INK = "#FF4700", "#C23600", "#15171C"


def mark(fill, size, x, y):
    return f'<g transform="translate({x} {y}) scale({size / 1024})"><path fill="{fill}" fill-rule="evenodd" d="{D}"/></g>'


# --- README / Release 头图 1200×320 ---
h = [f'<rect width="1200" height="320" fill="{INK}"/>']
h.append('<rect x="0" y="0" width="8" height="320" fill="#FF4700"/>')
h.append(mark("#ffffff", 112, 72, 104))
h.append(f'<text x="216" y="176" font-family="{FONT}" font-size="40" font-weight="700" fill="#f5f6f8">短视频下载器</text>')
h.append(f'<text x="218" y="212" font-family="{FONT}" font-size="17" fill="#9aa2ad">抖音 / B站 / 小红书 / YouTube · 视频与图文下载 · 无后端</text>')
h.append(f'<text x="218" y="248" font-family="{FONT}" font-size="14" fill="#FF4700">Tampermonkey userscript · @grant none</text>')
(ROOT / "readme-header.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320" width="1200" height="320">' + "".join(h) + "</svg>",
    encoding="utf-8",
)

# --- 一页规范 1240×940 ---
W, H = 1240, 1010
p = [f'<rect width="{W}" height="{H}" fill="#ffffff"/>']
p.append(f'<text x="48" y="62" font-family="{FONT}" font-size="30" font-weight="700" fill="{INK}">短视频下载器 · 品牌规范</text>')
p.append(f'<text x="48" y="90" font-family="{FONT}" font-size="15" fill="#6b7280">橙黑两色体系 · 主色 {ORANGE} · V 形即低头下载箭头</text>')

# 色彩
p.append(f'<text x="48" y="136" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">色彩</text>')
sw = [(ORANGE, "主色", "V / 图标底", "#ffffff"), (DEEP, "深橙", "一色打印", "#ffffff"), (INK, "墨黑", "深色底 / 文字", "#ffffff"), ("#FFFFFF", "白", "反白 V / 浅底", INK)]
x = 48
for fill, name, use, fg in sw:
    p.append(f'<rect x="{x}" y="152" width="268" height="96" rx="12" fill="{fill}" stroke="#e3e6ea"/>')
    p.append(f'<text x="{x + 16}" y="188" font-family="{FONT}" font-size="15" font-weight="600" fill="{fg}">{name}</text>')
    p.append(f'<text x="{x + 16}" y="212" font-family="Segoe UI, sans-serif" font-size="13" fill="{fg}" opacity=".85">{fill}</text>')
    p.append(f'<text x="{x + 16}" y="234" font-family="{FONT}" font-size="12" fill="{fg}" opacity=".7">{use}</text>')
    x += 284

# 尺寸与留白
p.append(f'<text x="48" y="300" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">最小尺寸与留白</text>')
p.append(f'<rect x="48" y="316" width="560" height="200" rx="12" fill="#fafafa" stroke="#e3e6ea"/>')
p.append(mark(ORANGE, 96, 84, 368))
p.append(mark(ORANGE, 32, 218, 400))
p.append(mark(ORANGE, 24, 274, 404))
p.append(mark(ORANGE, 16, 318, 408))
for tx, lb in ((84, "96"), (218, "32"), (274, "24"), (318, "16")):
    p.append(f'<text x="{tx}" y="500" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{lb}</text>')
p.append(f'<text x="392" y="392" font-family="{FONT}" font-size="13" fill="#4b5563">UI 最小 24px</text>')
p.append(f'<text x="392" y="416" font-family="{FONT}" font-size="13" fill="#4b5563">favicon 16px 用简化版</text>')
p.append(f'<text x="392" y="440" font-family="{FONT}" font-size="13" fill="#4b5563">四周留白 ≥ 高度的 1/4</text>')

# 反白与深色
p.append(f'<rect x="632" y="316" width="560" height="200" rx="12" fill="{INK}"/>')
p.append(mark("#ffffff", 96, 668, 368))
p.append(f'<text x="800" y="404" font-family="{FONT}" font-size="14" fill="#f2f4f7">深色底一律用反白 V</text>')
p.append(f'<text x="800" y="430" font-family="{FONT}" font-size="13" fill="#9aa2ad">箭头负形透出底色，不可填色</text>')

# 用法正误
p.append(f'<text x="48" y="566" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">允许 / 禁止</text>')
ok = ["主色 #FF4700 或反白使用", "等比缩放（锁宽高比）", "深色底配白 V", "一色印刷用 #C23600"]
no = ["不得旋转、拉伸、倾斜", "不得给 V 加描边 / 阴影 / 渐变", "不得把箭头负形填成实心", "不得在橙色上再叠彩色图形"]
p.append(f'<rect x="48" y="582" width="560" height="212" rx="12" fill="#f6fdf9" stroke="#34d399"/>')
p.append(f'<rect x="632" y="582" width="560" height="212" rx="12" fill="#fff6f4" stroke="#FF4700"/>')
p.append(f'<text x="72" y="614" font-family="{FONT}" font-size="14" font-weight="600" fill="#0f7c4f">✓ 正确</text>')
p.append(f'<text x="656" y="614" font-family="{FONT}" font-size="14" font-weight="600" fill="{DEEP}">✕ 错误</text>')
for i, t in enumerate(ok):
    p.append(f'<text x="72" y="{650 + i * 34}" font-family="{FONT}" font-size="13" fill="#134e3a">· {t}</text>')
for i, t in enumerate(no):
    p.append(f'<text x="656" y="{650 + i * 34}" font-family="{FONT}" font-size="13" fill="#7c2d12">· {t}</text>')

# 交付清单
p.append(f'<text x="48" y="842" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">交付文件</text>')
files = [
    "vdl-mono-#FF4700.svg 主标 · vdl-black.svg 纯黑 · vdl-white.svg 反白 · vdl-square.svg 方形画布",
    "vdl-app-icon.svg / icon-512.png / icon-192.png / maskable-512.png —— 应用图标（橙底白 V）",
    "favicon.ico（16/32/48/64）· favicon.svg · apple-touch-icon.png · site.webmanifest",
    "PNG 512 / 256 / 128 / 64 / 32 / 16（透明底，彩色 / 黑 / 白各一套）· readme-header.png 1200×320",
]
for i, t in enumerate(files):
    p.append(f'<text x="48" y="{878 + i * 22}" font-family="{FONT}" font-size="12" fill="#6b7280">· {t}</text>')

(ROOT / "brand-spec.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(p) + "</svg>",
    encoding="utf-8",
)
print("wrote readme-header.svg, brand-spec.svg")
