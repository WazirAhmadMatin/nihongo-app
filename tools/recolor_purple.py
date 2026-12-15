"""Turn purple and lavender in pictures into Tokyo Night teal (the app has no purple).

Only pixels whose hue is purple change; their lightness and saturation stay, so shading
and outlines look the same. Run on the badge pictures after the redesign:

    python tools/recolor_purple.py frontend/src/badges/art/*.webp
"""
import colorsys
import sys

from PIL import Image

PURPLE = (0.66, 0.90)      # hue range (0..1) that counts as purple / lavender / indigo
TEAL = 0.475               # where it goes


def recolor(path: str) -> int:
    im = Image.open(path).convert("RGBA")
    px = im.load()
    changed = 0
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
            if PURPLE[0] <= h <= PURPLE[1] and s > 0.12:
                r2, g2, b2 = colorsys.hls_to_rgb(TEAL, l, s * 0.85)
                px[x, y] = (round(r2 * 255), round(g2 * 255), round(b2 * 255), a)
                changed += 1
    if changed:
        im.save(path, quality=90, method=6) if path.endswith(".webp") else im.save(path)
    return changed


if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(p, recolor(p))
