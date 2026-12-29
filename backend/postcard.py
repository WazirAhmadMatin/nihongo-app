"""The channel's pictures (1080×1350, the app's sticker look).

render()       one word: reading, the word big, romaji, meaning, example
render_blank() fill in the blank: a sentence with a gap and four choices (A–D)
render_trio()  three words from one topic
render_week()  the week's words on one page (Sundays)
render_kanji() the kanji in a word: meaning, on and kun readings, strokes
render_kanji_day() one kanji: how to write it stroke by stroke, its readings and words
Each has a day and a night look. Fonts in data/fonts (tools/build_card_fonts.py),
cats from data/stickers. From 1 to 26 December (Japan time) the cards wear a Christmas look:
snow, fairy lights, holly, presents and the Santa kitten (stickers/santa.png). From 27 December to 7 January they wear a
New Year look: first sunrise over Fuji, rice-straw rope, pine and plum, and the kitten in a haori (data/newyear, cut from the
owner's picture; the sheep it holds is for 2027). season() picks the look; CHANNEL_SEASON=off|xmas|newyear forces it.
"""
import datetime as dt
import io
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(__file__)
FONTS = os.path.join(HERE, "data", "fonts")
STICKERS = os.path.join(HERE, "data", "stickers")
W, H = 1080, 1350
INK, HINT, ACCENT, ACCENT_DEEP = "#16202a", "#64717d", "#0fa595", "#0b8679"
SUNKEN, SUN_SOFT = "#e8eeef", "#ffe9a8"
THEMES = {
    "day":   dict(bg="#f3f6f6", blobs=("#dbf3ef", "#fff3cc", "#dbf3ef", "#fde3e3"), dots="#dde5e7",
                  head=HINT, foot=ACCENT_DEEP, cats=("study", "yatta", "streak")),
    "night": dict(bg="#121519", blobs=("#163631", "#3b3215", "#163631", "#3d1f22"), dots="#232931",
                  head="#8d98a5", foot="#4fe3cf", cats=("oyasumi",)),
}
LETTERS = "ABCD"


# ── drawing helpers ────────────────────────────────────────────────────────────
def _jp(size, bold=True):
    return ImageFont.truetype(os.path.join(FONTS, "KleeOne-SemiBold.ttf" if bold else "KleeOne-Regular.ttf"), size)


def _en(size, weight="Medium"):
    f = ImageFont.truetype(os.path.join(FONTS, "Fredoka.ttf"), size)
    f.set_variation_by_name(weight)
    return f


def _w(d, text, font):
    return d.textlength(text, font=font)


NO_START = set("。、」』）)！？!?ー・ぁぃぅぇぉっゃゅょァィゥェォッャュョ")     # never at the start of a line


def _wrap(d, text, font, width, by_char=False):
    """Lines that fit width: by word for English, by character for Japanese."""
    parts = list(text) if by_char else text.split(" ")
    lines, cur = [], ""
    for p in parts:
        test = cur + p if by_char else (cur + " " + p).strip()
        if cur and _w(d, test, font) > width and not (by_char and p in NO_START):
            lines.append(cur)
            cur = p
        else:
            cur = test
    if cur:
        lines.append(cur)
    return lines


def _fit(d, text, make, start, width, least):
    size = start
    while size > least and _w(d, text, make(size)) > width:
        size -= 4
    return make(size)


def _sticker_box(d, box, r, fill, outline=INK, shadow=10, line=5):
    x0, y0, x1, y1 = box
    if shadow:
        d.rounded_rectangle((x0, y0 + shadow, x1, y1 + shadow), r, fill=outline)
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=line)


def _chip(d, x, y, text, fill, color, font):
    tw = _w(d, text, font)
    d.rounded_rectangle((x, y, x + tw + 44, y + 62), 31, fill=fill, outline=INK, width=4)
    d.text((x + 22, y + 31), text, font=font, fill=color, anchor="lm")
    return x + tw + 44


def _first(s, sep="／"):
    return (s or "").split(sep)[0].strip()


def _word(w):
    return _first(w["kanji"])


def _reading(w):
    r = _first(w.get("reading"))
    return r if r and r != _word(w) else ""


