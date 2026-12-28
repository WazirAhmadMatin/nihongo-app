"""Five posts a day in the channel, made from the app's own words, in English.

A cron in the hour before books the post for the exact time (post_worker.py), and later crons post it
if that failed (/channel-posts/run); a post goes out once per slot (CHANNEL_POST_HOURS,
UTC hours, default 23,2,5,8,11 = 08:00, 11:00, 14:00, 17:00 and 20:00 in Japan). See plan():
word cards, the kanji of the day at 11:00 (how to write it, stroke by stroke, in lesson order), a fill-in-the-blank at 14:00, a phrase at 17:00,
three words of a topic at 20:00 (Sundays: the week's words). Readers live all over the world,
so no post says or looks like a time of day. Word and phrase posts get a voice message;
quiz polls are ready but off (CHANNEL_POST_QUIZ=1 puts one at 17:00).
Words come from all levels (mostly N5 and N4) and aren't repeated until all have been posted.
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

# No posts for slots in this window (UTC): the owner's pause, Dec 24 to Sat Dec 26 08:00 in Japan, when they start again.
PAUSE = (dt.datetime(2026, 12, 24, 9, tzinfo=dt.timezone.utc), dt.datetime(2026, 12, 25, 23, tzinfo=dt.timezone.utc))
LATE = 2 * 3600                     # a run up to 2 hours after a slot still posts it
LEVELS = (("N5", 0.30), ("N4", 0.25), ("N3", 0.20), ("N2", 0.15), ("N1", 0.10))   # every level, more of the early ones
BY_ID = {w["id"]: w for w in vocab.WORDS}
DATA = os.path.join(os.path.dirname(__file__), "data")
AUDIO = os.path.join(DATA, "audio")                  # tools/build_voices_zonos.py --what words: the word, then its example
# The clips aren't deployed with the server (too many): it fetches them from the public repo when it posts.
AUDIO_URL = os.getenv("CHANNEL_AUDIO_URL", "https://raw.githubusercontent.com/WazirAhmadMatin/nihongo-app/main/backend/data/audio/")
_kanji: dict | None = None


def clip_bytes(word_id: str, folder: str | None = None, url: str | None = None) -> bytes | None:
    """The spoken clip: from disk when it's there, otherwise from the repo."""
    folder, url = folder or AUDIO, url or AUDIO_URL
    path = os.path.join(folder, f"{word_id}.ogg")
    if os.path.exists(path):
        with open(path, "rb") as f:
            return f.read()
    if not voices_of(word_id, folder):
        return None                                  # never recorded
    import urllib.request
    try:
        with urllib.request.urlopen(url + f"{word_id}.ogg", timeout=8) as r:
            return r.read()
    except Exception:
        return None


def voices_of(word_id: str, folder: str | None = None) -> list[str]:
    """Who speaks in a clip (voices.json beside the clips, written by the voice builders)."""
    import json
    try:
        with open(os.path.join(folder or AUDIO, "voices.json"), encoding="utf-8") as f:
            return json.load(f).get(word_id, [])
    except (OSError, ValueError):
        return []


PHRASE_AUDIO = os.path.join(DATA, "phrase_audio")    # tools/build_voices_zonos.py --what phrases
PHRASE_AUDIO_URL = AUDIO_URL.replace("/audio/", "/phrase_audio/")


def phrases() -> list[dict]:
    """Phrases ready to post (data/phrases.json, status ok)."""
    import json
    try:
        with open(os.path.join(DATA, "phrases.json"), encoding="utf-8") as f:
            return [p for p in json.load(f) if p.get("status") == "ok"]
    except (OSError, ValueError):
        return []


def pick_phrase() -> dict | None:
    """The next phrase not posted yet, in order, taking turns between everyday expressions and the rest
    (grammar, slang, set phrases); when all have been posted, start again."""
    ready = phrases()
    if not ready:
        return None
    with userdb.conn() as c:
        used = {r["key"][11:] for r in c.execute(
            "SELECT key FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanphrase:%",)).fetchall()}
        fresh = [p for p in ready if p["id"] not in used]
        if not fresh:
            c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanphrase:%",))
            fresh = ready
        everyday = [p for p in fresh if p["category"] == "everyday"]
        rest = [p for p in fresh if p["category"] != "everyday"]
        turn = (everyday, rest) if (len(ready) - len(fresh)) % 2 == 0 else (rest, everyday)
        p = (turn[0] or turn[1])[0]
        c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) ON CONFLICT(user_id, key) DO NOTHING",
                  (f"chanphrase:{p['id']}",))
    return p


