# 生成 logo 概念对比页（黑/白两套 + 16/32/64 尺寸阶梯），避免依赖 concept_sheet 的内联方式
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).parent
OUT_NAME = sys.argv[1] if len(sys.argv) > 1 else "preview"
CONCEPTS = [
    ("E", "V · 箭杆插入", "V 就是箭头头，竖杆接到 V 尖", "drafts/concept-e.svg", "recolor"),
    ("F", "V · 实心", "实心 V 块 + 短箭杆，字母 V 最清楚", "drafts/concept-f.svg", "recolor"),
    ("G", "V · 图标版", "圆角块里挖出白色 V 箭头，可直接当脚本图标", "drafts/concept-g.svg", "drafts/concept-g-dark.svg"),
]
if len(sys.argv) > 2:
    CONCEPTS = [("V", "你的矢量稿", "原始图形 · 64/32/16px 与深色底", sys.argv[2], "recolor")]


def inner(svg_text, color=None, size=None):
    vb = re.search(r'viewBox="([\d.\- ]+)"', svg_text)
    vb_w = float(vb.group(1).split()[2]) if vb else 256.0
    body = re.sub(r"<svg[^>]*>|</svg>", "", svg_text.strip())
    body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
    # 自绘稿常用 <style> + class 上色，内联到同一张表里会互相覆盖，这里折成显式 fill
    body = re.sub(r"<style.*?</style>", "", body, flags=re.S)
    fill = color or "#000000"
    body = re.sub(r'class="[^"]*cls-1[^"]*"', f'fill="{fill}"', body)
    if color:
        body = body.replace("#111111", color).replace("#000000", color)
    if size is not None:
        # 用原始 viewBox 宽度换算，1024 网格的自绘稿也能套进来
        body = f'<g transform="scale({size / vb_w})">{body}</g>'
    return body.strip()


W = 1240
card_w, card_h = 560, 470
rows = (len(CONCEPTS) + 1) // 2
H = 128 + rows * (card_h + 32) + 32
parts = [
    f'<rect width="{W}" height="{H}" fill="#ffffff"/>',
    '<text x="48" y="64" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="30" font-weight="700" fill="#111">短视频下载器 · V 变体 logo</text>',
    '<text x="48" y="92" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="16" fill="#666">V 的顶点当箭头头：先读箭头，再读字母 · 16/32/64px 真实尺寸 · 深色底反白</text>',
]

card_w, card_h = 560, 470
for i, (letter, name, note, path, dark_mode) in enumerate(CONCEPTS):
    col, row = i % 2, i // 2
    x0 = 48 + col * (card_w + 32)
    y0 = 128 + row * (card_h + 32)
    src = (ROOT / path).read_text(encoding="utf-8")
    if dark_mode == "recolor":
        dark_src, dark_color = src, "#ffffff"
    else:
        dark_src, dark_color = (ROOT / dark_mode).read_text(encoding="utf-8"), None
    parts.append(
        f'<g><rect x="{x0}" y="{y0}" width="{card_w}" height="{card_h}" rx="16" fill="#fafafa" stroke="#e3e6ea"/>'
        f'<text x="{x0 + 24}" y="{y0 + 44}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="22" font-weight="700" fill="#111">{letter} · {name}</text>'
        f'<text x="{x0 + 24}" y="{y0 + 70}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="14" fill="#6b7280">{note}</text>'
        f'<g transform="translate({x0 + 24} {y0 + 96})">{inner(src, size=112)}</g>'
        f'<g transform="translate({x0 + 190} {y0 + 130})">{inner(src, size=64)}</g>'
        f'<g transform="translate({x0 + 280} {y0 + 152})">{inner(src, size=32)}</g>'
        f'<g transform="translate({x0 + 336} {y0 + 160})">{inner(src, size=16)}</g>'
        f'<text x="{x0 + 190}" y="{y0 + 224}" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">64</text>'
        f'<text x="{x0 + 280}" y="{y0 + 224}" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">32</text>'
        f'<text x="{x0 + 336}" y="{y0 + 224}" font-family="Segoe UI, sans-serif" font-size="11" fill="#9ca3af">16</text>'
        f'<rect x="{x0 + 24}" y="{y0 + 244}" width="{card_w - 48}" height="150" rx="12" fill="#15171c"/>'
        f'<g transform="translate({x0 + 56} {y0 + 268})">{inner(dark_src, color=dark_color, size=96)}</g>'
        f'<g transform="translate({x0 + 200} {y0 + 300})">{inner(dark_src, color=dark_color, size=64)}</g>'
        f'<g transform="translate({x0 + 300} {y0 + 320})">{inner(dark_src, color=dark_color, size=32)}</g>'
        f'<g transform="translate({x0 + 356} {y0 + 328})">{inner(dark_src, color=dark_color, size=16)}</g>'
        f'<text x="{x0 + 200}" y="{y0 + 382}" font-family="Segoe UI, sans-serif" font-size="11" fill="#6b7280">深色底 64 / 32 / 16</text>'
        "</g>"
    )

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">' + "".join(parts) + "</svg>"
out = ROOT / (OUT_NAME + ".svg")
out.write_text(svg, encoding="utf-8")
print(f"wrote {out}")
