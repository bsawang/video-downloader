# 生成图标规范预览：圆形黑底斜向微渐变 + 橙 V；Apple 场合备选圆角矩形
import pathlib

ROOT = pathlib.Path(__file__).parent
D = "M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z"
FONT = "Segoe UI, Microsoft YaHei, sans-serif"
ORANGE = "#FF4700"
INK = "#15171C"

# 三档斜向微渐变（135°，左上 → 右下），越往下越收敛
GRADS = [
    ("A · 标准", "#2E323C", "#0E1014"),
    ("B · 轻", "#23262E", "#111318"),
    ("C · 极轻", "#171920", "#0B0D10"),
]

parts = []
grad_id = {}


def defs():
    out = ["<defs>"]
    for i, (_, c1, c2) in enumerate(GRADS):
        gid = f"g{i}"
        grad_id[i] = gid
        out.append(
            f'<linearGradient id="{gid}" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient>'
        )
    out.append("</defs>")
    return "".join(out)


def mark(cx, cy, size, fill=ORANGE, ratio=0.60):
    """把 V 等比放在 (cx, cy) 中心；size=画布边长，ratio=占画布宽比例"""
    k = ratio * size / 868.0
    return (
        f'<g transform="translate({cx - 512 * k:.2f} {cy - 532 * k:.2f}) scale({k:.5f})">'
        f'<path fill="{fill}" fill-rule="evenodd" d="{D}"/></g>'
    )


def badge(x, y, size, grad=0, stroke=0.08, shape="circle", ratio=0.60, flat=None):
    """黑底橙标徽标：(x, y) 为左上角；flat 指定时用纯色底（16/24px 不铺渐变）"""
    cx, cy = x + size / 2, y + size / 2
    fill = flat or f"url(#{grad_id[grad]})"
    st = f'stroke="rgba(255,255,255,{stroke})" stroke-width="{max(0.6, size / 128):.2f}"' if stroke else ""
    if shape == "circle":
        bg = f'<circle cx="{cx}" cy="{cy}" r="{size / 2:.2f}" fill="{fill}" {st}/>'
    else:
        r = size * 0.2237
        bg = (
            f'<rect x="{x}" y="{y}" width="{size}" height="{size}" rx="{r:.2f}" '
            f'fill="{fill}" {st}/>'
        )
    return bg + mark(cx, cy, size)


W, H = 1240, 1120
g = [f'<rect width="{W}" height="{H}" fill="#ffffff"/>', defs()]
g.append(f'<text x="48" y="58" font-family="{FONT}" font-size="30" font-weight="700" fill="{INK}">短视频下载器 · 图标规范预览</text>')
g.append(f'<text x="48" y="86" font-family="{FONT}" font-size="15" fill="#6b7280">标准标志：圆形 · 斜向微渐变黑底 · 橙色 V · 描边尽量浅；Apple 场合用圆角矩形备选</text>')

# ---- A 标准标志 ----
g.append(f'<text x="48" y="132" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">A · 标准标志（圆形）</text>')
g.append(f'<rect x="48" y="146" width="1144" height="248" rx="16" fill="#fafbfc" stroke="#e6e8ec"/>')
g.append(badge(80, 178, 184, grad=0, stroke=0.08))
for i, s in enumerate((64, 48, 32, 24, 16)):
    bx = 300 + i * 62
    small = s < 32
    g.append(
        badge(bx, 238 - s / 2 - 8, s, grad=0, stroke=0 if small else 0.08, flat="#101216" if small else None)
    )
    g.append(f'<text x="{bx}" y="316" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{s}</text>')
notes = [
    (600, 190, "底色：135° 斜向微渐变 #2E323C → #0E1014（明度差 ≤ 15%）"),
    (600, 216, "标志：#FF4700，占画布宽 60%，几何中心对齐"),
    (600, 242, "描边：rgba(255,255,255,.08)，宽 1/128 画布，仅深底分离用"),
    (600, 268, "16 / 24px 关闭描边与渐变（纯 #101216），避免糊边"),
]
for x, y, t in notes:
    g.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="13" fill="#4b5563">· {t}</text>')
g.append(f'<text x="600" y="304" font-family="{FONT}" font-size="12" fill="#9ca3af">尺寸阶梯 64 / 48 / 32 / 24 / 16（左侧一列）</text>')

