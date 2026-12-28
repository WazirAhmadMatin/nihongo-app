"""
The Kanji section: lessons of 5 kanji, spaced reviews, mastery, and kanji quizzes
(on'yomi, kun'yomi, words, meaning and parts, strokes, and JLPT-style questions).

Data: data/kanji_learn.json (tools/build_kanji_learn.py) + data/kanji.json and
data/kanji_readings.json (KANJIDIC, EDRDG, CC BY-SA 4.0). Stroke paths are static files
in the frontend (KanjiVG, CC BY-SA 3.0).

Progress lives in the shared review cards (userdb `cards`, ids like K:日, see items.py) and counters:
  kanji_plan (600 or 700) · kanji_start (day the plan started, as an ordinal)
  kanji_lessons:<day> (lessons done that day) · kanji_test:<scope> (best level-test score in %)

Reviews are part of the one review deck (deck.py) and follow its schedule (userdb.schedule): all
checks right counts as Good, a miss as Again. A kanji is *mastered* when a review with all checks
(meaning, reading in a word, a word, and writing it), 21 days or more after its lesson, sends it 21 days
away or more, and *locked in* when a later one sends it 60 days or more. A miss takes both back.
"""
import json, os, random, re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import items
import quizlib
import readings
import userdb
import vocab
from userdb import conn

HERE = os.path.dirname(os.path.abspath(__file__))
_D = json.load(open(os.path.join(HERE, "data", "kanji_learn.json"), encoding="utf-8"))
K: dict = _D["kanji"]
ORDER: list = _D["order"]
POS = {ch: i for i, ch in enumerate(ORDER)}
# kanji → [[word id, "on" | "kun" | "", base reading]]; a word respelled since (臆病 for 憶病) no longer has the kanji
WORDS_OF: dict = {ch: [x for x in ws if x[0] in vocab.BY_ID and ch in vocab.BY_ID[x[0]]["kanji"]] for ch, ws in _D["words"].items()}
# the book units at the start of the order, as [unit, first index, count] (the journey on the kanji map)
UNITS: list = []
for _i, _ch in enumerate(ORDER):
    _u = K[_ch].get("unit")
    if not _u:
        break
    if UNITS and UNITS[-1][0] == _u:
        UNITS[-1][2] += 1
    else:
        UNITS.append([_u, _i, 1])
SPELLED: dict = {}                                       # how a word is written → the words
for _w in vocab.WORDS:
    SPELLED.setdefault(_w["kanji"], []).append(_w)
PART_NAMES: dict = _D["part_names"]
DIC = json.load(open(os.path.join(HERE, "data", "kanji.json"), encoding="utf-8"))

LEVELS = ["N5", "N4", "N3", "N2", "N1", "Other"]
MASTER_DAYS, LOCK_DAYS = userdb.MASTERED_DAYS, 60   # a review that sends it this far: mastered, locked in
LESSON_SIZE = 5
BACKLOG = 50                                        # more reviews waiting than this: no new lesson
PLANS = {600: {"lessons_week": 6, "minutes": 10}, 700: {"lessons_week": 7, "minutes": 15}}
LESSON_WEEKS = 21                                   # new kanji in 21 weeks, then 5 weeks of reviews
MAX_LESSONS_DAY = 2
KATA = lambda s: "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in s)
HIRA = readings.HIRA


def hex_of(ch: str) -> str:
    return f"{ord(ch):05x}"


def _today(uid):
    return userdb.today(userdb.get_user(uid) or userdb.ensure_user(uid))


def _counter(c, uid, key, default=0):
    return userdb.counters(c, uid).get(key, default)


def _set(c, uid, key, value):
    c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                 ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, key, int(value)))


CARDS = "SELECT * FROM cards WHERE user_id=? AND kind='kanji'"


def _cards(c, uid) -> dict:
    """{kanji: its review card} for every kanji learned"""
    return {items.text_of(r["word_id"]): userdb._card_dict(r) for r in c.execute(
        CARDS, (uid,))}


