"""The channel's pictures (1080×1350, the app's sticker look).

render()       one word: reading, the word big, romaji, meaning, example
render_blank() fill in the blank: a sentence with a gap and four choices (A–D)
render_trio()  three words from one topic
render_week()  the week's words on one page (Sundays)
render_kanji() the kanji in a word: meaning, on and kun readings, strokes
render_kanji_day() one kanji: how to write it stroke by stroke, its readings and words
Each has a day and a night look. Fonts in data/fonts (tools/build_card_fonts.py),
cats from data/stickers.
"""
import io
import os
import random

from PIL import Image, ImageDraw, ImageFont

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
        x = _chip(d, x, 52, text, ACCENT if i == 0 else "white", "white" if i == 0 else INK, f) + 14
    if right:
        d.text((W - 70, 83), right, font=_en(34, "SemiBold"), fill=t["head"], anchor="rm")
    return img, d


def _finish(img, theme, bot, rng, card_bottom, note="Learn with the cat", cat_size=320, overlap=60):
    """The cat on the card's corner, the way to the bot, JPEG bytes."""
    t = THEMES[theme]
    cat = Image.open(os.path.join(STICKERS, rng.choice(t["cats"]) + ".png")).convert("RGBA").resize((cat_size, cat_size), Image.LANCZOS)
    cat = cat.rotate(rng.choice((-7, -4, 4, 7)), resample=Image.BICUBIC, expand=True)
    img.paste(cat, (W - cat.width - 10, min(card_bottom - overlap, H - cat.height)), cat)
    d = ImageDraw.Draw(img)
    fy, f = H - 78, _en(40, "SemiBold")
    d.text((80, fy), note, font=f, fill=t["foot"], anchor="lm")
    if bot:
        _chip(d, 80 + _w(d, note, f) + 18, fy - 31, f"@{bot}", "white", ACCENT_DEEP, _en(32, "SemiBold"))
    out = io.BytesIO()
    img.convert("RGB").save(out, "JPEG", quality=90, optimize=True)
    return out.getvalue()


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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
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
        big = _fit(d, phrase, _jp, int(150 * k), inner, 60)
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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
    if p.get("warning"):                                 # slang: a small yellow note on the corner
        tag = "Friends only" if "friend" in p["warning"].lower() else "Careful"
        f = _en(28, "SemiBold")
        tw = _w(d, tag, f) + 40
        d.rounded_rectangle((W - 80 - tw, top - 24, W - 80, top + 26), 25, fill=SUN_SOFT, outline=INK, width=3)
        d.text((W - 80 - tw / 2, top + 1), tag, font=f, fill=INK, anchor="mm")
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
    _sticker_box(d, (60, top, W - 60, card_bottom), 54, "white")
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
