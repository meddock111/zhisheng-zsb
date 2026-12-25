#!/usr/bin/env python3
"""生成 Windows 应用与安装包图标（无需额外素材，完全离线可重跑）。"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
BUILD.mkdir(parents=True, exist_ok=True)
SIZE = 1024


def vertical_gradient(top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    image = Image.new("RGBA", (1, SIZE))
    puts = image.load()
    for y in range(SIZE):
        ratio = y / (SIZE - 1)
        puts[0, y] = tuple(round(top[i] + (bottom[i] - top[i]) * ratio) for i in range(3)) + (255,)
    return image.resize((SIZE, SIZE))


def main() -> None:
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle((36, 36, SIZE - 36, SIZE - 36), radius=220, fill=255)

    background = vertical_gradient((28, 84, 76), (10, 46, 43))
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    glow_draw.ellipse((-180, -260, 660, 500), fill=(233, 191, 117, 48))
    glow = glow.filter(ImageFilter.GaussianBlur(85))
    background.alpha_composite(glow)

    canvas.paste(background, (0, 0), mask)

    # A soft offset page gives the mark a paper/notebook feeling.
    shadow_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow_layer)
    shadow_draw.rounded_rectangle((242, 262, 782, 802), radius=130, fill=(0, 24, 22, 120))
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(26))
    canvas.alpha_composite(shadow_layer)

    card = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    card_draw = ImageDraw.Draw(card)
    card_draw.rounded_rectangle((276, 214, 790, 728), radius=126, fill=(248, 235, 200, 255))
    card_draw.rounded_rectangle((276, 214, 790, 728), radius=126, outline=(255, 249, 231, 200), width=8)
    # Thin amber binding line catches the eye even at small icon sizes.
    card_draw.rounded_rectangle((328, 214, 356, 728), radius=14, fill=(205, 143, 76, 255))
    canvas.alpha_composite(card)

    font_path = r"C:\Windows\Fonts\msyhbd.ttc"
    font = ImageFont.truetype(font_path, 386)
    text = "升"
    draw = ImageDraw.Draw(canvas)
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = bbox[2] - bbox[0]
    text_h = bbox[3] - bbox[1]
    tx = 548 - text_w / 2 - bbox[0]
    ty = 474 - text_h / 2 - bbox[1]
    draw.text((tx, ty), text, font=font, fill=(19, 67, 62, 255))

    # Small top-right amber seal dot.
    draw.ellipse((752, 174, 858, 280), fill=(220, 158, 88, 255), outline=(248, 235, 200, 255), width=10)
    draw.ellipse((792, 214, 818, 240), fill=(35, 82, 72, 255))

    png_path = BUILD / "icon.png"
    canvas.resize((512, 512), Image.Resampling.LANCZOS).save(png_path, "PNG")
    ico_path = BUILD / "icon.ico"
    canvas.save(ico_path, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

    # e2e / README preview asset.
    for size, name in ((512, "app-icon-512.png"),):
        target = ROOT / "artifacts" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        canvas.resize((size, size), Image.Resampling.LANCZOS).save(target, "PNG")
    print(f"generated {png_path} and {ico_path}")


if __name__ == "__main__":
    main()