def _study(c, uid, day: date, n: int, correct: int):
    """Kanji work counts for the day's activity, so it keeps the streak going."""
    c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,?,?,0)
                 ON CONFLICT(user_id, day) DO UPDATE SET reviews=activity.reviews+excluded.reviews,
                 correct=activity.correct+excluded.correct""", (uid, day.isoformat(), n, correct))


# ── What one kanji looks like to the app ───────────────────────────────────────
def _word_brief(w: dict) -> dict:
    return {k: w.get(k) for k in ("id", "kanji", "reading", "english", "persian", "level")}


def words_of(ch: str) -> list[dict]:
    out = []
    for wid, kind, base in WORDS_OF.get(ch, []):
        w = vocab.BY_ID.get(wid)
        if w:
            out.append({**_word_brief(w), "kind": kind, "base": base})
    return out


def _readings(ch):
    d = DIC.get(ch, {})
    on = [KATA(x) for x in d.get("on", [])]
    kun = d.get("kun", [])
    return on, kun


def part_list(ch: str) -> list[dict]:
    out = []
    for p, orig in K[ch]["parts"]:
        src = K.get(p) or K.get(orig)
        name = PART_NAMES.get(p) or PART_NAMES.get(orig)
        out.append({"part": p, "original": orig, "kanji": p if p in K else (orig if orig in K else None),
                    "en": src["kw"] if src else (name or {}).get("en"), "fa": src["fa"] if src else (name or {}).get("fa")})
    return out


def info(ch: str, full: bool = True) -> dict:
    d = K[ch]
    on, kun = _readings(ch)
    out = {"kanji": ch, "hex": hex_of(ch), "kw": d["kw"], "fa": d["fa"], "story": d["story"], "level": d["lv"],
           "strokes": d["s"], "on": on, "kun": kun, "parts": part_list(ch), "draft": d["draft"],
           "order": POS[ch] + 1, "unit": d.get("unit")}
    if full:
        ws = words_of(ch)
        lv = {l: i for i, l in enumerate(vocab.LEVELS)}
        ws.sort(key=lambda w: (lv.get(w["level"], 9), len(w["kanji"])))
        out["words"] = ws
        out["like"] = [{"kanji": x, "kw": K[x]["kw"], "fa": K[x]["fa"]} for x in d.get("like", [])[:4]]
        groups = {}
        for w in ws:
            if w["kind"]:
                key = KATA(w["base"]) if w["kind"] == "on" else w["base"]
                groups.setdefault((w["kind"], key), []).append(w["id"])
        out["by_reading"] = [{"kind": k, "reading": r, "words": ids} for (k, r), ids in groups.items()]
    return out


def state_of(card: dict | None) -> str:
    if not card:
        return "new"
    if card.get("locked"):
        return "locked"
    if card.get("mastered"):
        return "mastered"
    return "learning"


def detail(uid: int, ch: str) -> dict:
    if ch not in K:
        raise KeyError(ch)
    out = info(ch)
    with conn() as c:
        card = userdb._card(c, uid, items.kanji_id(ch))
        ids = [w["id"] for w in out["words"]]
        states = userdb.word_states(c, uid, ids)          # the app's one "known" rule
        in_cards = set()
        if ids:
            q = ",".join("?" * len(ids))
            in_cards = {r[0] for r in c.execute(f"SELECT word_id FROM cards WHERE user_id=? AND word_id IN ({q})",
                                                (uid, *ids))}
    out["state"] = state_of(card)
    out["due"] = card["due"] if card else None
    out["known_words"] = sum(1 for st in states.values() if st == "known")
    for w in out["words"]:
        w["state"] = states.get(w["id"], "new")
        w["known"] = w["state"] == "known"
        w["in_cards"] = w["id"] in in_cards
    return out


def in_word(uid: int, text: str) -> list[dict]:
    """The kanji of a word that have a kanji page, each with this learner's state (for the word page)"""
    chars = list(dict.fromkeys(ch for ch in text or "" if ch in K))
    if not chars:
        return []
    with conn() as c:
        cards = _cards(c, uid)
    return [{"kanji": ch, "kw": K[ch]["kw"], "fa": K[ch]["fa"], "level": K[ch]["lv"],
             "state": state_of(cards.get(ch))} for ch in chars]


# ── Plan and overview ─────────────────────────────────────────────────────────
def set_plan(uid: int, plan: int) -> dict:
    if plan not in PLANS:
        raise ValueError("plan must be 600 or 700")
    day = _today(uid)
    with conn() as c:
        _set(c, uid, "kanji_plan", plan)
        if not _counter(c, uid, "kanji_start"):
            _set(c, uid, "kanji_start", day.toordinal())
    return overview(uid)


def _due_count(cards: dict, day: date) -> int:
    d = day.isoformat()
    return sum(1 for x in cards.values() if x["due"] <= d)