def phrase_caption(p: dict) -> str:
    e = html.escape
    kind = {"grammar": "Grammar", "slang": "Slang"}.get(p.get("source"), "Everyday")
    lines = [f"💬 <b>{e(p['phrase'])}</b>  {e(p['meaning'])}", f"<i>{e(p.get('when') or '')}</i>", ""]
    forms = [(n, p["register"].get(k)) for n, k in (("Casual", "casual"), ("Polite", "polite"), ("Very polite", "very_polite"))]
    lines += [f"• {n}: {e(v)}" for n, v in forms if v]
    if p.get("kansai"):                              # the same thing in the dialect of Osaka, Kyoto and Kobe
        lines += ["", f"🐙 In Kansai (Osaka dialect): <b>{e(p['kansai']['say'])}</b>", e(p["kansai"]["note"])]
    if p.get("warning"):
        lines += ["", f"⚠️ {e(p['warning'])}"]
    return "\n".join(lines + ["", _tags(p["level"], kind, "Phrase")])


def kanji_data() -> dict:
    """tools/build_kanji.py, from KANJIDIC (EDRDG, CC BY-SA 4.0)."""
    global _kanji
    if _kanji is None:
        import json
        with open(os.path.join(DATA, "kanji.json"), encoding="utf-8") as f:
            _kanji = json.load(f)
    return _kanji


# The kanji pictures' stroke paths: the app's own files (frontend/public/kanji, from KanjiVG), fetched when posting
STROKES_URL = os.getenv("CHANNEL_STROKES_URL",
                        "https://raw.githubusercontent.com/WazirAhmadMatin/nihongo-app/main/frontend/public/kanji/")


def kanji_strokes(hex_: str) -> dict | None:
    import json
    import urllib.request
    local = os.path.join(os.path.dirname(__file__), "..", "frontend", "public", "kanji", f"{hex_}.json")
    try:
        if os.path.exists(local):
            with open(local, encoding="utf-8") as f:
                return json.load(f)
        with urllib.request.urlopen(STROKES_URL + f"{hex_}.json", timeout=8) as r:
            return json.loads(r.read())
    except Exception:
        return None                                  # the picture then shows the kanji without the steps


def next_kanji() -> tuple[str, int]:
    """The kanji of the day: one after another in the app's lesson order, from the first lesson."""
    import kanji
    with userdb.conn() as c:
        n = c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'chankanji:n', 1) "
                      "ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value + 1 RETURNING value").fetchone()["value"]
    return kanji.ORDER[(n - 1) % len(kanji.ORDER)], n


def kanji_day_info(ch: str) -> dict:
    import kanji
    k = kanji.info(ch)
    ok = [w for w in k["words"] if not w.get("custom") and len(w["kanji"]) <= 6 and w.get("english")]
    k["words"] = ok[:3]
    return k


def kanji_day_caption(k: dict, n: int) -> str:
    e = html.escape
    lines = [f"🖌 <b>Kanji of the day · {e(k['kanji'])}</b>  {e(k['kw'])}", ""]
    if k["on"]:
        lines.append(f"on: {e('・'.join(k['on']))}")
    kun = list(dict.fromkeys(r.replace('.', '').strip('-') for r in k["kun"]))
    if kun:
        lines.append(f"kun: {e('・'.join(kun))}")
    lines.append(f"{k['strokes']} strokes · {'JLPT ' + k['level'] if k['level'] != 'Other' else 'beyond the JLPT lists'}")
    if k["words"]:
        lines += [""] + [f"• <b>{e(w['kanji'])}</b>【{e(w['reading'])}】 {e(w['english'].split(';')[0])}" for w in k["words"]]
    lines += ["", f"💡 {e(k['story'])}", "", "Trace it with your finger in the app, stroke by stroke. ✍️", "",
              _tags(k["level"] if k["level"] != "Other" else "", "Kanji", "KanjiOfTheDay"),
              "<i>Readings: KANJIDIC (EDRDG, CC BY-SA 4.0) · Strokes: KanjiVG (CC BY-SA 3.0)</i>"]
    return "\n".join(lines)


