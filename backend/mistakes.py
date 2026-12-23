"""The words and kanji a learner keeps getting wrong, as PDFs the bot sends to their own chat: one of words, one of kanji.

repeated()  what counts: answered wrong at least twice (reviews, quizzes and the bot's polls together), the most
            missed first. One that is mastered since (a card three weeks or more away, last answer right) is left out.
render()    one PDF, A4: every word (or every kanji) with its readings and meaning, and how often it was missed.
            In Persian it runs right to left, Persian meaning first.
send()      the bot sends it as a file, ready to save or print.
"""
import os
from datetime import date

import items
import kanji
import userdb
from userdb import conn

LEAST = 2                                       # wrong this many times: it keeps going wrong
QUIZ_KEY = "kanji_missed:"                      # counters: wrong answers in kanji quizzes (the answer log has only reviews)
FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "fonts")

TEXT = {
    "en": {"words": "Words to work on", "kanji": "Kanji to work on",
           "sub": "Missed {least} times or more, the most missed first", "times": "missed {n} times", "page": "{a}/{b}",
           "caption": "Your repeated mistakes: {what}. Save it or print it, and go over a few every day."},
    "fa": {"words": "واژه‌هایی که باید تمرین کنید", "kanji": "کانجی‌هایی که باید تمرین کنید",
           "sub": "{least} بار یا بیشتر اشتباه جواب داده‌اید؛ پراشتباه‌ترین‌ها اول آمده‌اند", "times": "{n} بار اشتباه", "page": "{a} از {b}",
           "caption": "اشتباه‌های تکراری شما: {what}. فایل را ذخیره یا چاپ کنید و هر روز چندتا را مرور کنید."},
}
MONTHS_FA = ("فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند")


# ── What keeps going wrong ────────────────────────────────────────────────────
def quiz_miss(uid: int, ch: str):
    """A wrong answer in a kanji quiz"""
    with conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (uid, QUIZ_KEY + ch))


def repeated(uid: int) -> dict:
    """{"words": [(word, times)], "kanji": [(character, times)]}, the most missed first"""
    counts = userdb.wrong_counts(uid)
    with conn() as c:
        for key, n in c.execute("SELECT key, value FROM counters WHERE user_id=? AND key LIKE ?", (uid, QUIZ_KEY + "%")):
            i = items.kanji_id(key[len(QUIZ_KEY):])
            counts[i] = counts.get(i, 0) + n
        far = {r[0] for r in c.execute("SELECT word_id FROM cards WHERE user_id=? AND ivl>=?", (uid, userdb.MASTERED_DAYS))}
    often = [i for i, n in counts.items() if n >= LEAST]
    mastered = far - userdb.latest_wrong(uid, [i for i in often if i in far])
    often = sorted((i for i in often if i not in mastered), key=lambda i: (-counts[i], i))
    out = {"words": [], "kanji": []}
    for i in often:
        kind = items.kind_of(i)
        if kind == "kanji" and items.text_of(i) in kanji.K:
            out["kanji"].append((items.text_of(i), counts[i]))
        elif kind in items.VOCAB_KINDS and (w := userdb.get_word(uid, i)):
            out["words"].append((w, counts[i]))
    return out


# ── The text in the reader's language ─────────────────────────────────────────
def _num(n, lang: str) -> str:
    return str(n).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")) if lang == "fa" else str(n)