def _week(cards: dict, day: date, tz: str) -> dict:
    """The last 7 days: kanji learned and kanji reviewed on each day (from the cards' dates)."""
    days = [(day - timedelta(days=k)).isoformat() for k in range(6, -1, -1)]
    learned = {d: 0 for d in days}
    reviewed = {d: 0 for d in days}
    for x in cards.values():
        if x["added"] in learned:
            learned[x["added"]] += 1
        last = datetime.fromtimestamp(x["last_review"], ZoneInfo(tz)).date().isoformat() if x["last_review"] else None
        if last in reviewed and last != x["added"]:
            reviewed[last] += 1
    return {"days": [{"day": d, "learned": learned[d], "reviewed": reviewed[d]} for d in days],
            "learned": sum(learned.values()), "reviewed": sum(reviewed.values())}


def overview(uid: int) -> dict:
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    with conn() as c:
        cards = _cards(c, uid)
        plan = _counter(c, uid, "kanji_plan")
        start = _counter(c, uid, "kanji_start")
        lessons_today = _counter(c, uid, f"kanji_lessons:{day.isoformat()}")
        tests = {k.split(":", 1)[1]: v for k, v in userdb.counters(c, uid).items() if k.startswith("kanji_test:")}
    waiting = _due_count(cards, day)
    import deck                                             # it needs this module
    due = min(waiting, deck.queue(uid, limit=0)["kinds"].get("kanji", 0))      # in today's share of the deck
    learned = len(cards)
    mastered = sum(1 for x in cards.values() if x["mastered"])
    locked = sum(1 for x in cards.values() if x["locked"])
    pace = None
    if plan and start:
        days = max(0, day.toordinal() - start)
        expected = min(plan, round(plan * days / (LESSON_WEEKS * 7)))
        per_day = plan / (LESSON_WEEKS * 7)
        pace = {"day": days + 1, "expected": expected, "ahead_days": round((learned - expected) / per_day),
                "weeks_total": 26, "lesson_weeks": LESSON_WEEKS}
    blocked = "backlog" if waiting > BACKLOG else "today" if lessons_today >= MAX_LESSONS_DAY else None
    nxt = [ch for ch in ORDER if ch not in cards][:LESSON_SIZE]
    levels = []
    for lv in LEVELS:
        chars = [ch for ch in ORDER if K[ch]["lv"] == lv]
        levels.append({"level": lv, "total": len(chars), "learned": sum(1 for ch in chars if ch in cards),
                       "mastered": sum(1 for ch in chars if (cards.get(ch) or {}).get("mastered")),
                       "test": tests.get(lv)})
    states = "".join("0123"[["new", "learning", "mastered", "locked"].index(state_of(cards.get(ch)))] for ch in ORDER)
    milestone = (learned // 100) * 100
    return {"plan": plan or None, "plans": PLANS, "pace": pace, "learned": learned, "mastered": mastered,
            "locked": locked, "due": due, "waiting": waiting, "lessons_today": lessons_today, "lesson_blocked": blocked,
            "next": [{"kanji": ch, "kw": K[ch]["kw"], "fa": K[ch]["fa"], "unit": K[ch].get("unit")} for ch in nxt],
            "levels": levels, "order": "".join(ORDER), "states": states,
            "lv": "".join({"Other": "0"}.get(K[ch]["lv"], K[ch]["lv"][-1:]) for ch in ORDER), "total": len(ORDER),
            "milestone": milestone if milestone and tests.get(f"m{milestone}") is None else None,
            "milestones_passed": sorted(int(k[1:]) for k in tests if k[0] == "m" and k[1:].isdecimal() and tests[k] >= PASS_PCT),
            "tests": tests, "units": UNITS, "week": _week(cards, day, user.get("tz") or userdb.DEFAULT_TZ),
            # the sky chart's labels: meaning and strokes of every kanji met so far, and the next lesson's
            "sky": {ch: [K[ch]["kw"], K[ch]["fa"], K[ch].get("s") or 0] for ch in [*cards, *nxt] if ch in K}}


# ── Lessons ───────────────────────────────────────────────────────────────────
def lesson(uid: int) -> dict:
    o = overview(uid)
    if o["lesson_blocked"]:
        return {"blocked": o["lesson_blocked"], "due": o["waiting"], "kanji": []}
    chars = [x["kanji"] for x in o["next"]]
    new = [{**info(ch), "check": _q_meaning(ch, 3), "same": [x for x in chars if x != ch and same_meaning(ch, x)]} for ch in chars]
    return {"blocked": None, "kanji": new, "quiz": _lesson_quiz(chars)}


def finish_lesson(uid: int, chars: list[str]) -> dict:
    chars = [ch for ch in dict.fromkeys(chars) if ch in K][:LESSON_SIZE]
    if not chars:
        raise ValueError("no kanji")
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    added = 0
    with conn() as c:
        have = _cards(c, uid)
        if all(ch in have for ch in chars):               # sent again because the first answer got lost: already saved
            return {"added": sum(have[ch]["added"] == day.isoformat() for ch in chars), "overview": overview(uid)}
        if _counter(c, uid, f"kanji_lessons:{day.isoformat()}") >= MAX_LESSONS_DAY:
            raise PermissionError("today")
        for ch in chars:
            if ch not in have:                            # learned today: the first review is tomorrow
                userdb.save_card(c, uid, items.kanji_id(ch), {**userdb.schedule(None, 2), "interval": 1.0}, day + timedelta(days=1), day,
                                 reviewed=False)
                added += 1
        if added:
            c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,1)
                         ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""",
                      (uid, f"kanji_lessons:{day.isoformat()}"))
            if not _counter(c, uid, "kanji_start"):
                _set(c, uid, "kanji_start", day.toordinal())
            _study(c, uid, day, len(chars), len(chars))
    return {"added": added, "overview": overview(uid)}


# ── Reviews ───────────────────────────────────────────────────────────────────
def _within_reach(card: dict) -> str | None:
    """What this review can earn with writing: "mastered", "locked" or None. Mastered is for a review 21 days or
    more after the lesson (what the app tells learners), whatever the schedule says before that. Worked out as if
    on the card's day: the same answer when it is shown and when it is graded, even after midnight."""
    ahead = userdb.schedule(card, 2)["interval"]
    if not card["mastered"]:
        old = not card["added"] or (date.fromisoformat(card["due"]) - date.fromisoformat(card["added"])).days >= MASTER_DAYS
        return "mastered" if old and ahead >= MASTER_DAYS else None
    return "locked" if ahead >= LOCK_DAYS and not card["locked"] else None


