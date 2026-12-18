import os
import sys
from PIL import Image, ImageDraw, ImageFont
from mark import draw_mark, render, DARK, INK

out, res, web = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
os.makedirs(web, exist_ok=True)
BG = DARK + (255,)
SOFT = (143, 141, 138)

render(512, BG, 0.66).convert("RGBA").save(f"{out}/play-icon-512.png")


def feature_graphic():
    scale = 2
    w, h = 1024 * scale, 500 * scale
    image = Image.new("RGB", (w, h), DARK)
    draw = ImageDraw.Draw(image)
    mark_w = 320 * scale
    draw_mark(draw, w - mark_w - 80 * scale, (h - mark_w * 0.92) / 2, mark_w, mark_w * 0.92)
    title = ImageFont.truetype("/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf", 76 * scale)
    tagline = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-Medium.otf", 30 * scale)
    draw.text((80 * scale, 175 * scale), "Poster Walls", font=title, fill=INK)
    draw.text((82 * scale, 275 * scale), "Plan your gallery wall to scale.", font=tagline, fill=SOFT)
    image.resize((1024, 500), Image.LANCZOS).save(f"{out}/play-feature-graphic-1024x500.png")


feature_graphic()


def rounded(size):
    big = size * 4
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=big * 0.18, fill=255)
    return mask.resize((size, size), Image.LANCZOS)


def circle(size):
    big = size * 4
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, big - 1, big - 1], fill=255)
    return mask.resize((size, size), Image.LANCZOS)


for density, legacy in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    folder = f"{res}/mipmap-{density}"
    render(round(legacy * 108 / 48), (0, 0, 0, 0), 0.44).save(f"{folder}/ic_launcher_foreground.png")
    square = render(legacy, BG, 0.62)
    square.putalpha(rounded(legacy))
    square.save(f"{folder}/ic_launcher.png")
    disc = render(legacy, BG, 0.56)
    disc.putalpha(circle(legacy))
    disc.save(f"{folder}/ic_launcher_round.png")

for folder in sorted(os.listdir(res)):
    path = f"{res}/{folder}/splash.png"
    if not os.path.exists(path):
        continue
    sw, sh = Image.open(path).size
    splash = Image.new("RGB", (sw, sh), DARK)
    side = round(min(sw, sh) * 0.32)
    mark = render(side, (0, 0, 0, 0), 0.9)
    splash.paste(mark, ((sw - side) // 2, (sh - side) // 2), mark)
    splash.save(path)

tab = render(256, BG, 0.78)
tab.putalpha(rounded(256))
tab.save(f"{web}/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
render(180, BG, 0.66).convert("RGB").save(f"{web}/apple-touch-icon.png")