def _canvas(theme, chips, right):
    """Background, blobs, dots, chips on the left, a label on the right."""
    t = THEMES[theme]
    look = season()
    xmas = look == "xmas"
    if look == "newyear":
        return _newyear_canvas(chips, right)
    if xmas:
        img = _xmas_backdrop(theme)
        d = ImageDraw.Draw(img)
    else:
        img = Image.new("RGB", (W, H), t["bg"])
        d = ImageDraw.Draw(img)
        for (cx, cy, r), c in zip(((120, 140, 210), (980, 260, 170), (960, 1240, 240), (90, 1200, 150)), t["blobs"]):
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=c)
        for yy in range(40, H, 54):
            for xx in range(30 + (yy // 54 % 2) * 27, W, 54):
                d.ellipse((xx - 2, yy - 2, xx + 2, yy + 2), fill=t["dots"])
    f = _en(32, "SemiBold")
    x = 70
    for i, text in enumerate(c for c in chips if c):
        lead = RED if xmas else ACCENT
        x = _chip(d, x, 52, text, lead if i == 0 else "white", "white" if i == 0 else INK, f) + 14
    if right:
        d.text((W - 70, 83), right, font=_en(34, "SemiBold"), fill=XMAS[theme]["head"] if xmas else t["head"], anchor="rm")
    return img, d


def _finish(img, theme, bot, rng, card_bottom, note="Learn with the cat", cat_size=320, overlap=60):
    """The cat on the card's corner, the way to the bot, JPEG bytes."""
    if season() == "newyear":
        return _newyear_finish(img, bot, card_bottom, note, cat_size, overlap)
    t = THEMES[theme]
    xmas = season() == "xmas"
    name = "santa" if xmas else rng.choice(t["cats"])         # at Christmas: the Santa kitten
    if xmas:
        cat_size = int(cat_size * 1.15)                          # no text on this sticker: the kitten itself is small
    cat = Image.open(os.path.join(STICKERS, name + ".png")).convert("RGBA").resize((cat_size, cat_size), Image.LANCZOS)
    cat = cat.rotate(rng.choice((-7, -4, 4, 7)), resample=Image.BICUBIC, expand=True)
    cy = min(card_bottom - overlap, H - cat.height)
    fy, f = H - 78, _en(40, "SemiBold")
    chip_f = _en(32, "SemiBold")
    if xmas:                                                   # the Santa kitten in the left corner, words on the right
        _presents(ImageDraw.Draw(img), cat.width + 190, 1232)
        img.paste(cat, (10, cy), cat)
        d = ImageDraw.Draw(img)
        chip_w = (_w(d, f"@{bot}", chip_f) + 44) if bot else 0
        d.text((W - 76, fy - 64), note, font=f, fill=XMAS[theme]["foot"], anchor="rm",   # on its own line, over the snow
               stroke_width=6, stroke_fill="white")
        if bot:
            _chip(d, W - 70 - chip_w, fy - 31, f"@{bot}", "white", RED_DEEP, chip_f)
    else:
        img.paste(cat, (W - cat.width - 10, cy), cat)
        d = ImageDraw.Draw(img)
        d.text((80, fy), note, font=f, fill=t["foot"], anchor="lm")
        if bot:
            _chip(d, 80 + _w(d, note, f) + 18, fy - 31, f"@{bot}", "white", ACCENT_DEEP, chip_f)
    return _jpeg(img)


def _jpeg(img):
    out = io.BytesIO()
    img.convert("RGB").save(out, "JPEG", quality=90, optimize=True)
    return out.getvalue()


def _card(img, d, top, bottom, stripe=True):
    """The big white card; at Christmas with snow on top, holly on the corner and a candy-cane stripe,
    at New Year in a red and gold frame with plum blossom and a paper-cord bow."""
    if season() == "newyear":
        return _newyear_card(img, top, bottom, stripe)
    _sticker_box(d, (60, top, W - 60, bottom), 54, "white")
    if season() == "xmas":
        if stripe:
            _candy_border(d, top, bottom)
        _snow_cap(d, top)
        _holly(d, 118, top - 2)
        _bow(d, W - 128, top + 2)


def _top(card_h):
    """Cards sit in the middle, with room below for the cat and the footer."""
    return int(max(150, 150 + (H - 150 - 140 - card_h - 90) / 2))


def _dash(d, y):
    for i in range(130, W - 130, 28):
        d.line((i, y, i + 14, y), fill="#d9e2e5", width=4)


def _marked(d, line, x, y, font, target):
    """Japanese text with `target` on a yellow marker."""
    at = line.find(target) if target else -1
    if at >= 0:
        mx = x + _w(d, line[:at], font)
        fs = font.size
        d.rounded_rectangle((mx - 4, y + fs * .56, mx + _w(d, target, font) + 4, y + fs * 1.26), 10, fill=SUN_SOFT)
    d.text((x, y), line, font=font, fill=INK)


# ── Christmas ──────────────────────────────────────────────────────────────────
RED, RED_DEEP, GREEN, GREEN_DEEP, GOLD = "#e5484d", "#b8323a", "#2f9e5b", "#217a45", "#f5c542"
XMAS = {
    "day":   dict(bg="#f7f2ea", glow="#fff6d8", snow="#cdd9e0", hill="#ffffff", hill_line="#c9d6dd",
                  head="#8a6f5a", foot=GREEN_DEEP, trees=("#cfe3d4", "#bcd8c4")),
    "night": dict(bg="#101a24", glow="#1f3347", snow="#5d6f80", hill="#e9f1f6", hill_line="#9fb2c0",
                  head="#9fb0c0", foot=GREEN_DEEP, trees=("#173326", "#1d3f2f")),
}
BULBS = (RED, GOLD, GREEN, "#3db5e6", "#ff8fb1")


def season(now: dt.datetime | None = None) -> str:
    """'xmas' from 1 to 26 December in Japan, 'newyear' from 27 December to 7 January, else ''.
    CHANNEL_SEASON=off|xmas|newyear overrides."""
    forced = os.environ.get("CHANNEL_SEASON", "").strip().lower()
    if forced in ("off", "none", "0"):
        return ""
    if forced in ("xmas", "newyear"):
        return forced
    jst = (now or dt.datetime.now(dt.timezone.utc)).astimezone(dt.timezone(dt.timedelta(hours=9)))
    if jst.month == 12:
        return "xmas" if jst.day <= 26 else "newyear"
    return "newyear" if jst.month == 1 and jst.day <= 7 else ""


def _flake(d, x, y, r, color, width=3):
    """A six-armed snowflake with little branches."""
    for a in range(0, 360, 60):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.line((x, y, x + r * ca, y + r * sa), fill=color, width=width)
        bx, by = x + r * .55 * ca, y + r * .55 * sa
        for side in (-35, 35):
            cb, sb = math.cos(math.radians(a + side)), math.sin(math.radians(a + side))
            d.line((bx, by, bx + r * .32 * cb, by + r * .32 * sb), fill=color, width=max(2, width - 1))


def _sparkle(d, x, y, r, color):
    """A four-pointed twinkle."""
    q = r * .28
    d.polygon([(x, y - r), (x + q, y - q), (x + r, y), (x + q, y + q), (x, y + r), (x - q, y + q), (x - r, y), (x - q, y - q)],
              fill=color)


def _tree(d, x, base, h, color):
    """A soft pine tree silhouette in the background."""
    for i in range(3):
        w = h * (.62 - i * .15)
        y0 = base - h * (.3 + i * .25)
        d.polygon([(x - w / 2, y0 + h * .34), (x + w / 2, y0 + h * .34), (x, y0 - h * .12)], fill=color)
    d.rectangle((x - h * .04, base - h * .02, x + h * .04, base + h * .06), fill=color)


def _decorate(d, x, base, h, seed, star=False):
    """Little baubles on a background tree, and a gold star on the tallest."""
    r = random.Random(seed)
    for i in range(3):
        w = h * (.62 - i * .15)
        yb = base - h * (.3 + i * .25) + h * .34
        for k in (-.34, 0, .34):
            if r.random() < .8:
                bx, by, br = x + w * k, yb - h * .03 - (h * .04 if k == 0 else 0), max(4, h * .022)
                d.ellipse((bx - br, by - br, bx + br, by + br), fill=r.choice(BULBS))
    if star:
        _star(d, x, base - h * .92, h * .07, GOLD)


def _star(d, x, y, r, color, outline=None):
    pts = [(x + (r if i % 2 == 0 else r * .45) * math.sin(math.pi * i / 5),
            y - (r if i % 2 == 0 else r * .45) * math.cos(math.pi * i / 5)) for i in range(10)]
    d.polygon(pts, fill=color, outline=outline, width=3 if outline else 0)


def _box(d, x0, y0, x1, y1, fill, ribbon):
    """One wrapped present with a ribbon and a bow."""
    d.rounded_rectangle((x0, y0 + 8, x1, y1 + 8), 8, fill=INK)
    d.rounded_rectangle((x0, y0, x1, y1), 8, fill=fill, outline=INK, width=4)
    d.rounded_rectangle((x0 - 6, y0 - 4, x1 + 6, y0 + (y1 - y0) * .22), 6, fill=fill, outline=INK, width=4)   # lid
    cx = (x0 + x1) / 2
    d.rectangle((cx - 8, y0 - 2, cx + 8, y1 - 2), fill=ribbon)
    d.line((cx - 8, y0 - 2, cx - 8, y1 - 2), fill=INK, width=3)
    d.line((cx + 8, y0 - 2, cx + 8, y1 - 2), fill=INK, width=3)
    lw = (x1 - x0) * .26
    for sx in (-1, 1):
        d.ellipse((cx + (0 if sx > 0 else -lw * 1.6), y0 - lw * .9, cx + (lw * 1.6 if sx > 0 else 0), y0 + 2),
                  fill=ribbon, outline=INK, width=4)
    d.ellipse((cx - 9, y0 - 13, cx + 9, y0 + 5), fill=ribbon, outline=INK, width=4)


def _presents(d, right, ground):
    """A tall green present and a small red one, waiting on the snow by the cat."""
    _box(d, right - 150, ground - 112, right - 52, ground, GREEN, GOLD)
    _box(d, right - 232, ground - 70, right - 132, ground + 4, RED, "#ffffff")


def _bow(d, x, y):
    """A red ribbon bow on the card's corner."""
    for sx in (-1, 1):
        loop = [(x + sx * 6, y)] + [(x + sx * (6 + 62 * math.sin(math.pi * t / 16) ** .8),
                                     y - 34 * math.sin(2 * math.pi * t / 16) - 4) for t in range(1, 16)] + [(x + sx * 6, y)]
        d.polygon(loop, fill=RED, outline=INK, width=4)
        tail = [(x + sx * 4, y + 6), (x + sx * 40, y + 58), (x + sx * 26, y + 54), (x + sx * 18, y + 66), (x - sx * 2, y + 12)]
        d.polygon(tail, fill=RED_DEEP, outline=INK, width=4)
    d.rounded_rectangle((x - 14, y - 16, x + 14, y + 14), 9, fill=RED, outline=INK, width=4)
    d.ellipse((x - 46, y - 22, x - 36, y - 12), fill="#ff9aa0")


def _xmas_backdrop(theme):
    """Warm paper, pine trees on a snowy hill, falling snow, glowing fairy lights."""
    c = XMAS[theme]
    img = Image.new("RGB", (W, H), c["bg"])
    d = ImageDraw.Draw(img)
    r = random.Random(25)
    for x, base, h, col in ((70, 1215, 260, 0), (190, 1225, 190, 1), (930, 1195, 300, 1), (1040, 1220, 210, 0),
                            (850, 1230, 160, 0)):
        _tree(d, x, base, h, c["trees"][col])
        _decorate(d, x, base, h, x, star=h >= 300)
    hill = [(0, H)] + [(x, 1222 + 22 * math.sin(x / 150) + 10 * math.sin(x / 47)) for x in range(0, W + 10, 10)] + [(W, H)]
    d.polygon(hill, fill=c["hill"])
    d.line(hill[1:-1], fill=c["hill_line"], width=4, joint="curve")
    for _ in range(140):
        x, y, s = r.randrange(10, W - 10), r.randrange(140, 1210), r.choice((2, 3, 3, 4, 5))
        d.ellipse((x - s, y - s, x + s, y + s), fill=c["snow"])
    for _ in range(14):
        _flake(d, r.randrange(30, W - 30), r.randrange(170, 1180), r.choice((12, 15, 19)), c["snow"])
    for _ in range(12):
        _sparkle(d, r.randrange(30, W - 30), r.randrange(170, 1180), r.choice((8, 11, 14)), GOLD)
    glow = Image.new("RGBA", (W // 4, 60), (0, 0, 0, 0))     # soft light behind the bulbs, blurred small
    g = ImageDraw.Draw(glow)
    for x, y, col in _bulbs():
        g.ellipse((x / 4 - 7, y / 4 - 3, x / 4 + 7, y / 4 + 11), fill=col + "88")
    glow = glow.filter(ImageFilter.GaussianBlur(4)).resize((W, 240), Image.BILINEAR)
    img = img.convert("RGBA")
    img.alpha_composite(glow)
    img = img.convert("RGB")
    _lights(ImageDraw.Draw(img), theme)
    return img


def _wire(a, b):
    return [(a + (b - a) * i / 20, 2 + 12 * math.sin(math.pi * i / 20)) for i in range(21)]


HOOKS = (0, 216, 432, 648, 864, W)


def _bulbs():
    out = []
    for k, (a, b) in enumerate(zip(HOOKS, HOOKS[1:])):
        pts = _wire(a, b)
        for j, i in enumerate((5, 10, 15)):
            out.append((pts[i][0], pts[i][1], BULBS[(k * 3 + j) % len(BULBS)]))
    return out


def _lights(d, theme="day"):
    """A string of fairy lights along the top edge."""
    for a, b in zip(HOOKS, HOOKS[1:]):
        d.line(_wire(a, b), fill="#3c4a3f" if theme == "day" else "#8d98a5", width=5, joint="curve")
    for x, y, col in _bulbs():
        d.rounded_rectangle((x - 6, y - 2, x + 6, y + 8), 3, fill="#6b7480", outline=INK, width=2)
        d.ellipse((x - 10, y + 6, x + 10, y + 32), fill=col, outline=INK, width=3)
        d.ellipse((x - 5, y + 11, x - 1, y + 18), fill="white")


def _candy_border(d, top, bottom):
    """A thin red-and-white candy-cane stripe just inside the card."""
    box = (76, top + 16, W - 76, bottom - 16)
    d.rounded_rectangle(box, 40, outline="#f3c9cb", width=6)
    x0, y0, x1, y1 = box
    step, dash = 30, 15
    for x in range(int(x0) + 50, int(x1) - 50, step):          # red dashes along top and bottom
        d.line((x, y0 + 3, x + dash, y0 + 3), fill=RED, width=6)
        d.line((x, y1 - 3, x + dash, y1 - 3), fill=RED, width=6)
    for y in range(int(y0) + 50, int(y1) - 50, step):          # and down the sides
        d.line((x0 + 3, y, x0 + 3, y + dash), fill=RED, width=6)
        d.line((x1 - 3, y, x1 - 3, y + dash), fill=RED, width=6)


def _snow_cap(d, top):
    """Soft snow resting on the card's top edge."""
    xs = list(range(120, W - 110, 32))
    rr = random.Random(top)
    bumps = [(x, top - 6 + rr.choice((-5, 0, 3)), rr.choice((20, 24, 28, 30))) for x in xs]
    for x, y, r in bumps:
        d.ellipse((x - r - 5, y - r - 5, x + r + 5, y + r + 5), fill=INK)
    for x, y, r in bumps:
        d.ellipse((x - r, y - r, x + r, y + r), fill="white")
    d.rectangle((xs[0], top - 4, xs[-1], top + 12), fill="white")
    for x, y, r in bumps[2::5]:                                 # a touch of blue shade under the snow
        d.arc((x - r + 6, y - r + 6, x + r - 6, y + r - 6), 20, 160, fill="#d7e6ee", width=4)


def _leaf(d, x, y, angle, length):
    """One spiky holly leaf from (x, y) pointing at `angle`."""
    ca, sa = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    pts_l, pts_r = [], []
    for i in range(13):
        t = i / 12
        wob = length * (.26 * math.sin(math.pi * t) + (.07 if i % 3 == 0 and 0 < i < 12 else 0))
        px, py = x + ca * length * t, y + sa * length * t
        pts_l.append((px - sa * wob, py + ca * wob))
        pts_r.append((px + sa * wob, py - ca * wob))
    d.polygon(pts_l + pts_r[::-1], fill=GREEN, outline=INK, width=4)
    d.line((x, y, x + ca * length * .9, y + sa * length * .9), fill=GREEN_DEEP, width=3)


def _holly(d, x, y):
    """Two holly leaves and three berries."""
    _leaf(d, x - 8, y, 192, 88)
    _leaf(d, x + 8, y, -12, 88)
    for bx, by in ((x - 15, y - 2), (x + 15, y - 2), (x, y + 18)):
        d.ellipse((bx - 17, by - 17, bx + 17, by + 17), fill=RED, outline=INK, width=4)
        d.ellipse((bx - 8, by - 10, bx - 2, by - 4), fill="white")


# ── New Year ───────────────────────────────────────────────────────────────────
NEWYEAR = os.path.join(HERE, "data", "newyear")
SHU, SHU_LINE, KIN, KIN_SOFT, WASHI = "#d8403c", "#c8413d", "#cfa95c", "#e6cf9d", "#fdf6e7"
GROUND = 1204                                            # the white strip with the footer starts here


def _piece(name, scale=1.0):
    im = Image.open(os.path.join(NEWYEAR, name + ".png")).convert("RGBA")
    return im if scale == 1 else im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)


def _gold_cloud(d, x, y, w, k=2):
    """One line that folds back twice, like the clouds on old Japanese screens (d is k times bigger)."""
    r, c = 13, KIN_SOFT
    line = lambda a, b, yy: d.line((a * k, yy * k, b * k, yy * k), fill=c, width=2 * k)
    arc = lambda cx, yy, a, b: d.arc(((cx - r) * k, yy * k, (cx + r) * k, (yy + 2 * r) * k), a, b, fill=c, width=2 * k)
    line(x, x + w, y)
    arc(x + w, y - 1, 270, 90)
    line(x + w * .45, x + w, y + 2 * r - 2)
    arc(x + w * .45, y + 2 * r - 3, 90, 270)
    line(x + w * .45, x + w * 1.5, y + 4 * r - 4)


def _newyear_canvas(chips, right):
    """Washi paper with gold flakes and clouds, the rice-straw rope between the chips and the number."""
    img = Image.new("RGB", (W * 2, H * 2), WASHI)
    d = ImageDraw.Draw(img)
    for x, y, w in ((205, 158, 90), (-30, 420, 60), (1000, 560, 70), (-40, 815, 60), (985, 850, 80), (400, 1105, 80),
                    (690, 1090, 70)):
        _gold_cloud(d, x, y, w)
    r = random.Random(7)
    for _ in range(46):                                  # flakes of gold leaf
        x, y, s, a = r.randrange(20, W - 20), r.randrange(130, GROUND - 15), r.choice((3, 4, 5)), r.random() * 3
        pts = [(2 * (x + s * q * math.cos(a + i * math.pi / 2)), 2 * (y + s * q * math.sin(a + i * math.pi / 2)))
               for i, q in enumerate((1, 1.3, .9, 1.2))]
        d.polygon(pts, fill=r.choice((KIN, KIN_SOFT, "#e0bd72")))
    d.rectangle((0, GROUND * 2, W * 2, H * 2), fill="white")
    d.line((0, GROUND * 2, W * 2, GROUND * 2), fill=KIN_SOFT, width=4)
    img = img.resize((W, H), Image.LANCZOS)
    d = ImageDraw.Draw(img)
    f, nf = _en(32, "SemiBold"), _en(34, "SemiBold")
    chips = [c for c in chips if c]
    left = 56 + sum(_w(d, c, f) + 58 for c in chips)     # where the chips end
    label = W - 70 - (_w(d, right, nf) if right else 0)  # where the number starts
    sun = min(832, label - 80)                           # the middle of the sun, clear of the number
    rope = _piece("garland")
    room = sun - 62 - left
    scale = max(.5, min(1, room / rope.width))
    if scale < 1:
        rope = _piece("garland", scale)
    img.paste(rope, (round(max(left + 6, min(W / 2 - rope.width / 2, left + room - rope.width))), 0), rope)
    x = 70
    for i, text in enumerate(chips):
        x = _chip(d, x, 52, text, SHU if i == 0 else "white", "white" if i == 0 else INK, f) + 14
    if right:
        d.text((W - 70, 83), right, font=nf, fill="#8a6b45", anchor="rm")
    img.info["sun"] = sun
    return img, d


def _newyear_card(img, top, bottom, lines=True):
    """The first sunrise behind the card, then the card: red, red and gold lines, plum and pine, a mizuhiki bow.
    lines=False keeps only the outer line, for a card whose content reaches the edges."""
    sky = _piece("sunrise")
    img.paste(sky, (round(img.info.get("sun", 832) - 149), max(218, top + 6) - sky.height), sky)
    shade = Image.new("L", (W // 4, H // 4), 0)          # a soft shadow, blurred small
    ImageDraw.Draw(shade).rounded_rectangle((15, top // 4 + 3, W // 4 - 15, bottom // 4 + 4), 13, fill=70)
    img.paste("#a8885a", (0, 0), shade.filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BILINEAR))
    k, h = 3, bottom - top
    face = Image.new("RGBA", (960 * k, h * k), (255, 255, 255, 0))
    f = ImageDraw.Draw(face)
    for inset, color, width in ((0, SHU_LINE, 5), (12, SHU_LINE, 4), (21, KIN, 3))[:3 if lines else 1]:
        f.rounded_rectangle((inset * k, inset * k, (960 - inset) * k - 1, (h - inset) * k - 1), (52 - inset) * k,
                            fill="white", outline=color, width=width * k)
    face = face.resize((960, h), Image.LANCZOS)
    img.paste(face, (60, top), face)
    plum, bow = _piece("flowers", .92), _piece("bow")
    img.paste(plum, (22, top - 46), plum)
    img.paste(bow, (W - 38 - bow.width, top - 42), bow)


def _newyear_finish(img, bot, card_bottom, note, cat_size, overlap):
    """Mirror rice cakes and a bamboo gate piece on the left, the kitten on the right, the way to the bot below."""
    d = ImageDraw.Draw(img)
    fy, f, chip_f = H - 78, _en(40, "SemiBold"), _en(32, "SemiBold")
    chip_x = 80 + _w(d, note, f) + 18
    words_end = chip_x + (_w(d, f"@{bot}", chip_f) + 44 if bot else 0)
    cat = _piece("cat")
    wide = (W - 22 - words_end - 8) / .87                # its robe starts 13% in; only the waving paw reaches over the words
    tall = min(350, wide * cat.height / cat.width, cat_size * 1.1, H - 14 - (card_bottom - max(overlap, 0)))
    cat = cat.resize((round(cat.width * tall / cat.height), round(tall)), Image.LANCZOS)
    gate, rice = _piece("kadomatsu"), _piece("mochi")
    scale = max(.5, min(1, (GROUND + 24 - card_bottom + 26) / gate.height))    # over the card's edge, never its text
    if scale < 1:
        gate, rice = _piece("kadomatsu", scale), _piece("mochi", scale)
    img.paste(rice, (82, GROUND + 22 - rice.height), rice)
    img.paste(gate, (82 + rice.width + 8, GROUND + 24 - gate.height), gate)
    d.text((80, fy), note, font=f, fill="#1f7a5c", anchor="lm")
    if bot:
        _chip(d, chip_x, fy - 31, f"@{bot}", "white", INK, chip_f)
    img.paste(cat, (W - cat.width - 22, H - 14 - cat.height), cat)
    return _jpeg(img)


# ── one word ───────────────────────────────────────────────────────────────────
def render(w: dict, bot: str | None = None, rng=random, theme: str = "day", number: int | None = None) -> bytes:
    img, d = _canvas(theme, [w["level"], w.get("topic_en")], f"No. {number}" if number else "Word of the moment")
    inner = 840
    word, reading = _word(w), _reading(w)
    romaji = _first(w.get("romaji"), "/")
    for k in (1, .9, .8, .72, .65):                      # long cards get smaller type
        big = _fit(d, word, _jp, int(250 * k), inner, 56)
        meaning_font = _en(int(64 * k), "SemiBold")
        meaning = _wrap(d, w["english"], meaning_font, inner)[:3]
        q = min(1, k + .1)
        ex_font, tr_font = _jp(int(46 * q), False), _en(int(36 * q), "Regular")
        exl, trl = int(70 * q), int(50 * q)
        ex_lines = _wrap(d, w.get("example_jp") or "", ex_font, inner - 80, by_char=True)[:4]
        tr_lines = _wrap(d, w.get("example_en") or "", tr_font, inner - 80)[:3]
        bb = big.getbbox(word, anchor="ls")
        big_h = bb[3] - bb[1]
        rh = mh = int(78 * k)
        h = 70 + (rh if reading else 0) + big_h + 40 + (int(62 * k) if romaji else 0) + 50 + mh * len(meaning) + 40
        ex_h = (exl * len(ex_lines) + trl * len(tr_lines) + 70) if ex_lines else 0
        card_h = h + ex_h + (30 if ex_h else 0) + 40
        if 150 + card_h <= H - 235:
            break
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)

    cx, y = W // 2, top + 70
    if reading:
        d.text((cx, y), reading, font=_jp(int(56 * k), False), fill=HINT, anchor="mt")
        y += rh
    d.text((cx, y + big_h), word, font=big, fill=INK, anchor="ms")
    y += big_h + 40
    if romaji:
        d.text((cx, y), romaji, font=_en(int(44 * k), "Medium"), fill=ACCENT, anchor="mt")
        y += int(62 * k)
    _dash(d, y + 18)
    y += 50
    for line in meaning:
        d.text((cx, y), line, font=meaning_font, fill=INK, anchor="mt")
        y += mh
    y += 20
    if ex_lines:
        d.rounded_rectangle((100, y, W - 100, y + ex_h), 36, fill=SUNKEN)
        ty = y + 40
        for line in ex_lines:
            _marked(d, line, cx - _w(d, line, ex_font) / 2, ty, ex_font, w.get("example_target") or word)
            ty += exl
        ty += 10
        for line in tr_lines:
            d.text((cx, ty), line, font=tr_font, fill=HINT, anchor="mt")
            ty += trl
    return _finish(img, theme, bot, rng, card_bottom)


# ── fill in the blank ──────────────────────────────────────────────────────────
def render_blank(w: dict, options: list[str], bot: str | None = None, rng=random, theme: str = "day",
                 number: int | None = None) -> bytes:
    img, d = _canvas(theme, [w["level"], "Fill in the blank"], f"No. {number}" if number else "")
    inner, cx = 840, W // 2
    target = w["example_target"]
    gap = "＿＿＿"
    sentence = w["example_jp"].replace(target, gap, 1)
    for k in (1, .9, .8, .7):
        sf, tf = _jp(int(58 * k)), _en(int(38 * k), "Regular")
        sl, tl = int(88 * k), int(54 * k)
        s_lines = _wrap(d, sentence, sf, inner - 60, by_char=True)[:4]
        t_lines = _wrap(d, w.get("example_en") or "", tf, inner - 60)[:3]
        card_h = 70 + sl * len(s_lines) + 20 + tl * len(t_lines) + 50 + 2 * 130 + 20 + 60
        if 150 + card_h <= H - 235:
            break
    of = _fit(d, max(options, key=lambda o: _w(d, o, _jp(50))), _jp, 50, 270, 26)
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)
    y = top + 70
    for line in s_lines:                                 # the gap gets a yellow box with a "?"
        x = cx - _w(d, line, sf) / 2
        at = line.find(gap)
        if at >= 0:
            gx = x + _w(d, line[:at], sf)
            gw = _w(d, gap, sf)
            d.text((x, y), line[:at], font=sf, fill=INK)
            d.rounded_rectangle((gx + 4, y + sf.size * .2, gx + gw - 4, y + sf.size * 1.25), 14,
                                fill=SUN_SOFT, outline="#e8a317", width=3)
            d.text((gx + gw / 2, y + sf.size * .73), "?", font=_en(int(sf.size * .8), "Bold"),
                   fill="#c98a0b", anchor="mm")
            d.text((gx + gw, y), line[at + len(gap):], font=sf, fill=INK)
        else:
            d.text((x, y), line, font=sf, fill=INK)
        y += sl
    y += 20
    for line in t_lines:
        d.text((cx, y), line, font=tf, fill=HINT, anchor="mt")
        y += tl
    y += 50
    bw, bh = 400, 110
    for i, opt in enumerate(options[:4]):                # A–D, two by two
        bx = 100 + (i % 2) * (bw + 40)
        by = y + (i // 2) * (bh + 20)
        _sticker_box(d, (bx, by, bx + bw, by + bh), 30, SUNKEN, shadow=6, line=4)
        d.ellipse((bx + 18, by + 25, bx + 78, by + 85), fill=ACCENT)
        d.text((bx + 48, by + 55), LETTERS[i], font=_en(34, "Bold"), fill="white", anchor="mm")
        d.text((bx + 95 + (bw - 115) / 2, by + 55), opt, font=of, fill=INK, anchor="mm")
    return _finish(img, theme, bot, rng, card_bottom, note="Answer in the caption")


# ── three words, one topic ─────────────────────────────────────────────────────
def render_trio(words: list[dict], bot: str | None = None, rng=random, theme: str = "day",
                number: int | None = None) -> bytes:
    topic = words[0].get("topic_en") or "Words"
    img, d = _canvas(theme, [words[0]["level"], topic], f"No. {number}" if number else "3 words")
    row_h = 250
    card_h = 50 + row_h * len(words) + 20
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)
    y = top + 50
    for i, w in enumerate(words):
        if i:
            _dash(d, y - 10)
        d.ellipse((110, y + 30, 170, y + 90), fill=ACCENT)
        d.text((140, y + 60), str(i + 1), font=_en(34, "Bold"), fill="white", anchor="mm")
        word, reading = _word(w), _reading(w)
        roma = _first(w.get("romaji"), "/")
        if reading:
            d.text((200, y + 22), reading, font=_jp(36, False), fill=HINT, anchor="lt")
        if roma:
            d.text((W - 110, y + 22), roma, font=_en(32, "Medium"), fill=ACCENT, anchor="rt")
        bf = _fit(d, word, _jp, 96, 760, 44)
        d.text((200, y + 68), word, font=bf, fill=INK, anchor="lt")
        mf = _en(40, "SemiBold")
        d.text((200, y + 68 + bf.size + 22), _wrap(d, w["english"], mf, 760)[0], font=mf, fill=INK, anchor="lt")
        y += row_h
    return _finish(img, theme, bot, rng, card_bottom)


# ── the week's words ───────────────────────────────────────────────────────────
def render_week(words: list[dict], bot: str | None = None, rng=random, theme: str = "day") -> bytes:
    words = words[:8]
    img, d = _canvas(theme, ["This week", f"{len(words)} words"], "Weekly review")
    rows = (len(words) + 1) // 2
    tw, th, gx, gy = 445, 172, 30, 20
    card_h = 60 + rows * (th + gy) + 30
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom, stripe=False)   # the word tiles reach the edges
    for i, w in enumerate(words):
        x = (W - 2 * tw - gx) // 2 + (i % 2) * (tw + gx)
        y = top + 50 + (i // 2) * (th + gy)
        d.rounded_rectangle((x, y, x + tw, y + th), 28, fill=SUNKEN)
        word, reading = _word(w), _reading(w)
        if reading:
            d.text((x + tw / 2, y + 22), reading, font=_jp(28, False), fill=HINT, anchor="mt")
        bf = _fit(d, word, _jp, 64, tw - 40, 34)
        d.text((x + tw / 2, y + 56), word, font=bf, fill=INK, anchor="mt")
        mf = _fit(d, w["english"], lambda s: _en(s, "SemiBold"), 32, tw - 40, 22)
        text = w["english"] if _w(d, w["english"], mf) <= tw - 40 else _wrap(d, w["english"], mf, tw - 40)[0]
        d.text((x + tw / 2, y + th - 20), text, font=mf, fill=ACCENT_DEEP, anchor="mb")
    return _finish(img, theme, bot, rng, card_bottom, note="Review them in the app", cat_size=250, overlap=-6)


# ── the kanji in a word ────────────────────────────────────────────────────────
def _kata(s: str) -> str:
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)


def kanji_parts(w: dict, data: dict) -> list[tuple[str, dict]]:
    seen, out = set(), []
    for c in _word(w):
        if "一" <= c <= "鿿" and c in data and c not in seen:
            seen.add(c)
            out.append((c, data[c]))
    return out[:3]


def render_kanji(w: dict, parts: list[tuple[str, dict]], bot: str | None = None, rng=random,
                 theme: str = "day", number: int | None = None) -> bytes:
    img, d = _canvas(theme, [w["level"], "Kanji"], f"No. {number}" if number else "")
    cx, word, reading = W // 2, _word(w), _reading(w)
    row_h = 210
    head_h = 70 + (56 if reading else 0) + 150 + 30 + 60 + 40
    card_h = head_h + row_h * len(parts) + 30
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)
    y = top + 60
    if reading:
        d.text((cx, y), reading, font=_jp(44, False), fill=HINT, anchor="mt")
        y += 56
    bf = _fit(d, word, _jp, 150, 800, 60)
    d.text((cx, y), word, font=bf, fill=INK, anchor="mt")
    y += 150 + 30
    mf = _en(46, "SemiBold")
    meaning = ""
    for part in w["english"].split(", "):                # whole phrases only: "mountain climbing, hiking"
        test = f"{meaning}, {part}" if meaning else part
        if meaning and _w(d, test, mf) > 820:
            break
        meaning = test
    d.text((cx, y), _wrap(d, meaning, mf, 820)[0], font=mf, fill=INK, anchor="mt")
    y += 60
    _dash(d, y + 16)
    y += 40
    for k, e in parts:
        box = (100, y + 15, 280, y + 195)
        _sticker_box(d, box, 32, SUNKEN, shadow=6, line=4)
        d.text(((box[0] + box[2]) / 2, (box[1] + box[3]) / 2 + 4), k, font=_jp(128), fill=INK, anchor="mm")
        tx = 320
        d.text((tx, y + 30), ", ".join(e["m"]) or "—", font=_fit(d, ", ".join(e["m"]), lambda s: _en(s, "SemiBold"), 46, 600, 30),
               fill=INK, anchor="lt")
        lf, rf = _en(28, "SemiBold"), _jp(36, False)
        on = "・".join(dict.fromkeys(_kata(r.replace("-", "")) for r in e["on"]))          # no repeats
        kun = "・".join(dict.fromkeys(r.replace(".", "").replace("-", "") for r in e["kun"]))
        for i, (label, text) in enumerate((("on", on), ("kun", kun))):
            if text:
                ly = y + 96 + i * 50
                d.text((tx, ly + 4), label, font=lf, fill=ACCENT, anchor="lt")
                d.text((tx + 70, ly), text, font=_fit(d, text, lambda s: _jp(s, False), 36, 560, 24), fill=INK, anchor="lt")
        if e.get("s"):
            d.text((W - 110, y + 32), f"{e['s']} strokes", font=_en(28, "Medium"), fill=HINT, anchor="rt")
        y += row_h
    return _finish(img, theme, bot, rng, card_bottom)


# ── a phrase, with a short dialogue ────────────────────────────────────────────
WHO = {"main": ("Woman", "#ffe1ec"), "woman2": ("Woman 2", "#fff1c9"), "man": ("Man", "#dceaff")}
KIND = {"phrase": "Phrase", "grammar": "Grammar", "slang": "Slang"}


def render_phrase(p: dict, bot: str | None = None, rng=random, theme: str = "day", number: int | None = None) -> bytes:
    img, d = _canvas(theme, [p["level"], KIND.get(p.get("source"), "Phrase")], f"No. {number}" if number else "")
    cx, inner = W // 2, 840
    phrase = p["phrase"]
    reading = p["reading"] if p.get("reading") and p["reading"] != phrase else ""
    lines = p["dialogue"][:4]
    for k in (1, .9, .82, .75):                          # long dialogues get smaller type
        big = _fit(d, phrase, _jp, int(150 * k), inner, 44)
        mf = _en(int(50 * k), "SemiBold")
        meaning = _wrap(d, p["meaning"], mf, inner)[:2]
        wf = _en(int(30 * k), "Regular")
        when = _wrap(d, p.get("when") or "", wf, inner)[:2]
        jf, ef = _jp(int(40 * k)), _en(int(27 * k), "Regular")
        bubbles = []
        for ln in lines:
            j = _wrap(d, ln["jp"], jf, 600, by_char=True)[:2]
            e = _wrap(d, ln["en"], ef, 600)[:2]
            bubbles.append((ln, j, e, 30 + len(j) * int(jf.size * 1.35) + len(e) * int(ef.size * 1.3) + 26))
        head = 60 + (int(48 * k) if reading else 0) + int(big.size * 1.1) + 20 + len(meaning) * int(mf.size * 1.25) \
            + len(when) * int(wf.size * 1.3) + 46
        card_h = head + sum(b[3] + 18 for b in bubbles) + 40
        if 150 + card_h <= H - 235:
            break
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)
    if p.get("warning"):                                 # slang: a small yellow note on the corner
        tag = "Friends only" if "friend" in p["warning"].lower() else "Careful"
        f = _en(28, "SemiBold")
        tw = _w(d, tag, f) + 40
        right = W - (230 if season() == "newyear" else 80)       # beside the New Year bow, not over it
        d.rounded_rectangle((right - tw, top - 24, right, top + 26), 25, fill=SUN_SOFT, outline=INK, width=3)
        d.text((right - tw / 2, top + 1), tag, font=f, fill=INK, anchor="mm")
    y = top + 60
    if reading:
        d.text((cx, y), reading, font=_jp(int(40 * k), False), fill=HINT, anchor="mt")
        y += int(48 * k)
    d.text((cx, y), phrase, font=big, fill=INK, anchor="mt")
    y += int(big.size * 1.1) + 20
    for ln in meaning:
        d.text((cx, y), ln, font=mf, fill=INK, anchor="mt")
        y += int(mf.size * 1.25)
    for ln in when:
        d.text((cx, y), ln, font=wf, fill=HINT, anchor="mt")
        y += int(wf.size * 1.3)
    _dash(d, y + 16)
    y += 46
    for i, (ln, j, e, h) in enumerate(bubbles):          # speech bubbles, the woman on the left, the man on the right
        name, color = WHO.get(ln["who"], WHO["main"])
        right = ln["who"] == "man"
        bw = 680
        x0 = W - 100 - bw if right else 100
        d.rounded_rectangle((x0, y, x0 + bw, y + h), 28, fill=color)
        d.text((x0 + 28, y + 14), name, font=_en(24, "SemiBold"), fill=HINT, anchor="lt")
        ty = y + 46
        for t in j:
            _marked(d, t, x0 + 28, ty, jf, phrase.strip("〜") if len(phrase.strip("〜")) >= 2 else "")
            ty += int(jf.size * 1.35)
        for t in e:
            d.text((x0 + 28, ty), t, font=ef, fill=HINT, anchor="lt")
            ty += int(ef.size * 1.3)
        y += h + 18
    return _finish(img, theme, bot, rng, card_bottom, note="Say it like this")


# ── kanji of the day: stroke by stroke ─────────────────────────────────────────
import re as _re

_NUM = _re.compile(r"[MmCcSsLlHhVvZz]|-?\d*\.?\d+(?:e-?\d+)?")


def svg_points(d: str, step: int = 10) -> list[tuple[float, float]]:
    """A KanjiVG stroke path (M, C, S, L, H, V, Z and lower-case) as points along the line."""
    toks = _NUM.findall(d)
    pts, i, cmd = [], 0, None
    x = y = sx = sy = 0.0
    cx2 = cy2 = None
    def num():
        nonlocal i
        i += 1
        return float(toks[i - 1])
    def cubic(p0, p1, p2, p3):
        for k in range(1, step + 1):
            s = k / step
            a, b, c, e = (1 - s) ** 3, 3 * (1 - s) ** 2 * s, 3 * (1 - s) * s * s, s ** 3
            pts.append((a * p0[0] + b * p1[0] + c * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + e * p3[1]))
    while i < len(toks):
        if _re.fullmatch(r"[A-Za-z]", toks[i]):
            cmd = toks[i]; i += 1
            if cmd in "Zz":
                pts.append((sx, sy)); x, y = sx, sy
                continue
        rel = cmd.islower()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        c = cmd.upper()
        if c == "M":
            x, y = num() + ox, num() + oy
            sx, sy = x, y
            pts.append((x, y)); cmd = "l" if rel else "L"; cx2 = None
        elif c == "L":
            x, y = num() + ox, num() + oy; pts.append((x, y)); cx2 = None
        elif c == "H":
            x = num() + ox; pts.append((x, y)); cx2 = None
        elif c == "V":
            y = num() + oy; pts.append((x, y)); cx2 = None
        elif c == "C":
            x1, y1, x2, y2, x3, y3 = (num() + ox, num() + oy, num() + ox, num() + oy, num() + ox, num() + oy)
            cubic((x, y), (x1, y1), (x2, y2), (x3, y3)); cx2, cy2 = x2, y2; x, y = x3, y3
        elif c == "S":
            x1, y1 = (2 * x - cx2, 2 * y - cy2) if cx2 is not None else (x, y)
            x2, y2, x3, y3 = num() + ox, num() + oy, num() + ox, num() + oy
            cubic((x, y), (x1, y1), (x2, y2), (x3, y3)); cx2, cy2 = x2, y2; x, y = x3, y3
        else:
            i += 1                                   # a command KanjiVG doesn't use
    return pts


def _strokes_img(paths, size, upto=None, last=False, nums=None, line=None):
    """The kanji drawn from its strokes, in a size×size box (KanjiVG's box is 109×109)."""
    k = 4
    big = Image.new("RGBA", (size * k, size * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    sc = size * k / 109
    width = line or max(6, int(size * k / 109 * 4.2))
    n = len(paths) if upto is None else upto
    for i, p in enumerate(paths[:n]):
        pts = [(a * sc, b * sc) for a, b in svg_points(p)]
        color = "#ff6f9f" if last and i == n - 1 else (INK if not last else "#8d98a5")
        if len(pts) > 1:
            d.line(pts, fill=color, width=width, joint="curve")
            for q in (pts[0], pts[-1]):
                r = width / 2
                d.ellipse((q[0] - r, q[1] - r, q[0] + r, q[1] + r), fill=color)
        if last and i == n - 1 and pts:
            r = width * .9
            d.ellipse((pts[0][0] - r, pts[0][1] - r, pts[0][0] + r, pts[0][1] + r), fill="#ff6f9f")
    if nums:
        f = _en(int(size * k / 109 * 7), "Bold")
        for i, (a, b) in enumerate(nums[:n]):            # a white halo keeps each number clear of the lines
            d.text((a * sc, b * sc), str(i + 1), font=f, fill="#ff4f88", anchor="mm",
                   stroke_width=int(size * k / 109 * 1.6), stroke_fill="white")
    return big.resize((size, size), Image.LANCZOS)


def render_kanji_day(k: dict, strokes: dict | None, bot: str | None = None, rng=random, theme: str = "day",
                     number: int | None = None) -> bytes:
    """k: kanji.info() of one kanji (kanji, kw, level, strokes, on, kun, words); strokes: {"s": paths, "n": number spots}."""
    img, d = _canvas(theme, [k["level"] if k["level"] != "Other" else "", "Kanji of the day"],
                     f"No. {number}" if number else "")
    paths = (strokes or {}).get("s") or []
    n = len(paths)
    cols = min(max(n, 1), 8)
    rows = (n + cols - 1) // cols if n else 0
    inner = W - 2 * 100
    cell = min(130, int((inner - (cols - 1) * 12) / cols)) if n else 0
    words = (k.get("words") or [])[:3 if rows <= 2 else 2]
    card_h = 60 + 330 + 40 + (50 + rows * (cell + 12) if n else 0) + 30 + len(words) * 62 + 50
    top = _top(card_h)
    card_bottom = top + card_h
    _card(img, d, top, card_bottom)
    # the kanji, big, with its stroke numbers
    y = top + 60
    box = (100, y, 430, y + 330)
    _sticker_box(d, box, 36, SUNKEN, shadow=6, line=4)
    # a faint cross, like squared practice paper
    cxm, cym = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
    for a in range(box[0] + 20, box[2] - 20, 22):
        d.line((a, cym, a + 10, cym), fill="#d9e2e5", width=3)
    for b in range(box[1] + 20, box[3] - 20, 22):
        d.line((cxm, b, cxm, b + 10), fill="#d9e2e5", width=3)
    if paths:
        # numbers on the big kanji only while they stay readable; the grid below shows the order anyway
        big = _strokes_img(paths, 300, nums=strokes.get("n") if n <= 10 else None)
        img.paste(big, (box[0] + 15, box[1] + 15), big)
    else:
        d.text((cxm, cym + 6), k["kanji"], font=_jp(250), fill=INK, anchor="mm")
    tx = 470
    mf = _fit(d, k["kw"], lambda s: _en(s, "SemiBold"), 64, W - 110 - tx, 34)
    d.text((tx, y + 10), _wrap(d, k["kw"], mf, W - 110 - tx)[0], font=mf, fill=INK, anchor="lt")
    lf = _en(30, "SemiBold")
    ry = y + 100
    on = "・".join(dict.fromkeys(k.get("on") or []))
    kun = "・".join(dict.fromkeys(r.replace(".", "").strip("-") for r in (k.get("kun") or [])))
    for label, text in (("on", on), ("kun", kun)):
        if text:
            d.text((tx, ry + 6), label, font=lf, fill=ACCENT, anchor="lt")
            d.text((tx + 80, ry), text, font=_fit(d, text, lambda s: _jp(s, False), 42, W - 120 - tx - 80, 24), fill=INK, anchor="lt")
            ry += 64
    d.text((tx, ry + 10), f"{k['strokes']} strokes" if k.get("strokes") else "", font=_en(32, "Medium"), fill=HINT, anchor="lt")
    y = box[3] + 40
    # stroke by stroke
    if n:
        d.text((100, y), "Stroke by stroke", font=_en(34, "SemiBold"), fill=ACCENT_DEEP, anchor="lt")
        y += 50
        x0 = 100
        for i in range(n):
            cx_, cy_ = x0 + (i % cols) * (cell + 12), y + (i // cols) * (cell + 12)
            d.rounded_rectangle((cx_, cy_, cx_ + cell, cy_ + cell), 16, fill=SUNKEN)
            fr = _strokes_img(paths, cell - 10, upto=i + 1, last=True)
            img.paste(fr, (cx_ + 5, cy_ + 5), fr)
            d.text((cx_ + 10, cy_ + 6), str(i + 1), font=_en(22, "SemiBold"), fill=HINT, anchor="lt")
        y += rows * (cell + 12)
    _dash(d, y + 14)
    y += 40
    for w in words:
        head = w["kanji"] + (f"【{w['reading']}】" if w.get("reading") and w["reading"] != w["kanji"] else "")
        hf = _fit(d, head, lambda s: _jp(s, True), 42, 520, 26)
        _marked(d, head, 110, y, hf, k["kanji"])
        mean = (w.get("english") or "").split(";")[0]
        mfnt = _en(32, "Medium")
        mean = _wrap(d, mean, mfnt, W - 140 - 650)[0] if mean else ""
        d.text((W - 110, y + 8), mean, font=mfnt, fill=HINT, anchor="rt")
        y += 62
    return _finish(img, theme, bot, rng, card_bottom, cat_size=240, overlap=40)
