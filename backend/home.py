"""The Today screen and the first-run setup.

summary()   what Home shows above the plan: words you know, kanji you can read, the words
            that live in the town picture, and the word of the day (the cat tutor's word).
onboard()   the first-run answers: goal (kana or a JLPT level), exam date, minutes a day,
            reminder time. The goal is stored as a counter; the rest are ordinary settings.
estimate()  "N5 in 4 months": words between here and the goal at the chosen pace.
promise()   the first week's promise: "read all of hiragana" or "know 50 words" in 7 days,
            with where the learner is (Home shows it for the first 7 days).
"""
import hashlib
import math
import random
from datetime import date

import quizlib
import userdb
import vocab
from userdb import conn

GOALS = ("kana", "N5", "N4", "N3", "N2", "N1")
GOAL_CODE = {g: i + 1 for i, g in enumerate(GOALS)}            # kana=1, N5=2 … N1=6 (0 = not set)
MINUTES = (5, 10, 15, 20, 30)
KANA_MONTHS = 0.5                                              # the alphabet course: about two weeks
TOWN_WORDS = 6
FIRST_WORD = "N5-0603"                                         # ねこ (猫), the first-run word
FIRST_WORDS = (FIRST_WORD, "N5-0601", "N5-0037")               # ねこ 猫, いぬ 犬, みず 水: the first mini lesson
PROMISE_DAYS = 7
KANJI_CARDS = "SELECT COUNT(*) FROM cards WHERE user_id=? AND kind='kanji'"
INDEX = {w["id"]: i for i, w in enumerate(vocab.WORDS)}


def _counter(c, uid: int, key: str) -> int:
    return int(userdb.counters(c, uid).get(key, 0))


def _set(c, uid: int, key: str, value: int) -> None:
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, key, int(value)))


def goal_of(uid: int) -> str | None:
    with conn() as c:
        code = _counter(c, uid, "goal")
    return GOALS[code - 1] if 1 <= code <= len(GOALS) else None


def minutes_of(new_per_day: int) -> int:
    """The dial shows minutes; a new word is about a minute with its reviews."""
    return min(MINUTES, key=lambda m: abs(m - (new_per_day or 10)))


def estimate(goal: str | None, per_day: int, known: int = 0) -> dict:
    """Months until the goal's words are all met, at per_day new words a day."""
    goal = goal or "N5"
    target = "N5" if goal == "kana" else goal
    ladder = vocab.LEVELS[:vocab.LEVELS.index(target) + 1]
    words = sum(1 for w in vocab.WORDS if w["level"] in ladder) - known
    days = max(0, words) / max(1, per_day or 10)
    months = days / 30 + (KANA_MONTHS if goal == "kana" else 0)
    return {"goal": target, "months": max(1, math.ceil(months)), "words": max(0, words)}


def needs_onboarding(uid: int) -> bool:
    """New people only: no goal yet and nothing studied (people from before the redesign skip it)."""
    with conn() as c:
        if _counter(c, uid, "goal") or _counter(c, uid, "onboarded"):
            return False
        return not c.execute(f"SELECT 1 FROM cards WHERE user_id=? AND {userdb.WORD_CARDS} LIMIT 1", (uid,)).fetchone()


def onboard(uid: int, goal: str, minutes: int, reminder: str | None, exam_date: str | None,
            first: dict | None = None, tz: str | None = None) -> dict:
    """`first`: the mini lesson's check, {word_id: answered right}. Right ones count as known words
    (graded Good, back tomorrow); missed ones wait in the first review."""
    if goal not in GOALS:
        raise ValueError("goal")
    minutes = min(MINUTES, key=lambda m: abs(m - int(minutes)))
    values = {"new_per_day": minutes, "exam_date": exam_date or None}
    if reminder:
        values.update(reminder_time=reminder, notify=True)
    # before anything is studied; later the zone moves with care (follow_zone)
    if tz and userdb._valid_tz(tz) and needs_onboarding(uid):
        values["tz"] = tz
    user = userdb.update_settings(uid, **values)
    import kana                                         # kana goal: the alphabet course comes first
    kana.choose(uid, "yes" if goal == "kana" else "no")
    with conn() as c:
        _set(c, uid, "goal", GOAL_CODE[goal])
        _set(c, uid, "onboarded", 1)
        _set(c, uid, "onboard_day", userdb.today(user).toordinal())     # the 7-day promise starts today
    first = {k: bool(v) for k, v in (first or {}).items() if k in FIRST_WORDS}
    for wid in FIRST_WORDS if first else (FIRST_WORD,):
        if first.get(wid):
            userdb.grade(uid, wid, 2)                   # learned in the mini lesson: a known word already
        else:
            userdb.add_card(uid, wid)                   # waits in the first review
    return {"ok": True, "user": user, "estimate": estimate(goal, minutes)}


def _pick(uid: int, day: date, level: str) -> dict:
    """The word of the day: same all day for one person (kept once picked), new to them if possible,
    with an example sentence."""
    key = f"wotd_word:{day.isoformat()}"
    with conn() as c:
        kept = _counter(c, uid, key)
        if kept:
            return vocab.WORDS[kept - 1]
        have = {r[0] for r in c.execute(userdb.CARD_IDS, (uid,))}
    pool = [w for w in vocab.WORDS if w["level"] == level and w.get("example_jp")
            and "〜" not in w["kanji"] and "~" not in w["kanji"] and w.get("pos") not in ("suffix", "prefix")]
    fresh = [w for w in pool if w["id"] not in have] or pool
    h = int(hashlib.sha1(f"{uid}:{day.isoformat()}".encode()).hexdigest(), 16)
    w = fresh[h % len(fresh)]
    with conn() as c:
        _set(c, uid, key, INDEX[w["id"]] + 1)
    return w


