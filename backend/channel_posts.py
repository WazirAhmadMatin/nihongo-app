"""A post in the channel every 3 hours, made from the app's own words, in English.

The 30-minute reminder run (/reminders/run) calls run(); a post goes out once per
slot (CHANNEL_POST_HOURS, UTC hours, default 23,2,5,8,11,14 = every 3 hours from 08:00 to 23:00
in Japan, nothing at night). Each post is a word card (quiz polls are ready but off: CHANNEL_POST_QUIZ=1).
Words come from N5 and N4 (mostly N5) and aren't repeated until all have been posted.
The bot must be an admin of the channel with the right to post.
"""
import datetime as dt
import html
import os
import random

import channel
import userdb
import vocab
from quizlib import make_choice_details

LATE = 2 * 3600                     # a run up to 2 hours after a slot still posts it
LEVELS = (("N5", 0.7), ("N4", 0.3))


def hours() -> list[int]:
    raw = os.getenv("CHANNEL_POST_HOURS", "2,5,8,11,14,23")
    return sorted({int(h) % 24 for h in raw.split(",") if h.strip().isdigit()})


def target() -> str:
    return os.getenv("CHANNEL_POST_TO", "").strip() or channel.channel()


def due_slot(now: dt.datetime) -> tuple[str, int] | None:
    """(slot key, slot number) for the latest slot not more than LATE ago, else None."""
    hs = hours()
    for day in (now.date(), now.date() - dt.timedelta(days=1)):
        for i, h in reversed(list(enumerate(hs))):
            at = dt.datetime(day.year, day.month, day.day, h, tzinfo=dt.timezone.utc)
            if at <= now:
                if (now - at).total_seconds() <= LATE:
                    return f"{day.isoformat()}@{h:02d}", day.toordinal() * len(hs) + i
                return None
    return None


def _claim(key: str) -> bool:
    """True once per key, even if two runs overlap."""
    with userdb.conn() as c:
        return bool(c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) "
                              "ON CONFLICT(user_id, key) DO NOTHING RETURNING key", (key,)).fetchone())


def _unclaim(key: str) -> None:
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key=?", (key,))


def pick_word(rng=random) -> dict:
    level = rng.choices([lv for lv, _ in LEVELS], [p for _, p in LEVELS])[0]
    pool = [w for w in vocab.filter_words(level)
            if w.get("example_jp") and len(w["english"]) <= 60 and not w.get("custom")
            and all(ord(ch) < 0x2E80 for ch in w["english"] + (w.get("example_en") or ""))]   # English lines in English
    with userdb.conn() as c:
        used = {r["key"][9:] for r in c.execute(
            "SELECT key FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanword:%",)).fetchall()}
    fresh = [w for w in pool if w["id"] not in used]
    if not fresh:                                    # every word posted: start the round again
        with userdb.conn() as c:
            c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanword:%",))
        fresh = pool
    w = rng.choice(fresh)
    with userdb.conn() as c:
        c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) "
                  "ON CONFLICT(user_id, key) DO NOTHING", (f"chanword:{w['id']}",))
    return w


def _head(w: dict) -> str:
    reading = f"【{w['reading']}】" if w["reading"] and w["reading"] != w["kanji"] else ""
    return f"{w['kanji']}{reading}"


def word_post(w: dict) -> str:
    e = html.escape
    topic = (w.get("topic_en") or "").replace(" ", "_").replace("&", "and")
    lines = [
        f"🐾 <b>Word of the moment</b> · {w['level']}",
        "",
        f"<b>{e(_head(w))}</b>" + (f"  <i>{e(w['romaji'])}</i>" if w.get("romaji") else ""),
        f"💬 {e(w['english'])}",
        "",
        f"📖 {e(w['example_jp'])}",
        f"{e(w['example_en'])}",
    ]
    lines += ["", f"#{w['level']}" + (f" #{topic}" if topic else "")]
    return "\n".join(lines)


def caption(w: dict) -> str:
    """The picture says it all; the caption keeps the word searchable and easy to copy."""
    e = html.escape
    topic = (w.get("topic_en") or "").replace(" ", "_").replace("&", "and")
    roma = f"  <i>{e(w['romaji'])}</i>" if w.get("romaji") else ""
    return f"<b>{e(_head(w))}</b>{roma}\n💬 {e(w['english'])}\n\n#{w['level']}" + (f" #{topic}" if topic else "")


def quiz_post(w: dict) -> dict:
    """A quiz poll, in English."""
    details = make_choice_details(w, "meaning", lang="en")
    opts = [d["text"][:100] for d in details]
    ex = f"{w['example_jp']}\n{w['example_en']}" if w.get("example_jp") else ""
    return {"question": f"🐾 {w['level']} · What does {_head(w)} mean?"[:300],
            "options": opts, "correct": next(i for i, d in enumerate(details) if d["correct"]),
            "explanation": ex[:200] or None}


def kind_for(n: int) -> str:
    """Word cards only for now; CHANNEL_POST_QUIZ=1 makes every other post a quiz poll."""
    if os.getenv("CHANNEL_POST_QUIZ", "") != "1":
        return "word"
    return "word" if n % 2 == 0 else "quiz"


async def post(bot, kind: str) -> str:
    """Post one word card or quiz poll now; returns the word id."""
    from telegram import InlineKeyboardButton, InlineKeyboardMarkup
    from telegram.constants import ParseMode
    w = pick_word()
    me = bot.username or (await bot.get_me()).username
    learn = InlineKeyboardMarkup([[InlineKeyboardButton("🐱 Learn with the cat",
                                                        url=f"https://t.me/{me}?start=channel")]])
    if kind == "quiz":
        q = quiz_post(w)
        await bot.send_poll(target(), q["question"], q["options"], type="quiz", correct_option_ids=[q["correct"]],
                            is_anonymous=True, explanation=q["explanation"], reply_markup=learn)
    else:
        try:                                         # the picture card, with a short caption
            import postcard
            await bot.send_photo(target(), postcard.render(w, me), caption=caption(w),
                                 parse_mode=ParseMode.HTML, reply_markup=learn)
        except Exception as e:                       # the picture failed: the text card still goes out
            if "rights" in str(e).lower() or "chat not found" in str(e).lower():
                raise
            await bot.send_message(target(), word_post(w), parse_mode=ParseMode.HTML, reply_markup=learn)
    return w["id"]


async def run(bot, now: dt.datetime | None = None) -> dict | None:
    """Called every 30 minutes: posts when a slot is due and not posted yet."""
    if not target():
        return None
    slot = due_slot(now or dt.datetime.now(dt.timezone.utc))
    if not slot or not _claim(f"chanpost:{slot[0]}"):
        return None
    kind = kind_for(slot[1])
    try:
        return {"slot": slot[0], "kind": kind, "word": await post(bot, kind)}
    except Exception:
        _unclaim(f"chanpost:{slot[0]}")              # try again at the next run
        raise