# ---- B 渐变三档 + 描边对比 ----
g.append(f'<text x="48" y="436" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">B · 斜向微渐变三档</text>')
for i, (name, c1, c2) in enumerate(GRADS):
    bx = 48 + i * 280
    g.append(f'<rect x="{bx}" y="450" width="264" height="176" rx="14" fill="#fafbfc" stroke="#e6e8ec"/>')
    g.append(badge(bx + 24, 474, 104, grad=i, stroke=0.08))
    g.append(badge(bx + 148, 502, 48, grad=i, stroke=0.08))
    g.append(badge(bx + 212, 514, 32, grad=i, stroke=0.08))
    g.append(f'<text x="{bx + 20}" y="606" font-family="{FONT}" font-size="13" font-weight="600" fill="#111">{name}</text>')
    g.append(f'<text x="{bx + 20}" y="626" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{c1} → {c2}</text>')

# ---- C 描边强度 ----
g.append(f'<text x="920" y="436" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">描边强度</text>')
g.append(f'<rect x="920" y="450" width="272" height="176" rx="14" fill="#111318"/>')
for i, s in enumerate((0, 0.06, 0.14)):
    g.append(badge(944 + i * 84, 490, 72, grad=0, stroke=s))
    g.append(f'<text x="{944 + i * 84}" y="582" font-family="Segoe UI, sans-serif" font-size="11" fill="#8b93a1">{(str(s) if s else "0")}</text>')
g.append(f'<text x="944" y="606" font-family="{FONT}" font-size="12" fill="#8b93a1">默认 .08：有分离、不描黑边</text>')

# ---- D Apple 圆角矩形备选 ----
g.append(f'<text x="48" y="672" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">C · Apple 场合备选（圆角矩形，圆角 22.37%）</text>')
g.append(f'<rect x="48" y="686" width="1144" height="196" rx="16" fill="#fafbfc" stroke="#e6e8ec"/>')
sizes = (148, 104, 72, 48, 32)
bx = 84
for i, s in enumerate(sizes):
    g.append(badge(bx, 782 - s / 2, s, grad=0, stroke=0.08, shape="squircle"))
    g.append(f'<text x="{bx}" y="866" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">{s}</text>')
    bx += s + 40
g.append(f'<text x="724" y="752" font-family="{FONT}" font-size="13" fill="#4b5563">· iOS / iPadOS 主屏、macOS、App Store：圆角矩形，圆角 = 边长 × 22.37%</text>')
g.append(f'<text x="724" y="778" font-family="{FONT}" font-size="13" fill="#4b5563">· 其余场合（TM 列表、网页 favicon、页内按钮）用圆形标准标志</text>')
g.append(f'<text x="724" y="804" font-family="{FONT}" font-size="13" fill="#4b5563">· 两种形状同底同标，仅外形不同，不混用描边厚度</text>')

# ---- E 实际场景 ----
g.append(f'<text x="48" y="930" font-family="{FONT}" font-size="16" font-weight="600" fill="{INK}">D · 实际场景</text>')
# TM 列表
g.append(f'<rect x="48" y="944" width="360" height="130" rx="14" fill="#ffffff" stroke="#e6e8ec"/>')
g.append(f'<rect x="72" y="972" width="312" height="64" rx="10" fill="#f6f7f9"/>')
g.append(badge(88, 988, 32, grad=0, stroke=0.08))
g.append(f'<text x="134" y="1000" font-family="{FONT}" font-size="14" font-weight="600" fill="#111">短视频下载器</text>')
g.append(f'<text x="134" y="1020" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">0.16.1 · 页面附着下载</text>')
g.append(f'<text x="72" y="1058" font-family="{FONT}" font-size="11" fill="#9ca3af">TM 脚本列表 32px（favicon 取 16px 简化版）</text>')

# 页面右下角按钮
g.append(f'<rect x="440" y="944" width="360" height="130" rx="14" fill="#0e1116"/>')
g.append(f'<rect x="464" y="972" width="240" height="64" rx="8" fill="#1b1f26"/>')
g.append(badge(720, 998, 32, grad=0, stroke=0.08))
g.append(f'<text x="464" y="1058" font-family="{FONT}" font-size="11" fill="#6b7280">页面右下角设置入口 32px（浮于视频上）</text>')

# Apple touch
g.append(f'<rect x="832" y="944" width="360" height="130" rx="14" fill="#fafbfc" stroke="#e6e8ec"/>')
g.append(badge(864, 964, 76, grad=0, stroke=0.08, shape="squircle"))
g.append(f'<text x="972" y="1000" font-family="{FONT}" font-size="13" fill="#4b5563">apple-touch-icon 180×180</text>')
g.append(f'<text x="972" y="1024" font-family="{FONT}" font-size="13" fill="#4b5563">圆角矩形备选，不透明底</text>')
g.append(f'<text x="864" y="1058" font-family="{FONT}" font-size="11" fill="#9ca3af">iOS 自动再裁圆角，导出留纯色边</text>')

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(g) + "</svg>"
out = ROOT / "preview-icon.svg"
out.write_text(svg, encoding="utf-8")
print(f"wrote {out}")