def hours() -> list[int]:
    raw = os.getenv("CHANNEL_POST_HOURS", "2,5,8,11,23")
    return sorted({int(h) % 24 for h in raw.split(",") if h.strip().isdigit()})


def target() -> str:
    return os.getenv("CHANNEL_POST_TO", "").strip() or channel.channel()


def due_slot(now: dt.datetime) -> tuple[str, int, dt.datetime] | None:
    """(slot key, slot number, slot time) for the latest slot not more than LATE ago, else None."""
    hs = hours()
    for day in (now.date(), now.date() - dt.timedelta(days=1)):
        for i, h in reversed(list(enumerate(hs))):
            at = dt.datetime(day.year, day.month, day.day, h, tzinfo=dt.timezone.utc)
            if at <= now:
                if (now - at).total_seconds() <= LATE:
                    return f"{day.isoformat()}@{h:02d}", day.toordinal() * len(hs) + i, at
                return None
    return None


def next_slot(now: dt.datetime) -> tuple[str, dt.datetime] | None:
    """(slot key, slot time) of the slot that begins within the next hour, else None."""
    for day in (now.date(), now.date() + dt.timedelta(days=1)):
        for h in hours():
            at = dt.datetime(day.year, day.month, day.day, h, tzinfo=dt.timezone.utc)
            if 0 < (at - now).total_seconds() <= 3600:
                return f"{day.isoformat()}@{h:02d}", at
    return None


def paused(at: dt.datetime) -> bool:
    return PAUSE[0] <= at < PAUSE[1]


def _claim(key: str) -> bool:
    """True once per key, even if two runs overlap."""
    with userdb.conn() as c:
        return bool(c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, 1) "
                              "ON CONFLICT(user_id, key) DO NOTHING RETURNING key", (key,)).fetchone())


def _unclaim(key: str) -> None:
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key=?", (key,))


def _pool(level: str, pred=None) -> list[dict]:
    return [w for w in vocab.filter_words(level)
            if w.get("example_jp") and len(w["english"]) <= 60 and not w.get("custom")
            and all(ord(ch) < 0x2E80 for ch in w["english"] + (w.get("example_en") or ""))   # English lines in English
            and (pred is None or pred(w))]


def _today() -> int:
    return dt.datetime.now(dt.timezone.utc).date().toordinal()


def pick_word(rng=random, pred=None, level: str | None = None) -> dict | None:
    """A word not posted yet (mostly N5); its posting day is kept for the weekly review."""
    level = level or rng.choices([lv for lv, _ in LEVELS], [p for _, p in LEVELS])[0]
    pool = _pool(level, pred)
    if not pool:
        return None
    with userdb.conn() as c:
        used = {r["key"][9:] for r in c.execute(
            "SELECT key FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanword:%",)).fetchall()}
    fresh = [w for w in pool if w["id"] not in used]
    if not fresh:
        if pred is not None:
            return None                              # the caller tries something else
        with userdb.conn() as c:                     # every word posted: start the round again
            c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanword:%",))
        fresh = pool
    w = rng.choice(fresh)
    with userdb.conn() as c:
        c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, ?, ?) "
                  "ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value", (f"chanword:{w['id']}", _today()))
    return w


def week_words() -> list[dict]:
    """Words posted in the last 7 days, newest first."""
    with userdb.conn() as c:
        rows = c.execute("SELECT key, value FROM counters WHERE user_id=-1 AND key LIKE ? AND value >= ? "
                         "ORDER BY value DESC", ("chanword:%", _today() - 6)).fetchall()
    return [BY_ID[r["key"][9:]] for r in rows if r["key"][9:] in BY_ID]


def next_number() -> int:
    with userdb.conn() as c:
        return c.execute("INSERT INTO counters(user_id, key, value) VALUES (-1, 'chanposts:n', 1) "
                         "ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value + 1 RETURNING value").fetchone()["value"]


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


