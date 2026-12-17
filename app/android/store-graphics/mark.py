from PIL import Image, ImageDraw

INK = (236, 235, 233)
RED = (212, 0, 0)
DARK = (17, 17, 19)
GREY = (90, 90, 90)

FRAMES = [
    ((0.00, 0.00, 0.46, 0.66), RED),
    ((0.54, 0.00, 1.00, 0.30), INK),
    ((0.54, 0.38, 0.75, 0.66), GREY),
    ((0.79, 0.38, 1.00, 0.66), INK),
]


def draw_mark(draw, left, top, width, height, frame_color=INK):
    stroke = max(2, round(width * 0.035))
    mat = max(2, round(width * 0.022))
    for (x0, y0, x1, y1), art in FRAMES:
        box = [left + x0 * width, top + y0 * height, left + x1 * width, top + y1 * height]
        draw.rectangle(box, outline=frame_color, width=stroke)
        inset = stroke + mat
        draw.rectangle([box[0] + inset, box[1] + inset, box[2] - inset, box[3] - inset], fill=art)
    line_y = top + 0.86 * height
    tick = 0.06 * height
    line = max(2, round(width * 0.022))
    draw.line([left, line_y, left + width, line_y], fill=RED, width=line)
    for x in (left, left + width):
        draw.line([x, line_y - tick, x, line_y + tick], fill=RED, width=line)


def render(size, background, content_fraction, frame_color=INK):
    scale = 4
    big = size * scale
    image = Image.new("RGBA", (big, big), background)
    draw = ImageDraw.Draw(image)
    width = big * content_fraction
    height = width * 0.92
    draw_mark(draw, (big - width) / 2, (big - height) / 2, width, height, frame_color)
    return image.resize((size, size), Image.LANCZOS)
