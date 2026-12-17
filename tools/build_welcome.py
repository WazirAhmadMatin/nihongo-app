"""Draw the bot's /start welcome card: frontend/public/welcome.mp4 (the waving cat moving, sent as a
Telegram animation) and welcome.jpg (the still card, sent if the animation fails).

Tokyo Night: a charcoal card with a teal neon edge, the waving cat, and Japanese only
(にほんご、まいにち。 "Japanese, every day"), so one picture serves English and Persian; the
caption under it carries the words in the user's language.

    python tools/build_welcome.py
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "backend" / "data" / "fonts"
OUT = ROOT / "frontend" / "public" / "welcome.jpg"
MP4 = ROOT / "frontend" / "public" / "welcome.mp4"
WAVE = ROOT / "art" / "ui" / "cat-wave.webp"          # the 8-frame waving cat sheet (as in the app)
W, H = 1280, 960
BG, CARD, TEAL, TEXT, HINT, CORAL, SUN = "#121519", "#1b1f25", "#2dd4bf", "#eef2f5", "#8d98a5", "#ff6262", "#ffd23f"


def wave_frames(px=560, frames=8):
    """The waving cat's 8 frames, one square cut at the same place from each (as tools/cut_art.py does)."""
    img = Image.open(WAVE).convert("RGBA")
    cell, h = img.width // frames, img.height
    a = np.asarray(img)[:, :, 3] > 8
    ys = np.where(a.any(axis=1))[0]
    xs = np.where(np.any([a[:, i * cell:(i + 1) * cell].any(axis=0) for i in range(frames)], axis=0))[0]
    side = int(max(ys[-1] - ys[0], xs[-1] - xs[0]) * 1.06)
    x0, y0 = (xs[0] + xs[-1]) // 2 - side // 2, (ys[0] + ys[-1]) // 2 - side // 2
    out = []
    for i in range(frames):
        f = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        f.paste(img.crop((i * cell, 0, (i + 1) * cell, h)), (-x0, -y0))
        out.append(f.resize((px, px), Image.LANCZOS))
    return out


def card():
    """The card without the cat."""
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
    return im


def main():
    base, cats = card(), wave_frames()
    with tempfile.TemporaryDirectory() as tmp:
        for i, cat in enumerate(cats):
            im = base.copy()
            im.paste(cat, ((W - 560) // 2, 110), cat)
            if i == 5:                                          # the still card: mid-wave, mouth open
                im.save(OUT, quality=88)
            im.resize((W * 3 // 4, H * 3 // 4), Image.LANCZOS).save(f"{tmp}/f{i}.png")
        # 8 frames at 7 a second, 3 waves (Telegram loops it); H.264 with no sound plays as a GIF
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-stream_loop", "2", "-framerate", "7", "-i", f"{tmp}/f%d.png",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "veryslow", "-r", "28",
                        "-movflags", "+faststart", "-an", str(MP4)], check=True)
    print(OUT, MP4, f"{MP4.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