def plan(at: dt.datetime, n: int = 0) -> tuple[str, str]:
    """(kind, look) for a slot. In Japan time: 17:00 a phrase, 14:00 fill in the blank, 20:00 three words of a topic
    (Sundays: the week's words); the rest one word. Always the day look: readers live in every time zone,
    so no post says (or looks like) morning or night."""
    jst = at.astimezone(dt.timezone(dt.timedelta(hours=9)))
    look = "day"
    if jst.hour == 20:
        return ("week" if jst.weekday() == 6 else "trio"), look
    if jst.hour == 14:
        return "blank", look
    if jst.hour == 11:
        return "kanji", look
    if jst.hour == 17:
        return ("quiz" if os.getenv("CHANNEL_POST_QUIZ", "") == "1" else "phrase"), look
    return "word", look


def _tags(*tags) -> str:
    return " ".join("#" + t.replace(" ", "_").replace("&", "and") for t in tags if t)


def kanji_caption(w: dict, parts) -> str:
    e = html.escape
    names = " · ".join(f"{k} {e((v['m'] or ['?'])[0].lower())}" for k, v in parts)
    return (f"🈶 <b>The kanji in {e(_head(w))}</b>\n💬 {e(w['english'])}\n{names}\n\n"
            f"{_tags(w['level'], 'Kanji')}\n<i>Kanji data: KANJIDIC, EDRDG (CC BY-SA 4.0)</i>")


def blank_caption(w: dict, letter: str) -> str:
    e = html.escape
    return (f"✏️ <b>Fill in the blank</b>\n\nAnswer: <tg-spoiler>{letter} · {e(_head(w))}  {e(w['english'])}</tg-spoiler>"
            f"\n\n{e(w['example_jp'])}\n{e(w['example_en'])}\n\n{_tags(w['level'], 'FillInTheBlank')}")


def trio_caption(words: list[dict]) -> str:
    e = html.escape
    lines = [f"🐾 <b>3 words · {e(words[0].get('topic_en') or '')}</b>", ""]
    lines += [f"{i}. <b>{e(_head(w))}</b>  {e(w['english'])}" for i, w in enumerate(words, 1)]
    return "\n".join(lines + ["", _tags(words[0]["level"], words[0].get("topic_en"))])


def week_caption(words: list[dict]) -> str:
    e = html.escape
    lines = ["🗓 <b>This week's words</b>", ""] + [f"• <b>{e(_head(w))}</b>  {e(w['english'])}" for w in words[:8]]
    return "\n".join(lines + ["", "How many do you remember? 🐾", _tags("WeeklyReview")])


async def opens_app(bot) -> bool:
    """Whether t.me/<bot>?startapp= links work: Telegram says if the bot has a main Mini App"""
    try:
        return bool(getattr(await bot.get_me(), "has_main_web_app", False))
    except Exception:
        return False


