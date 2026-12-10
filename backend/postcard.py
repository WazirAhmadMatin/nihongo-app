"""The channel's word card as a picture (1080×1350, the app's sticker look).

Fonts in data/fonts (tools/build_card_fonts.py), the cat from data/stickers.
"""
import io
import os
import random

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(__file__)
FONTS = os.path.join(HERE, "data", "fonts")
STICKERS = os.path.join(HERE, "data", "stickers")
W, H = 1080, 1350
INK, HINT, ACCENT, ACCENT_DEEP = "#22254a", "#6c7197", "#5b5bf0", "#3a37b8"
BG, SUNKEN, SUN_SOFT, SAKURA_SOFT, SKY_SOFT = "#eef0ff", "#f1f2fd", "#ffe9a8", "#ffe1ec", "#dceaff"
CATS = ("hello", "study", "yatta", "streak")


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
        size -= 6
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


def render(w: dict, bot: str | None = None, rng=random) -> bytes:
    """The card as JPEG bytes."""
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    # soft blobs and dots behind everything
    for (cx, cy, r, c) in ((120, 140, 210, SAKURA_SOFT), (980, 260, 170, SKY_SOFT), (960, 1240, 240, SAKURA_SOFT),
                           (90, 1200, 150, SKY_SOFT)):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=c)
    for yy in range(40, H, 54):
        for xx in range(30 + (yy // 54 % 2) * 27, W, 54):
            d.ellipse((xx - 2, yy - 2, xx + 2, yy + 2), fill="#dfe2fb")

    # top: level, topic, name of the series
    chip_font = _en(32, "SemiBold")
    x = _chip(d, 70, 52, w["level"], ACCENT, "white", chip_font)
    if w.get("topic_en"):
        _chip(d, x + 14, 52, w["topic_en"], "white", INK, chip_font)
    d.text((W - 70, 83), "Word of the moment", font=_en(34, "SemiBold"), fill=HINT, anchor="rm")

    # what goes in the main card, measured first; long cards get smaller type
    inner = 840
    word = w["kanji"].split("／")[0].strip()                   # "シャーペン／シャープペンシル": the first form
    reading = w["reading"].split("／")[0].strip() if w.get("reading") and w["reading"] != w["kanji"] else ""
    romaji = (w.get("romaji") or "").split("/")[0].strip()
    for k in (1, .9, .8, .72, .65):
        big = _fit(d, word, _jp, int(250 * k), inner, 56)
        meaning_font = _en(int(64 * k), "SemiBold")
        meaning = _wrap(d, w["english"], meaning_font, inner)[:3]
        ex_font, tr_font = _jp(int(46 * min(1, k + .1)), False), _en(int(36 * min(1, k + .1)), "Regular")
        exl, trl = int(70 * min(1, k + .1)), int(50 * min(1, k + .1))
        ex_lines = _wrap(d, w.get("example_jp") or "", ex_font, inner - 80, by_char=True)[:4]
        tr_lines = _wrap(d, w.get("example_en") or "", tr_font, inner - 80)[:3]
        big_h = big.getbbox(word, anchor="ls")
        big_h = big_h[3] - big_h[1]
        rh, mh = int(78 * k), int(78 * k)
        h = 70 + (rh if reading else 0) + big_h + 40 + (int(62 * k) if romaji else 0) + 50 + mh * len(meaning) + 40
        ex_h = (exl * len(ex_lines) + trl * len(tr_lines) + 70) if ex_lines else 0
        card_h = h + ex_h + (30 if ex_h else 0) + 40
        if 150 + card_h <= H - 235:                       # room left for the cat and the footer
            break
    top = int(max(150, 150 + (H - 150 - 140 - card_h - 90) / 2))      # centred; room below for the cat
    card_bottom = top + card_h
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")

    cx, y = W // 2, top + 70
    if reading:
        d.text((cx, y), reading, font=_jp(int(56 * k), False), fill=HINT, anchor="mt")
        y += rh
    d.text((cx, y + big_h), word, font=big, fill=INK, anchor="ms")
    y += big_h + 40
    if romaji:
        d.text((cx, y), romaji, font=_en(int(44 * k), "Medium"), fill=ACCENT, anchor="mt")
        y += int(62 * k)
    for i in range(130, W - 130, 28):                       # dashed line
        d.line((i, y + 18, i + 14, y + 18), fill="#d5d9f2", width=4)
    y += 50
    for line in meaning:
        d.text((cx, y), line, font=meaning_font, fill=INK, anchor="mt")
        y += mh
    y += 20

    if ex_lines:                                            # the example, the word marked
        box = (100, y, W - 100, y + ex_h)
        d.rounded_rectangle(box, 36, fill=SUNKEN)
        ty = y + 40
        target = w.get("example_target") or word
        for line in ex_lines:
            lw = _w(d, line, ex_font)
            lx = cx - lw / 2
            at = line.find(target) if target else -1
            if at >= 0:
                mx = lx + _w(d, line[:at], ex_font)
                fs = ex_font.size
                d.rounded_rectangle((mx - 4, ty + fs * .56, mx + _w(d, target, ex_font) + 4, ty + fs * 1.26), 10, fill=SUN_SOFT)
            d.text((lx, ty), line, font=ex_font, fill=INK)
            ty += exl
        ty += 10
        for line in tr_lines:
            d.text((cx, ty), line, font=tr_font, fill=HINT, anchor="mt")
            ty += trl

    # the cat, sitting on the card's corner, and the way to the bot
    cat = Image.open(os.path.join(STICKERS, rng.choice(CATS) + ".png")).convert("RGBA").resize((320, 320), Image.LANCZOS)
    cat = cat.rotate(rng.choice((-7, -4, 4, 7)), resample=Image.BICUBIC, expand=True)
    img.paste(cat, (W - cat.width - 10, min(card_bottom - 60, H - cat.height)), cat)
    d = ImageDraw.Draw(img)
    fy = H - 78
    d.text((80, fy), "Learn with the cat", font=_en(40, "SemiBold"), fill=ACCENT_DEEP, anchor="lm")
    if bot:
        d.text((80, fy + 2), "", font=_en(40), anchor="lm")
        x = 80 + _w(d, "Learn with the cat", _en(40, "SemiBold")) + 18
        _chip(d, x, fy - 31, f"@{bot}", "white", ACCENT_DEEP, _en(32, "SemiBold"))

    out = io.BytesIO()
    img.save(out, "JPEG", quality=90, optimize=True)
    return out.getvalue()