def _asks_writing(ch: str, card: dict | None) -> bool:
    """Does this review also ask to write the kanji? The first one after a lesson or a miss, and the
    ones that would make it mastered or locked in."""
    if not K[ch]["has_strokes"]:
        return False
    return not card or card["reps"] <= 1 or bool(_within_reach(card))


def review_item(ch: str, card: dict | None) -> dict:
    """A kanji as a card of the review deck: its checks and what to show after them"""
    qs = [q for q in (_q_meaning(ch), _q_reading_word(ch), _q_word(ch)) if q]
    if _asks_writing(ch, card):
        qs.append({"type": "write", "kanji": ch, "hex": hex_of(ch), "kw": K[ch]["kw"], "fa": K[ch]["fa"]})
    return {"kanji": ch, "hex": hex_of(ch), "questions": [_enrich(x) for x in qs], "info": info(ch, full=False)}


def grade(uid: int, ch: str, results: dict) -> dict:
    """results: {"meaning": bool, "reading": bool, "word": bool, "write": bool} for the checks asked."""
    if ch not in K:
        raise KeyError(ch)
    item_id = items.kanji_id(ch)
    with conn() as c:
        card = userdb._card(c, uid, item_id)
    if not card:
        raise KeyError(ch)
    ok = bool(results) and all(bool(v) for v in results.values())
    wrote = bool(results.get("write"))
    if "write" not in results and _asks_writing(ch, card):
        ok = False                                        # this review needed the writing check
    marks, became = {"mastered": None, "locked": None}, None      # a miss: mastery has to be earned again
    if ok:
        marks = {k: card[k] for k in marks}
        became = _within_reach(card) if wrote else None
        if became:
            marks[became] = _today(uid).isoformat()
    res = userdb.grade(uid, item_id, 2 if ok else 0, marks)
    return {**res, "kanji": ch, "passed": ok, "became": became}


# ── Questions ─────────────────────────────────────────────────────────────────
PASS_PCT = 80


def _shuffle(right, wrong: list, n=4):
    wrong = [w for w in dict.fromkeys(wrong) if w and w != right][: n - 1]
    opts = wrong + [right]
    random.shuffle(opts)
    return opts, opts.index(right)


def _meanings(ch: str, field: str) -> set:
    text = re.sub(r"\([^)]*\)", "", K[ch][field])
    return {p.strip().lower() for p in re.split(r"[,،;؛/]", text)} - {""}


MEANINGS = {ch: (_meanings(ch, "kw"), _meanings(ch, "fa")) for ch in K}