async def post(bot, kind: str = "word", look: str = "day") -> str:
    """Post one picture now; returns what was posted (word ids)."""
    from telegram import InlineKeyboardButton, InlineKeyboardMarkup
    from telegram.constants import ParseMode
    import postcard
    me = bot.username or (await bot.get_me()).username
    direct = await opens_app(bot)

    def learn(item: str = "channel"):
        """Straight into the app, on the page of the word or kanji in the post; through the bot's chat
        while the bot has no main Mini App (@BotFather, Bot Settings, Configure Mini App)."""
        url = f"https://t.me/{me}?startapp={item}" if direct else f"https://t.me/{me}?start={item}"
        return InlineKeyboardMarkup([[InlineKeyboardButton("🐱 Open in the app", url=url)]])

    async def photo(make, text, fallback, speak=None, phrase=None, item="channel"):
        try:
            msg = await bot.send_photo(target(), make(), caption=text, parse_mode=ParseMode.HTML,
                                       reply_markup=learn(item))
        except Exception as e:                       # the picture failed: the text still goes out
            if "rights" in str(e).lower() or "chat not found" in str(e).lower():
                raise
            msg = await bot.send_message(target(), fallback, parse_mode=ParseMode.HTML, reply_markup=learn(item))
        sound = clip_bytes(speak["id"]) if speak else clip_bytes(phrase["id"], PHRASE_AUDIO, PHRASE_AUDIO_URL) if phrase else None
        speak = speak or (phrase and {"id": phrase["id"], "kanji": phrase["phrase"], "reading": phrase["reading"]})
        if sound:                                    # listen: the word, then the example
            try:
                credit = " / ".join(v if ":" in v else f"VOICEVOX:{v}"
                                    for v in voices_of(speak["id"], PHRASE_AUDIO if phrase else None))
                cap = f"🔊 {html.escape(_head(speak))}" + (f"\n<i>{html.escape(credit)}</i>" if credit else "")
                await bot.send_voice(target(), sound, caption=cap, parse_mode=ParseMode.HTML,
                                     reply_to_message_id=getattr(msg, "message_id", None), disable_notification=True)
            except Exception:
                pass                                 # the picture is the post; the sound is a bonus

    if kind == "week":
        words = week_words()
        if len(words) >= 4:
            await photo(lambda: postcard.render_week(words, me, theme=look), week_caption(words), week_caption(words))
            return ",".join(w["id"] for w in words[:8])
        kind = "trio"
    if kind == "trio":
        first = pick_word()
        if first:
            more = [pick_word(pred=lambda x, f=first: x.get("topic_no") == f.get("topic_no"), level=first["level"])
                    for _ in range(2)]
            words = [first] + [m for m in more if m]
            if len(words) == 3:
                n = next_number()
                await photo(lambda: postcard.render_trio(words, me, theme=look, number=n), trio_caption(words),
                            trio_caption(words))
                return ",".join(w["id"] for w in words)
        kind = "word" if not first else "word_given"
        if first:
            w = first
    if kind == "kanji":                              # the kanji of the day: how to write it
        ch, n = next_kanji()
        k = kanji_day_info(ch)
        strokes = kanji_strokes(k["hex"])
        cap = kanji_day_caption(k, n)
        await photo(lambda: postcard.render_kanji_day(k, strokes, me, theme=look, number=n), cap, cap,
                    item=f"k_{ord(ch):x}")
        return ch
    if kind == "blank":
        w = pick_word(pred=lambda x: bool(x.get("example_target")) and x["example_target"] in x["example_jp"]
                      and x["example_target"] != x["example_jp"])
        if w:
            details = make_choice_details(w, "cloze", lang="en")
            letter = "ABCD"[next(i for i, d in enumerate(details) if d["correct"])]
            n = next_number()
            await photo(lambda: postcard.render_blank(w, [d["text"] for d in details], me, theme=look, number=n),
                        blank_caption(w, letter), blank_caption(w, letter))
            return w["id"]
        kind = "word"
    if kind == "phrase":
        p = pick_phrase()
        if p:
            n = next_number()
            await photo(lambda: postcard.render_phrase(p, me, theme=look, number=n), phrase_caption(p),
                        phrase_caption(p), phrase=p)
            return p["id"]
        kind = "word"
    if kind == "quiz":
        w = pick_word()
        q = quiz_post(w)
        await bot.send_poll(target(), q["question"], q["options"], type="quiz", correct_option_ids=[q["correct"]],
                            is_anonymous=True, explanation=q["explanation"], reply_markup=learn())
        return w["id"]
    if kind != "word_given":
        w = pick_word()
    n = next_number()
    await photo(lambda: postcard.render(w, me, theme=look, number=n), caption(w), word_post(w), speak=w,
                item=f"w_{w['id']}")
    return w["id"]


async def run(bot, now: dt.datetime | None = None) -> dict | None:
    """Called at the slot by the queue, then by the crons (and the 30-minute run): posts when a slot is due and not posted yet."""
    if not target():
        return None
    slot = due_slot(now or dt.datetime.now(dt.timezone.utc))
    if not slot or paused(slot[2]) or not _claim(f"chanpost:{slot[0]}"):
        return None
    kind, look = plan(slot[2], slot[1])
    try:
        ref = await post(bot, kind, look)
        try:
            import channel
            channel.log_post(kind, ref)              # for the join screen's live previews
        except Exception:
            pass
        return {"slot": slot[0], "kind": kind, "look": look, "word": ref}
    except Exception:
        _unclaim(f"chanpost:{slot[0]}")              # try again at the next run
        raise
