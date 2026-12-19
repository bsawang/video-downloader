# 按新规范重出图标资产：圆形黑底斜向微渐变 + 橙 V；Apple/圆角场合用圆角矩形
import pathlib
import struct
import subprocess

ROOT = pathlib.Path(__file__).parent
ASSETS = ROOT / "assets"
INKSCAPE = r"d:\Inkscape\bin\inkscape.exe"

D = "M295.09 532 78 156H469.75V333H352.1L512 610 671.9 333H554.25V156H946.35L729.26 532 512 908Z"
ORANGE = "#FF4700"
G1, G2 = "#2E323C", "#0E1014"
FLAT = "#101216"


def icon_svg(size, shape="circle", stroke=0.08, ratio=0.60, flat=False):
    """size 同时作为画布与导出像素；flat=True 时纯色底且无描边（16/24px 用）"""
    r = size / 2
    if flat:
        fill, st = FLAT, ""
    else:
        fill = "url(#g)"
        st = (
            f' stroke="rgba(255,255,255,{stroke})" stroke-width="{size / 128:.3f}"'
            if stroke
            else ""
        )
    if shape == "circle":
        bg = f'<circle cx="{r}" cy="{r}" r="{r}" fill="{fill}"{st}/>'
    elif shape == "squircle":
        bg = f'<rect width="{size}" height="{size}" rx="{size * 0.2237:.2f}" fill="{fill}"{st}/>'
    else:  # full 满幅（maskable / apple-touch）
        bg = f'<rect width="{size}" height="{size}" fill="{fill}"{st}/>'
    k = ratio * size / 868.0
    mark = (
        f'<g transform="translate({r - 512 * k:.3f} {r - 532 * k:.3f}) scale({k:.6f})">'
        f'<path fill="{ORANGE}" fill-rule="evenodd" d="{D}"/></g>'
    )
    grad = (
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{G1}"/><stop offset="1" stop-color="{G2}"/>'
        "</linearGradient></defs>"
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="{size}" height="{size}"><title>短视频下载器</title>{grad}{bg}{mark}</svg>'
    )


def render(name, size, shape="circle", **kw):
    """name 为输出文件名（不含扩展名），例如 icon-192 / vdl-app-icon-32"""
    svg = ASSETS / "_tmp.svg"
    svg.write_text(icon_svg(size, shape, **kw), encoding="utf-8")
    png = ASSETS / f"{name}.png"
    subprocess.run(
        [INKSCAPE, str(svg), "--export-type=png", f"--export-filename={png}",
         f"--export-width={size}", f"--export-height={size}"],
        check=True,
        capture_output=True,
    )
    return png


def write_ico(path, frames):
    """frames: [(size, png_path)]，直接内嵌 PNG 数据，避免统一缩放"""
    blobs = []
    for size, png in frames:
        blobs.append((size, png.read_bytes()))
    head = struct.pack("<HHH", 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries, data = b"", b""
    for size, b in blobs:
        entries += struct.pack(
            "<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(b), offset
        )
        data += b
        offset += len(b)
    path.write_bytes(head + entries + data)


# 主图标系列：圆形 / 圆角矩形 / favicon 家族（16px 走纯色平铺）
for name, shape in (("vdl-app-icon", "circle"), ("vdl-square", "squircle"), ("vdl-favicon", "circle")):
    (ASSETS / f"{name}.svg").write_text(icon_svg(512, shape), encoding="utf-8")
    for s in (16, 32, 64, 128, 256, 512):
        render(f"{name}-{s}", s, shape, flat=s < 24)

# favicon：SVG 用 16px 纯色版，ICO 各尺寸各自的稿
(ASSETS / "favicon.svg").write_text(icon_svg(32, flat=True), encoding="utf-8")
frames = []
for s in (16, 24, 32, 48, 64):
    frames.append((s, render(f"favicon-{s}", s, "circle", flat=s < 24)))
write_ico(ASSETS / "favicon.ico", frames)

# PWA / Apple / TM
render("icon-192", 192, "circle")
render("icon-512", 512, "circle")
render("maskable-512", 512, "full", ratio=0.48, stroke=0)
(ASSETS / "icon-maskable.svg").write_text(icon_svg(512, "full", ratio=0.48, stroke=0), encoding="utf-8")

# apple-touch：iOS 自己裁圆角，导出满幅不预裁，避免透明角
(ASSETS / "apple-touch-icon.svg").write_text(icon_svg(180, "full", ratio=0.60), encoding="utf-8")
render("apple-touch-icon", 180, "full", ratio=0.60)

# TM / Release 用 icon.png（128px 圆形标准标志）
render("icon", 128, "circle")

# 清理临时文件
(ASSETS / "_tmp.svg").unlink(missing_ok=True)
print("assets rebuilt")
