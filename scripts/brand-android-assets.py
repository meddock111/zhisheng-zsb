"""给 Capacitor Android 工程生成知升品牌图标与启动图（可重复运行）。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android-app" / "android" / "app" / "src" / "main" / "res"
ICON = Image.open(ROOT / "build" / "icon.png").convert("RGBA")


def font(size: int):
    for name in ("msyhbd.ttc", "msyh.ttc", "simhei.ttf", "simsun.ttc"):
        path = Path("C:/Windows/Fonts") / name
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size)
            except Exception:
                pass
    return ImageFont.load_default()


for path in RES.glob("mipmap-*/ic_launcher.png"):
    size = Image.open(path).size[0]
    ICON.resize((size, size), Image.LANCZOS).convert("RGB").save(path)

for path in RES.glob("mipmap-*/ic_launcher_round.png"):
    size = Image.open(path).size[0]
    ICON.resize((size, size), Image.LANCZOS).convert("RGB").save(path)

for path in RES.glob("mipmap-*/ic_launcher_foreground.png"):
    size = Image.open(path).size[0]
    size_inner = round(size * 0.74)
    icon = ICON.resize((size_inner, size_inner), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    offset = (size - size_inner) // 2
    canvas.alpha_composite(icon, (offset, offset))
    canvas.save(path)

for path in RES.glob("drawable*/splash.png"):
    width, height = Image.open(path).size
    canvas = Image.new("RGB", (width, height), "#f6f1e7")
    draw = ImageDraw.Draw(canvas)
    side = round(min(width, height) * 0.31)
    icon = ICON.resize((side, side), Image.LANCZOS).convert("RGB")
    top = round(height * 0.37)
    canvas.paste(icon, ((width - side) // 2, top))
    title_font = font(max(20, round(min(width, height) * 0.07)))
    sub_font = font(max(11, round(min(width, height) * 0.031)))
    title = "知升专升本"
    subtitle = "山东专升本 2027 · 手机版"
    title_box = draw.textbbox((0, 0), title, font=title_font)
    subtitle_box = draw.textbbox((0, 0), subtitle, font=sub_font)
    ty = top + side + round(height * 0.035)
    draw.text(((width - (title_box[2] - title_box[0])) / 2, ty), title, font=title_font, fill="#164740")
    draw.text(
        ((width - (subtitle_box[2] - subtitle_box[0])) / 2, ty + (title_box[3] - title_box[1]) + round(height * 0.018)),
        subtitle,
        font=sub_font,
        fill="#8d7d63",
    )
    canvas.save(path)

print("Android icons and splash screens rebranded.")