def same_meaning(a: str, b: str) -> bool:
    """寒 and 冷 both mean "cold": next to each other in a question about meaning, both would be right.
    Judged in both languages, because a question carries both."""
    return any(x & y for x, y in zip(MEANINGS[a], MEANINGS[b]))


def _others(ch, n=8, meaning=False):
    """Kanji to mix in: look-alikes first, then neighbours in the lesson order.
    meaning: for a question about the meaning, so none that means the same."""
    like = [x for x in K[ch].get("like", []) if not (meaning and x in K and same_meaning(ch, x))]
    i = POS[ch]
    near = ORDER[max(0, i - 30): i + 30]
    near = [x for x in near if x != ch and x not in like and not (meaning and same_meaning(ch, x))]
    random.shuffle(near)
    return (like + near)[:n]


def _q_meaning(ch, n=4):
    others, distinct = _others(ch, 20, meaning=True), []
    for x in others:                                     # nor two wrong options that read the same
        if not any(same_meaning(x, y) for y in distinct):
            distinct.append(x)
    choices, ans = _shuffle(ch, distinct, n)
    return {"type": "meaning", "kanji": ch, "choices": [{"kanji": x, "en": K[x]["kw"], "fa": K[x]["fa"]} for x in choices],
            "answer": ans}


def _q_kanji_for_meaning(ch):
    choices, ans = _shuffle(ch, _others(ch, meaning=True))
    return {"type": "pick_kanji", "kanji": ch, "en": K[ch]["kw"], "fa": K[ch]["fa"], "choices": choices, "answer": ans}


