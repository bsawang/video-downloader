# 生成最终效果预览：四种色彩版本 + 尺寸阶梯 + TM 列表/README 实际场景
import pathlib

ROOT = pathlib.Path(__file__).parent

MASTER = """
M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z
""".strip()


def mark(fill, size, x, y):
    return (
        f'<g transform="translate({x} {y}) scale({size / 1024})">'
        f'<path fill="{fill}" fill-rule="evenodd" d="{MASTER}"/></g>'
    )


COLOR = "#FF4700"
DARK = "#15171C"

W, H = 1240, 980
p = [f'<rect width="{W}" height="{H}" fill="#ffffff"/>']
FONT = "Segoe UI, Microsoft YaHei, sans-serif"
p.append(f'<text x="48" y="58" font-family="{FONT}" font-size="30" font-weight="700" fill="#111">短视频下载器 · logo 效果预览</text>')
p.append(f'<text x="48" y="86" font-family="{FONT}" font-size="15" fill="#6b7280">单条闭合路径（真镂空），角度已 snap 到 60° / 120°</text>')

# 1) 四种色彩版本
variants = [
    ("彩色 #FF4700（白底）", "#ffffff", COLOR),
    ("纯黑（白底）", "#ffffff", "#111111"),
    ("反白 #FFFFFF（深底）", DARK, "#ffffff"),
    ("单色深橙（白底）", "#ffffff", "#C23600"),
]
x = 48
for i, (label, bg, fill) in enumerate(variants):
    y = 122
    p.append(f'<rect x="{x}" y="{y}" width="268" height="272" rx="16" fill="{bg}" stroke="#e3e6ea"/>')
    p.append(mark(fill, 168, x + 50, y + 36))
    p.append(f'<text x="{x + 20}" y="{y + 24 + 224}" font-family="{FONT}" font-size="13" fill="{"#9aa2ad" if bg == DARK else "#4b5563"}">{label}</text>')
    x += 284

# 2) 尺寸阶梯（浅底 + 深底各一行）
p.append(f'<text x="48" y="440" font-family="{FONT}" font-size="16" font-weight="600" fill="#111">尺寸阶梯</text>')
p.append(f'<rect x="48" y="456" width="1144" height="112" rx="12" fill="#fafafa" stroke="#e3e6ea"/>')
x = 76
for s in (96, 64, 48, 32, 24, 16):
    p.append(mark(COLOR, s, x, 512 - s // 2))
    p.append(f'<text x="{x}" y="556" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{s}</text>')
    x += s + 70
p.append(f'<rect x="48" y="584" width="1144" height="112" rx="12" fill="{DARK}"/>')
x = 76
for s in (96, 64, 48, 32, 24, 16):
    p.append(mark("#ffffff", s, x, 640 - s // 2))
    p.append(f'<text x="{x}" y="684" font-family="Segoe UI, sans-serif" font-size="11" fill="#6b7280">{s}</text>')
    x += s + 70

# 3) 实际场景：TM 脚本列表 32px
p.append(f'<rect x="48" y="716" width="560" height="220" rx="14" fill="#ffffff" stroke="#e3e6ea"/>')
p.append(f'<text x="72" y="750" font-family="{FONT}" font-size="13" fill="#6b7280">Tampermonkey 脚本列表</text>')
p.append(f'<rect x="72" y="770" width="512" height="72" rx="10" fill="#f6f7f9"/>')
p.append(mark(COLOR, 32, 92, 790))
p.append(f'<text x="136" y="802" font-family="{FONT}" font-size="16" font-weight="600" fill="#111">短视频下载器</text>')
p.append(f'<text x="136" y="824" font-family="{FONT}" font-size="12" fill="#9ca3af">0.15.3 · 页面附着下载</text>')
p.append('<rect x="524" y="794" width="40" height="22" rx="11" fill="#34d399"/>')
p.append(f'<circle cx="553" cy="805" r="8" fill="#ffffff"/>')
p.append(f'<text x="72" y="884" font-family="{FONT}" font-size="12" fill="#9ca3af">32px 下 V 与顶部开口仍可辨；16px 见上方阶梯</text>')

# 4) 实际场景：README / Release 头图
p.append(f'<rect x="632" y="716" width="560" height="220" rx="14" fill="{DARK}"/>')
p.append(mark("#ffffff", 88, 664, 782))
p.append(f'<text x="776" y="812" font-family="{FONT}" font-size="24" font-weight="700" fill="#f2f4f7">短视频下载器</text>')
p.append(f'<text x="776" y="840" font-family="{FONT}" font-size="13" fill="#9aa2ad">抖音 / B站 / 小红书 / YouTube · 无后端</text>')
p.append(f'<text x="664" y="900" font-family="{FONT}" font-size="12" fill="#6b7280">README / Release 头图横排组合</text>')

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(p) + "</svg>"
out = ROOT / "preview-final.svg"
out.write_text(svg, encoding="utf-8")
print(f"wrote {out}")