def persian_date(d: date) -> tuple[int, int, int]:
    """Gregorian → Persian calendar (year, month, day)"""
    g = (0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
    y = d.year + (d.month > 2)
    days = 355666 + 365 * d.year + (y + 3) // 4 - (y + 99) // 100 + (y + 399) // 400 + d.day + g[d.month - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    return (jy, 1 + days // 31, 1 + days % 31) if days < 186 else (jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30)


def _day(d: date, lang: str) -> str:
    if lang != "fa":
        return f"{d.day} {d:%B %Y}"
    y, m, day = persian_date(d)
    return f"{_num(day, lang)} {MONTHS_FA[m - 1]} {_num(y, lang)}"


def summary(part: str, n: int, lang: str) -> str:
    """12 words, or 3 kanji"""
    if lang == "fa":
        return f"{_num(n, lang)} {'واژه' if part == 'words' else 'کانجی'}"
    return f"{n} {'kanji' if part == 'kanji' else 'word' if n == 1 else 'words'}"


def _meanings(en: str, fa: str, lang: str) -> tuple[str, str]:
    """(the main line, the small line under it)"""
    en, fa = (en or "").strip(), (fa or "").strip()
    return (fa, en) if lang == "fa" and fa else (en, "")


def _kun(r: str) -> str:
    """-あ.う → あ(う), the part written in kana in brackets"""
    stem, _, tail = r.strip("-").partition(".")
    return f"{stem}({tail})" if tail else stem


def _rows(part: str, found: list, lang: str) -> list:
    """[(Japanese, reading lines, meaning, small meaning, times)]"""
    if part == "words":
        return [(w["kanji"], [w["reading"]] if w["reading"] and w["reading"] != w["kanji"] else [],
                 *_meanings(w["english"], w.get("persian"), lang), n) for w, n in found]
    chars = []
    for ch, n in found:
        d = kanji.info(ch, full=False)
        chars.append((ch, ["　".join(filter(None, ("、".join(d["on"][:4]), "、".join(dict.fromkeys(map(_kun, d["kun"][:5]))))))],
                      *_meanings(d["kw"], d["fa"], lang), n))
    return chars


# ── The PDF ───────────────────────────────────────────────────────────────────
INK, HINT, LINE, ACCENT = (35, 39, 47), (105, 112, 122), (222, 225, 230), (200, 72, 56)
LEFT, RIGHT, BOTTOM = 16, 194, 279              # mm on an A4 page (210 × 297)
JP_W, TIMES_W, GAP = 62, 30, 5


def render(part: str, found: list, lang: str, day: date, bot: str = "NihongoVocabBot") -> bytes:
    """part: "words" or "kanji"; found: that list of repeated()"""
    from fpdf import FPDF                       # slow to load, and only this needs it

    t = TEXT[lang]
    fa = lang == "fa"
    start, end = ("R", "L") if fa else ("L", "R")

    pdf = FPDF(format="A4")
    pdf.set_margins(LEFT, 16, 210 - RIGHT)
    pdf.set_auto_page_break(False)
    pdf.add_font("ui", "", os.path.join(FONTS, "Vazirmatn-Regular.ttf"))
    pdf.add_font("ui", "B", os.path.join(FONTS, "Vazirmatn-Bold.ttf"))
    pdf.add_font("jp", "", os.path.join(FONTS, "KleeOne-SemiBold.ttf"))
    pdf.set_fallback_fonts(["jp", "ui"], exact_match=False)
    pdf.set_text_shaping(True)
    pdf.set_title(t[part])
    pdf.set_lang(lang)
    pdf.add_page()

    def text(x, y, w, h, s, font="ui", style="", size=11.0, color=INK, align="L", dry=False):
        """Write (or only measure) wrapped text; returns its height"""
        pdf.set_font(font, style, size)
        pdf.set_text_color(*color)
        pdf.set_xy(x, y)
        return pdf.multi_cell(w, h, s, align=align, dry_run=dry, output="HEIGHT", new_x="LEFT", new_y="NEXT")

    width = RIGHT - LEFT
    y = 16 + text(LEFT, 16, width, 10, t[part], style="B", size=19, align=start)
    y += text(LEFT, y, width, 6, f"{summary(part, len(found), lang)}  ·  {_day(day, lang)}", size=11, align=start)
    y += text(LEFT, y, width, 6, t["sub"].format(least=_num(LEAST, lang)), size=9.5, color=HINT, align=start) + 5

    mid_w = width - JP_W - TIMES_W - 2 * GAP
    jp_x, mid_x, times_x = ((RIGHT - JP_W, LEFT + TIMES_W + GAP, LEFT) if fa
                            else (LEFT, LEFT + JP_W + GAP, RIGHT - TIMES_W))

    def row(jp, reads, main, small, n, big, y, dry=False):
        left = text(jp_x, y, JP_W, big * 0.5, jp, font="jp", size=big, align=start, dry=dry)
        for r in reads:
            left += text(jp_x, y + left, JP_W, 5, r, font="jp", size=10, color=HINT, align=start, dry=dry)
        mid = text(mid_x, y + 0.6, mid_w, 6, main, size=11.5, align=start, dry=dry)
        if small:
            mid += text(mid_x, y + 0.6 + mid, mid_w, 4.8, small, size=9, color=HINT, align=start, dry=dry)
        text(times_x, y + 0.6, TIMES_W, 6, t["times"].format(n=_num(n, lang)), size=9.5, color=ACCENT, align=end, dry=dry)
        return max(left, mid + 0.6)

    big = 16 if part == "words" else 26
    for r in _rows(part, found, lang):
        h = row(*r, big, y, dry=True) + 4.5
        if y + h > BOTTOM:
            pdf.add_page()
            y = 16
        pdf.set_draw_color(*LINE)
        pdf.line(LEFT, y, RIGHT, y)
        row(*r, big, y + 2.5)
        y += h

    for p in range(1, pdf.pages_count + 1):     # last: only now is the number of pages known
        pdf.page = p
        text(LEFT, 284, width, 5, t["page"].format(a=_num(p, lang), b=_num(pdf.pages_count, lang)),
             size=8.5, color=HINT, align="C")
        text(LEFT, 284, width, 5, f"@{bot}", size=7, color=HINT, align=end)      # the bot's tiny signature
        w = pdf.get_string_width(f"@{bot}")
        pdf.link(LEFT if fa else RIGHT - w, 284, w, 5, f"https://t.me/{bot}")
    return bytes(pdf.output())


def caption(part: str, n: int, lang: str) -> str:
    return TEXT[lang]["caption"].format(what=summary(part, n, lang))


def send(uid: int, part: str, found: list) -> bool:
    import share                      # the picture library: only when a PDF is really sent, so the server starts sooner
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    lang, day = userdb.lang_of(user), userdb.today(user)
    return share.send_file(user.get("chat_id") or uid, render(part, found, lang, day, os.getenv("BOT_USERNAME", "NihongoVocabBot")), caption(part, len(found), lang),
                           f"nihongo-{part}-to-fix-{day.isoformat()}.pdf")