def _pick_word(ch, kind=None, need_kanji_once=True):
    ws = [w for w in words_of(ch) if (kind is None or w["kind"] == kind) and w["reading"]
          and not re.search(r"[／/（）()〜~]", w["kanji"] + w["reading"])]
    if not ws:
        return None
    lv = {l: i for i, l in enumerate(vocab.LEVELS)}
    ws.sort(key=lambda w: lv.get(w["level"], 9))
    return random.choice(ws[: max(3, len(ws) // 3)])


def _reading_choices(w):
    right = HIRA(w["reading"])
    wrong = [t for t, *_ in readings.alt_readings(w["kanji"], w["reading"], limit=6)]
    if len(wrong) < 3:                     # fall back on a small sound change
        for a, b in (("う", ""), ("っ", ""), ("ょ", "ょう"), ("か", "が"), ("し", "じ"), ("た", "だ"), ("ほ", "ぼ")):
            if a in right:
                wrong.append(right.replace(a, b, 1))
            if len(wrong) >= 3:
                break
    return _shuffle(right, wrong)


def _q_reading_word(ch, kind=None):
    w = _pick_word(ch, kind)
    if not w:
        return None
    choices, ans = _reading_choices(w)
    if len(choices) < 3:
        return None
    return {"type": "reading_word", "kanji": ch, "word": w, "choices": choices, "answer": ans,
            "kind": w["kind"], "base": KATA(w["base"]) if w["kind"] == "on" else w["base"]}


def _q_reading_of_kanji(ch, kind):
    """Which is an on'yomi (katakana) / kun'yomi (hiragana) of this kanji?"""
    on, kun = _readings(ch)
    mine = on if kind == "on" else [x for x in kun]
    mine = [x for x in mine if x]
    if not mine:
        return None
    right = mine[0]
    pool = []
    for x in _others(ch, 12):
        o, k = _readings(x)
        pool += (o if kind == "on" else k)[:1]
    pool = [p for p in pool if p not in mine]
    choices, ans = _shuffle(right, pool)
    if len(choices) < 3:
        return None
    return {"type": "reading_kanji", "kind": kind, "kanji": ch, "choices": choices, "answer": ans, "all": mine}


def _also_right(text: str, w: dict) -> bool:
    """A made-up option that happens to be a real word with the answer's meaning (夕飯 for 夕食)"""
    return any(quizlib.shares_sense(x, w) for x in SPELLED.get(text, ()))


def _q_word(ch):
    """A word's meaning → pick the word (the others use look-alike kanji)."""
    w = _pick_word(ch)
    if not w:
        return None
    wrong = []
    for x in _others(ch, 10):
        alt = w["kanji"].replace(ch, x, 1)
        if alt != w["kanji"] and not _also_right(alt, w):
            wrong.append(alt)
    choices, ans = _shuffle(w["kanji"], wrong)
    return {"type": "word", "kanji": ch, "word": w, "choices": choices, "answer": ans}


def _q_fill(ch):
    """語形成: a word with one kanji missing; pick the kanji that fits."""
    ws = [w for w in words_of(ch) if len(w["kanji"]) >= 2 and not re.search(r"[／/（）()〜~]", w["kanji"])]
    if not ws:
        return None
    w = random.choice(ws[:12])
    shown = w["kanji"].replace(ch, "＿", 1)
    others = [x for x in _others(ch, 12) if x not in w["kanji"] and not _also_right(shown.replace("＿", x), w)]
    choices, ans = _shuffle(ch, others)
    return {"type": "fill", "kanji": ch, "word": w, "shown": shown, "choices": choices, "answer": ans}


def _q_parts(ch):
    parts = [p["part"] for p in part_list(ch)]
    if len(parts) < 2:
        return None
    right = " + ".join(parts)
    wrong = []
    for x in _others(ch, 12):
        ps = [p for p, _ in K[x]["parts"]]
        if len(ps) >= 2:
            wrong.append(" + ".join(ps))
    if len(wrong) < 3:
        return None
    choices, ans = _shuffle(right, wrong)
    return {"type": "parts", "kanji": ch, "en": K[ch]["kw"], "fa": K[ch]["fa"], "choices": choices, "answer": ans}


def _q_strokes(ch):
    s = K[ch]["s"]
    if not s:
        return None
    wrong = [str(s + d) for d in (-2, -1, 1, 2) if s + d > 0]
    random.shuffle(wrong)
    choices, ans = _shuffle(str(s), wrong)
    return {"type": "stroke_count", "kanji": ch, "choices": choices, "answer": ans}


def _sentence(ch):
    """An app sentence whose target word (as written in the sentence) contains the kanji."""
    ws = [vocab.BY_ID[wid] for wid, kind, _ in WORDS_OF.get(ch, []) if wid in vocab.BY_ID]
    ws = [w for w in ws if w["example_jp"] and w["example_target"] == w["kanji"] and w["reading"]
          and w["kanji"] in w["example_jp"] and not re.search(r"[／/（）()〜~]", w["kanji"] + w["reading"])]
    if not ws:
        return None
    w = random.choice(ws)
    pre, _, post = w["example_jp"].partition(w["kanji"])
    return w, pre, post


def _q_jlpt_reading(ch):
    """漢字読み: the reading of the underlined word in a sentence."""
    got = _sentence(ch)
    if not got:
        return None
    w, pre, post = got
    choices, ans = _reading_choices(w)
    if len(choices) < 3:
        return None
    return {"type": "jlpt_reading", "kanji": ch, "pre": pre, "target": w["kanji"], "post": post,
            "word": _word_brief(w), "choices": choices, "answer": ans}


def _q_jlpt_writing(ch):
    """表記: the right kanji for the underlined hiragana word."""
    got = _sentence(ch)
    if not got:
        return None
    w, pre, post = got
    wrong = []
    for x in _others(ch, 12):
        wrong.append(w["kanji"].replace(ch, x, 1))
    choices, ans = _shuffle(w["kanji"], wrong)
    return {"type": "jlpt_writing", "kanji": ch, "pre": pre, "target": HIRA(w["reading"]), "post": post,
            "word": _word_brief(w), "choices": choices, "answer": ans}


def _q_write(ch, sentence=False):
    if not K[ch]["has_strokes"]:
        return None
    q = {"type": "write", "kanji": ch, "hex": hex_of(ch), "kw": K[ch]["kw"], "fa": K[ch]["fa"]}
    if sentence:
        got = _sentence(ch)
        if got and len(got[0]["kanji"]) == 1:
            w, pre, post = got
            q.update(type="jlpt_write", pre=pre, target=HIRA(w["reading"]), post=post, word=_word_brief(w))
    return q



def _q_look_alike(ch):
    """Spot the right one among kanji that look alike (its look-alikes, else kanji sharing a part)."""
    like = [x for x in K[ch].get("like", []) if x in K and not same_meaning(ch, x)]
    if len(like) < 3:
        mine = {p for p, _ in K[ch]["parts"]}
        share = [x for x in ORDER if x != ch and x not in like and not same_meaning(ch, x) and mine & {p for p, _ in K[x]["parts"]}]
        share.sort(key=lambda x: abs(POS[x] - POS[ch]))
        like += share[: 3 - len(like)]
    if len(like) < 2:
        return None
    choices, ans = _shuffle(ch, like)
    w = _pick_word(ch)
    return {"type": "look_alike", "kanji": ch, "en": K[ch]["kw"], "fa": K[ch]["fa"], "choices": choices,
            "answer": ans, "word": _word_brief(w) if w else None}


def _q_build(ch):
    """Word builder: tap the kanji of a word in order (its reading and meaning are given)."""
    ws = [w for w in words_of(ch) if 2 <= len(w["kanji"]) <= 4 and all(c in K for c in w["kanji"])
          and w["reading"] and not re.search(r"[／/（）()〜~]", w["kanji"] + w["reading"])]
    if not ws:
        return None
    w = random.choice(ws[:15])
    word = list(w["kanji"])
    extra = [x for x in _others(ch, 10) if x not in word][: max(2, 6 - len(word))]
    tiles = word + extra
    random.shuffle(tiles)
    return {"type": "build", "kanji": ch, "word": _word_brief(w), "tiles": tiles, "target": word}


def _q_match(chars):
    """Match 4 kanji to their meanings (one board for a few kanji): the first four that mean different things."""
    distinct = []
    for x in dict.fromkeys(chars):
        if len(distinct) < 4 and not any(same_meaning(x, y) for y in distinct):
            distinct.append(x)
    chars = distinct
    if len(chars) < 3:
        return None
    pairs = [{"kanji": x, "en": K[x]["kw"], "fa": K[x]["fa"]} for x in chars]
    right = pairs[:]
    random.shuffle(right)
    return {"type": "match", "kanji": chars[0], "pairs": pairs, "order": [p["kanji"] for p in right]}

SECTIONS = {
    "onyomi":  [lambda ch: _q_reading_word(ch, "on"), lambda ch: _q_reading_of_kanji(ch, "on")],
    "kunyomi": [lambda ch: _q_reading_word(ch, "kun"), lambda ch: _q_reading_of_kanji(ch, "kun")],
    "words":   [_q_word, _q_fill],
    "meaning": [_q_meaning, _q_kanji_for_meaning, _q_parts],
    "strokes": [_q_write, _q_strokes],
    "jlpt":    [_q_jlpt_reading, _q_jlpt_writing, _q_fill, lambda ch: _q_write(ch, sentence=True)],
}
SECTIONS["mixed"] = [f for fs in SECTIONS.values() for f in fs]
# practice: no hearts, just practice
SECTIONS.update({
    "speed": [_q_meaning, _q_kanji_for_meaning, lambda ch: _q_reading_word(ch)],
    "look": [_q_look_alike],
    "build": [_q_build],
    "write": [_q_write],
    "match": [],                                   # boards of 4, made in quiz()
})
PRACTICE = {"speed", "look", "build", "write", "match"}


def _enrich(q):
    """Every question carries its kanji's keyword and story: a miss shows them again."""
    if q:
        d = K[q["kanji"]]
        q.setdefault("kw", d["kw"]); q.setdefault("fa", d["fa"]); q["story"] = d["story"]
    return q


def _lesson_quiz(chars):
    out = []
    for ch in chars:
        for make in (_q_meaning, lambda c: _q_reading_word(c), _q_word):
            q = _enrich(make(ch))
            if q:
                out.append(q)
                break
    random.shuffle(out)
    return out


def _pool(uid: int, scope: str) -> list[str]:
    """Kanji in a scope: "learned", "weak" (your most missed), a level (N5…N1), "k:<kanji>",
    or "m<N>" (the milestone test over your kanji N-99…N in lesson order)."""
    with conn() as c:
        cards = _cards(c, uid)
    learned = list(cards)
    if scope == "learned":
        return learned
    if scope == "weak":
        weak = [ch for ch, x in cards.items() if x["lapses"] or x["interval"] < 4]
        return sorted(weak, key=lambda ch: (-cards[ch]["lapses"], cards[ch]["interval"]))[:40]
    if scope in LEVELS:
        return [ch for ch in ORDER if K[ch]["lv"] == scope]
    if (scope or "").startswith("k:") and scope[2:] in K:
        return [scope[2:]]
    if re.fullmatch(r"m\d+", scope or ""):
        n = int(scope[1:])
        mine = sorted(learned, key=lambda ch: POS[ch])
        if n % 100 or n > len(mine) or n < 100:
            raise ValueError("scope")
        return mine[n - 100:n]
    raise ValueError("scope")


def quiz(uid: int, section: str, scope: str, count: int = 10) -> dict:
    """Questions for a kanji quiz or practice round (see _pool for the scopes)."""
    if section not in SECTIONS:
        raise ValueError("section")
    count = max(5, min(int(count), 40))
    pool = _pool(uid, scope)
    if not pool:
        return {"questions": [], "empty": True}
    if section == "match":
        picks = random.sample(pool, len(pool))
        boards = []
        while len(boards) < max(1, count // 4):
            b = _q_match(picks) or _q_match(random.sample(pool, len(pool)))
            if not b:                                         # fewer than three kanji that mean different things
                break
            used = {p["kanji"] for p in b["pairs"]}
            picks = [x for x in picks if x not in used]
            boards.append(_enrich(b))
        return {"questions": boards, "section": section, "scope": scope, "practice": True}
    makers = SECTIONS[section]
    out, tries = [], 0
    picks = random.sample(pool, len(pool))
    while len(out) < count and tries < count * 6:
        ch = picks[tries % len(picks)]
        tries += 1
        q = _enrich(random.choice(makers)(ch))
        if q and not any(x["kanji"] == ch and x["type"] == q["type"] for x in out):
            out.append(q)
    return {"questions": out, "section": section, "scope": scope, "practice": section in PRACTICE}


def cards(uid: int, scope: str, count: int = 20) -> dict:
    """Flashcards: the kanji of a scope, with readings and two words each."""
    pool = _pool(uid, scope)
    picks = random.sample(pool, min(len(pool), max(5, min(int(count), 40))))
    out = []
    for ch in picks:
        d = info(ch, full=False)
        d["words"] = [_word_brief(w) for w in sorted(words_of(ch), key=lambda w: (w["level"] != "N5", len(w["kanji"])))[:2]]
        out.append(d)
    return {"cards": out, "scope": scope}


def finish_quiz(uid: int, section: str, scope: str, correct: int, total: int, answered: int | None = None) -> dict:
    """total: the questions asked. answered: fewer when time or hearts ran out; the rest count as not right,
    and only what was answered counts as study."""
    total = max(1, min(int(total), 40))
    answered = total if answered is None else max(0, min(int(answered), total))
    correct = max(0, min(int(correct), answered))
    pct = round(100 * correct / total)
    day = _today(uid)
    test = None
    with conn() as c:
        if section in ("mixed", "jlpt") and (scope in LEVELS or re.fullmatch(r"m[0-9]+", scope)) and total >= 10:
            key = f"kanji_test:{scope}"
            best = max(pct, _counter(c, uid, key, -1))
            if answered:                                     # nothing answered: not a try
                _set(c, uid, key, best)
            test = {"scope": scope, "pct": pct, "best": best, "passed": pct >= PASS_PCT}
        if not answered:
            return {"pct": pct, "correct": 0, "total": total, "test": test, "paw_earned": 0}
        _study(c, uid, day, answered, correct)
        import rewards
        paw = max(1, correct // 2)
        rewards._paw(c, uid, f"kanjiquiz:{day.isoformat()}:{_counter(c, uid, 'kanji_quizzes')}", paw)
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?, 'kanji_quizzes', 1)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (uid,))
    return {"pct": pct, "correct": correct, "total": total, "test": test, "paw_earned": paw}


def level_count(uid: int, level: str) -> dict:
    """Progress's road: kanji of one JLPT level learned so far, of how many"""
    chars = [ch for ch in ORDER if K[ch]["lv"] == level]
    with conn() as c:
        have = _cards(c, uid)
    return {"learned": sum(1 for ch in chars if ch in have), "total": len(chars)}


def today_step(uid: int) -> dict:
    """The kanji stop on Home's daily path: reviews due, whether today's lesson is done, the next 5"""
    day = _today(uid)
    with conn() as c:
        have = {ch: x["due"] for ch, x in _cards(c, uid).items()}
        plan = _counter(c, uid, "kanji_plan")
        lessons = _counter(c, uid, f"kanji_lessons:{day.isoformat()}")
    due = sum(1 for d in have.values() if d and d <= day.isoformat())
    nxt = [ch for ch in ORDER if ch not in have][:LESSON_SIZE]
    return {"due": due, "started": bool(have or plan), "learned": len(have), "lessons_today": lessons,
            "lesson_open": due <= BACKLOG and lessons < MAX_LESSONS_DAY and bool(nxt), "next": "".join(nxt)}


def due_count(uid: int) -> int:
    day = _today(uid)
    with conn() as c:
        return c.execute("SELECT COUNT(*) FROM cards WHERE user_id=? AND kind='kanji' AND due<=?",
                         (uid, day.isoformat())).fetchone()[0]