def _others(w: dict, seed: int, n: int = 2) -> list[dict]:
    """Two other words of the same level and kind, for the tutor's little questions."""
    pool = [x for x in vocab.WORDS if x["level"] == w["level"] and x["id"] != w["id"] and x.get("pos") == w.get("pos")
            and x["english"] != w["english"] and x["reading"] != w["reading"] and "〜" not in x["kanji"]
            and not quizlib.shares_sense(x, w)
            and (x["english"].isdigit() == w["english"].isdigit())]
    pool = pool or [x for x in vocab.WORDS if x["level"] == w["level"] and x["id"] != w["id"]]
    rng = random.Random(seed)
    return rng.sample(pool, min(n, len(pool)))


def word_of_day(uid: int, user: dict) -> dict:
    day = userdb.today(user)
    w = _pick(uid, day, user.get("level") or "N5")
    with conn() as c:
        done = bool(_counter(c, uid, f"wotd:{day.isoformat()}"))
    seed = int(hashlib.sha1(f"{uid}:{day.isoformat()}:q".encode()).hexdigest(), 16)
    others = _others(w, seed)
    return {**vocab.public(w), "done": done,
            "others": [{k: o.get(k) or "" for k in ("id", "kanji", "reading", "english", "persian")} for o in others]}


def word_done(uid: int, user: dict) -> dict:
    """The tutor chat about today's word is finished: the word joins the reviews."""
    day = userdb.today(user)
    w = _pick(uid, day, user.get("level") or "N5")
    userdb.add_card(uid, w["id"])
    with conn() as c:
        _set(c, uid, f"wotd:{day.isoformat()}", 1)
    return {"ok": True, "word_id": w["id"]}


def town_read(uid: int) -> tuple:
    return (f"""SELECT word_id, MAX(ts) AS t FROM reviews WHERE user_id=? AND correct=1 AND {userdb.WORD_ANSWERS}
                GROUP BY word_id ORDER BY t DESC LIMIT ?""", (uid, TOWN_WORDS * 3))


def town(uid: int) -> list[dict]:
    """The last words you got right: they appear as signs in the town picture."""
    with conn() as c:
        rows = c.execute(*town_read(uid)).fetchall()
    out = []
    for r in rows:
        w = vocab.BY_ID.get(r[0])
        if w and len(w["kanji"]) <= 4 and "〜" not in w["kanji"]:      # short words fit on a sign
            out.append({"id": w["id"], "kanji": w["kanji"], "reading": w["reading"],
                        "english": w["english"], "persian": w.get("persian") or ""})
        if len(out) == TOWN_WORDS:
            break
    return out


def promise(uid: int, user: dict, goal: str | None, known: int) -> dict | None:
    """The first week's promise and how far along it is; None before onboarding or after 7 days."""
    with conn() as c:
        start = _counter(c, uid, "onboard_day")
    if not start:
        return None
    day = userdb.today(user).toordinal() - start + 1
    if not 1 <= day <= PROMISE_DAYS:
        return None
    if goal == "kana":
        import kana
        st = kana.status(uid)
        hira = [L for L in kana.LESSONS if L["script"] == "h"]
        have = len(hira) if st["hira"] else min(st["done"], len(hira))
        return {"kind": "kana", "day": day, "days": PROMISE_DAYS, "have": have, "need": len(hira)}
    need = max(25, min(100, (user.get("new_per_day") or 10) * 5))
    return {"kind": "words", "day": day, "days": PROMISE_DAYS, "have": min(known, need), "need": need}


def reads(uid: int, user: dict) -> list:
    """What summary() asks the database, to fetch in one trip (userdb.fetch_ahead)"""
    return [town_read(uid), (KANJI_CARDS, (uid,)), (userdb.LATEST_ANSWERS, (uid,)), (userdb.CARD_IDS, (uid,))]


def summary(uid: int, user: dict) -> dict:
    with conn() as c:
        known = sum(userdb.known_per_level(c, uid).values())
        kanji_read = c.execute(KANJI_CARDS, (uid,)).fetchone()[0]
    goal = goal_of(uid)
    per_day = user.get("new_per_day") or 10
    return {"known": known, "kanji": kanji_read, "town": town(uid), "word": word_of_day(uid, user),
            "goal": goal, "minutes": minutes_of(per_day), "estimate": estimate(goal, per_day, known),
            "onboard": needs_onboarding(uid), "promise": promise(uid, user, goal, known)}


def follow_zone(uid: int, tz: str) -> bool:
    """Move someone's day and reminders to their phone's time zone. Only at a moment that can't cost a streak day:
    when it's the same date in both zones, or when no day is left out or lived twice by the change."""
    user = userdb.get_user(uid)
    if not user or tz == user["tz"] or not userdb._valid_tz(tz):
        return False
    old, new = userdb.today(user), userdb.today({**user, "tz": tz})
    if new != old:
        with conn() as c:
            days, saved = userdb.study_days(c, uid)
        done = old in days or old in saved
        # to a date behind: not once today's is studied (it would be a day in the future);
        # to a date ahead: only once today's is studied (it would become a missed yesterday)
        if done if new < old else not done and days:
            return False
    userdb.update_settings(uid, tz=tz)
    return True
