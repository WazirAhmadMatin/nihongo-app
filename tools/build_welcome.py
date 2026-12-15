"""Draw the bot's /start welcome card (frontend/public/welcome.jpg).

Tokyo Night: a charcoal card with a teal neon edge, the waving cat sticker, and Japanese only
(にほんご、まいにち。 "Japanese, every day"), so one picture serves English and Persian; the
caption under it carries the words in the user's language.

    python tools/build_welcome.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "backend" / "data" / "fonts"
OUT = ROOT / "frontend" / "public" / "welcome.jpg"
W, H = 1280, 960
BG, CARD, TEAL, TEXT, HINT, CORAL, SUN = "#121519", "#1b1f25", "#2dd4bf", "#eef2f5", "#8d98a5", "#ff6262", "#ffd23f"


def main():
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 64):                                   # faint grid, like the mockup boards
        d.line((x, 0, x, H), fill="#171b20", width=2)
    for y in range(0, H, 64):
        d.line((0, y, W, y), fill="#171b20", width=2)

    box = (190, 70, W - 190, H - 70)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))              # the neon edge: a blurred teal line under a sharp one
    ImageDraw.Draw(glow).rounded_rectangle(box, 56, outline=TEAL, width=18)
    glow = glow.filter(ImageFilter.GaussianBlur(26))
    im.paste(glow, (0, 0), glow)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(box, 56, fill=CARD, outline=TEAL, width=5)

    cat = Image.open(ROOT / "backend" / "data" / "stickers" / "hello.png").convert("RGBA").resize((560, 560), Image.LANCZOS)
    im.paste(cat, ((W - 560) // 2, 96), cat)
    for x, y, r, c in ((300, 200, 9, SUN), (980, 170, 7, TEAL), (1010, 420, 10, CORAL), (270, 470, 7, TEAL), (960, 560, 6, SUN)):
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)

    jp = ImageFont.truetype(str(FONTS / "KleeOne-SemiBold.ttf"), 92)
    line = "にほんご、まいにち。"
    tw = d.textlength(line, font=jp)
    d.text(((W - tw) / 2, 676), line, font=jp, fill=TEXT)
    pill = ImageFont.truetype(str(FONTS / "Fredoka.ttf"), 40)
    try:
        pill.set_variation_by_axes([600])                       # semibold
    except Exception:
        pass
    label = "JLPT N5 – N1"
    pw = d.textlength(label, font=pill) + 64
    d.rounded_rectangle(((W - pw) / 2, 806, (W + pw) / 2, 866), 30, fill="#163631")
    d.text(((W - pw) / 2 + 32, 811), label, font=pill, fill=TEAL)
    im.save(OUT, quality=88)
    print(OUT, im.size)


if __name__ == "__main__":
    main()
