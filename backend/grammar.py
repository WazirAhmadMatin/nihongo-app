"""The grammar course: short lessons of a few points each, level by level.

Content comes from backend/data/grammar.sqlite, built from data/grammar/ (see tools/build_grammar.py);
nothing here is written to it. A lesson whose points all have practice (data/grammar/practice.txt)
teaches each one (rule, forms, sentences from easy to hard) and only then asks. When every point also has a
"map" (a sentence laid over the learner's language), the lesson is three short screens per point: rule, sentences to hear, one
question on the meaning. From N3 up a level can be a case (data/grammar/cases): its lessons compare points that look
alike and each gives a clue. N3 is open to everyone; N2 and N1 open once every lesson of the level before is done (`AFTER`).
A learner's place is kept in `counters`:
  grammar:l:<lesson>  best score in % of that lesson's questions (the row means the lesson is done)
  grammar_day         the last day a grammar lesson was finished (ordinal)
Finishing a lesson puts its points in the one review deck (deck.py), first seen again tomorrow.
"""
import hashlib
import json
import os
import re
import sqlite3
from difflib import SequenceMatcher
from typing import Optional

import it_japanese
import userdb
from userdb import conn

HERE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(HERE, "data", "grammar.sqlite")
with open(os.path.join(HERE, "data", "grammar_practice.json"), encoding="utf-8") as _f:
    PRACTICE = json.load(_f)                   # {point: guess, rule, forms …} (tools/build_practice.py)
with open(os.path.join(HERE, "data", "grammar_examples.json"), encoding="utf-8") as _f:
    EXAMPLES = json.load(_f)                   # {point: sentences from easy to hard, step 0–2} (tools/build_examples.py)
with open(os.path.join(HERE, "data", "grammar_letters.json"), encoding="utf-8") as _f:
    LETTERS = json.load(_f)                    # {level: its lessons as one letter, a part each} (tools/build_letters.py)
with open(os.path.join(HERE, "data", "grammar_cases.json"), encoding="utf-8") as _f:
    CASES = json.load(_f)                      # {level: a mystery, a clue and pairs to compare per lesson} (tools/build_cases.py)
PAW = 5                                      # paw points for a lesson, once


def _read() -> tuple[list, dict]:
    db = sqlite3.connect(f"file:{DB}?mode=ro&immutable=1", uri=True)
    db.row_factory = sqlite3.Row
    rows = lambda sql: [dict(r) for r in db.execute(sql)]
    lessons = [{**L, "extra": bool(L["extra"]), "points": []} for L in rows("SELECT id, level, title_en, title_fa, extra FROM lessons ORDER BY ord")]
    by_lesson = {L["id"]: L for L in lessons}
    points = {}
    for p in rows("SELECT * FROM points ORDER BY lesson_id, ord"):
        p.update(examples=[], questions=[], links=[], extra=by_lesson[p["lesson_id"]]["extra"])
        del p["ord"]
        points[p["id"]] = p
        by_lesson[p["lesson_id"]]["points"].append(p["id"])
    for x in rows("SELECT * FROM examples ORDER BY point_id, ord"):
        points[x["point_id"]]["examples"].append({"segs": json.loads(x["segs"]), "jp": x["jp"], "en": x["en"], "fa": x["fa"]})
    for q in rows("SELECT * FROM questions ORDER BY point_id, ord"):      # options: the right one first
        points[q["point_id"]]["questions"].append(
            {"segs": json.loads(q["segs"]), "options": json.loads(q["options"]), "en": q["en"], "fa": q["fa"]})
    for a, b in db.execute("SELECT point_id, other_id FROM links ORDER BY point_id, other_id"):
        points[a]["links"].append(b)
    db.close()
    return lessons, points


LESSONS, BY_ID = _read()
for _id, _xs in EXAMPLES.items():
    BY_ID[_id]["examples"] = _xs
LESSON = {L["id"]: L for L in LESSONS}
LEVELS = [lv for lv in userdb.LADDER if any(L["level"] == lv for L in LESSONS)]     # levels with grammar so far


def _points_by_kanji_word() -> dict:
    out: dict[str, list] = {}
    for p in BY_ID.values():
        for x in p["examples"]:
            for text, furi, _ in x["segs"]:
                if furi and p["id"] not in out.setdefault(text, []):
                    out[text].append(p["id"])
    return out


BY_WORD = _points_by_kanji_word()


# ── What is open ──────────────────────────────────────────────────────────────
FREE = {LEVELS[0], "N3"}                     # open to everyone (owner's choice, Dec 24 2026, for N3)
AFTER = {"N2": "N3", "N1": "N2"}             # opened by finishing the grammar of another level


def open_levels(uid: int, best: dict, levels: Optional[dict] = None) -> list[str]:
    """best: the lessons done. The other levels open with the level itself. One already begun stays open; the owner sees all."""
    if it_japanese.allowed(uid):
        return LEVELS
    unlocked = (levels or userdb.levels(uid))["unlocked"]
    done = lambda lv: all(L["id"] in best for L in LESSONS if L["level"] == lv)
    begun = {LESSON[i]["level"] for i in best if i in LESSON}
    return [lv for lv in LEVELS if lv in FREE or lv in begun or (done(AFTER[lv]) if lv in AFTER else lv in unlocked)]


def _best(c, uid: int) -> dict:
    """{lesson: best %} of the lessons done"""
    return {k[len("grammar:l:"):]: v for k, v in userdb.counters(c, uid).items() if k.startswith("grammar:l:")}


def _brief(p: dict) -> dict:
    return {k: p[k] for k in ("id", "level", "pattern", "pattern_fa", "meaning_en", "meaning_fa", "extra")}


def _full(p: dict, state: dict) -> dict:
    return {**{k: v for k, v in p.items() if k != "links"}, "me": state, "links": [_brief(BY_ID[i]) for i in p["links"]]}


def _paged(L: dict) -> bool:
    return all(i in PRACTICE for i in L["points"])


TAKE = "2:"             # the recording: phones keep a clip for a month, so when all are recorded again they get new names
TAKE_TOLD = "3:"        # the same for the letters and the cases


def clip_id(jp: str, take: str = TAKE) -> str:
    """The clip of a sentence (frontend/public/grammar_audio). A sentence that is changed gets a new clip."""
    return "g" + hashlib.sha1((take + jp).encode()).hexdigest()[:10]


def text_of(segs: list) -> str:
    return "".join(s[0] for s in segs)


def map_text(m: dict) -> str:
    return "".join(map(text_of, m["pieces"])) + "。"


def spoken() -> dict:
    """{clip: segments} of every sentence a page lesson can play (tools/build_voices_sbv2.py --levels grammar)"""
    flat = lambda parts, end="": [seg for part in parts for seg in part] + ([[end, "", 0]] if end else [])
    said = []
    for i in (i for L in LESSONS if _paged(L) for i in L["points"]):
        said += [flat(PRACTICE[i]["map"]["pieces"], "。"), *(x["segs"] for x in BY_ID[i]["examples"])]
    for case in CASES.values():
        for x in (x for L in case["lessons"].values() for pair in L["pairs"] for x in pair):
            said += [flat(x["see"]["line"]), flat(x["try"]["line"]), *(e["segs"] for e in BY_ID[x["id"]]["examples"])]
    return {clip_id(text_of(segs)): segs for segs in said}


def _sentences(segs: list) -> list:
    """A part of a letter or a case, cut into its sentences"""
    out = [[]]
    for text, reading, *_ in segs:
        start = 0
        for i, c in enumerate(text):
            if c == "。":
                out[-1].append([text[start:i + 1], reading, 0])
                out.append([])
                start = i + 1
        if text[start:]:
            out[-1].append([text[start:], reading, 0])
    if len(out) > 1 and text_of(out[-1]) in ("", "」", "』"):
        end = out.pop()                 # popped first: "out[-2] += out.pop()" writes over the sentence before
        out[-1] += end
    return out


def told() -> dict:
    """{clip: its sentences, as segments} of the letters and the cases: each part read by the narrator"""
    parts = [x["segs"] for v in LETTERS.values() for x in v["parts"].values()]
    parts += [x["segs"] for v in CASES.values() for x in v["lessons"].values()]
    return {clip_id(text_of(segs), TAKE_TOLD): _sentences(segs) for segs in parts}


def _heard(parts: dict) -> dict:
    return {i: {**{k: v for k, v in x.items() if k != "pairs"}, "snd": clip_id(text_of(x["segs"]), TAKE_TOLD)} for i, x in parts.items()}


def _letter(letter: Optional[dict]) -> Optional[dict]:
    return letter and {**letter, "parts": _heard(letter["parts"])}


def _voiced(p: dict) -> dict:
    """A point of a page lesson, its sentences with their clips"""
    m = p["practice"]["map"]
    return {**p, "examples": [{**x, "snd": clip_id(x["jp"])} for x in p["examples"]],
            "practice": {**p["practice"], "map": {**m, "jp": map_text(m), "snd": clip_id(map_text(m))}}}


def _pairs(pairs: list) -> list:
    """The pairs of a case lesson, their sentences with their clips"""
    voiced = lambda s: {**s, "snd": clip_id(s["jp"])}
    return [[{**x, "see": voiced(x["see"]), "try": voiced(x["try"])} for x in pair] for pair in pairs]


def _tab_first(x: dict) -> list:
    """The examples of a point, for its tab in a case lesson. Many points have two forms (くらい / ほど) and the tab shows one:
    its own sentences come first, the ones with the other form after them, marked."""
    forms = [re.sub(r"\(.*?\)|〜|[a-z]+", "", form).strip() for form in BY_ID[x["id"]]["pattern"].split(" / ")]

    def form(segs):
        said = ["".join(s[k] or s[0] for s in segs if s[2]) for k in (0, 1)]        # as written, as read
        return max(range(len(forms)), key=lambda i: (max(SequenceMatcher(None, m, forms[i], autojunk=False).ratio() for m in said), -i))
    tab = form([s for phrase in x["see"]["line"] for s in phrase])
    items = [{**e, "snd": clip_id(e["jp"]), "other": form(e["segs"]) != tab} for e in BY_ID[x["id"]]["examples"]]
    return sorted(items, key=lambda e: e["other"])


def _case(case: Optional[dict]) -> Optional[dict]:
    """A case for its board: who is suspected, and the clue of each lesson"""
    return case and {**case, "lessons": _heard(case["lessons"])}


def _next(best: dict, open_: list, after: Optional[dict] = None) -> Optional[dict]:
    """The first lesson not done yet; after a lesson, first the rest of its level. N3 is open to all, but nobody is sent past a closed N4 to it."""
    begun = {LESSON[i]["level"] for i in best if i in LESSON}
    way = [lv for n, lv in enumerate(LEVELS) if lv in open_ and (lv not in FREE or lv in begun or set(LEVELS[:n]) <= set(open_))]
    todo = [L for L in LESSONS if L["level"] in way and L["id"] not in best]
    return next((L for L in todo if after and L["level"] == after["level"]), todo[0] if todo else None)


# ── Screens ───────────────────────────────────────────────────────────────────
def overview(uid: int) -> dict:
    """The course: each level with its lessons, the points in them and how well each is known"""
    states = userdb.item_states(uid, list(BY_ID))
    with conn() as c:
        best = _best(c, uid)
    open_ = open_levels(uid, best)
    nxt = _next(best, open_)
    return {
        "next": nxt["id"] if nxt else None,
        "levels": [{
            "level": lv, "open": lv in open_, "after": AFTER.get(lv), "letter": _letter(LETTERS.get(lv)),
            "case": _case(CASES.get(lv)) if lv in open_ else None,
            "lessons": [{"id": L["id"], "title_en": L["title_en"], "title_fa": L["title_fa"], "extra": L["extra"], "best": best.get(L["id"]),
                         "points": [{**_brief(BY_ID[i]), "state": states[i]["state"]} for i in L["points"]]}
                        for L in LESSONS if L["level"] == lv],
        } for lv in LEVELS]}


def lesson(uid: int, lesson_id: str) -> dict:
    """KeyError: no such lesson. PermissionError: its level is not open yet."""
    L = LESSON[lesson_id]
    with conn() as c:
        best = _best(c, uid)
    if L["level"] not in open_levels(uid, best):
        raise PermissionError(L["level"])
    states = userdb.item_states(uid, L["points"])
    points = [{**_full(BY_ID[i], states[i]), "practice": PRACTICE.get(i)} for i in L["points"]]
    paged = _paged(L)
    case = CASES.get(L["level"], {})
    clue = case.get("lessons", {}).get(lesson_id)
    if clue:
        shown = {x["id"]: _tab_first(x) for pair in clue["pairs"] for x in pair}
        return {**L, "paged": False, "look": case.get("look"), "pairs": _pairs(clue["pairs"]), "points": [{**p, "examples": shown[p["id"]]} for p in points]}
    return {**L, "paged": paged, "points": [_voiced(p) for p in points] if paged else points}


def point(uid: int, point_id: str) -> dict:
    """One grammar page (any level: looking something up is always allowed)"""
    p = BY_ID[point_id]
    L = LESSON[p["lesson_id"]]
    with conn() as c:
        best = _best(c, uid)
    full = _full(p, userdb.item_states(uid, [point_id])[point_id])
    return {**full, "examples": [{**x, "snd": clip_id(x["jp"])} for x in full["examples"]],
            "lesson": {k: L[k] for k in ("id", "title_en", "title_fa")}, "open": p["level"] in open_levels(uid, best)}


def with_word(w: dict) -> list:
    """Grammar whose example sentences use this word (written in kanji only, so the match is sure)"""
    return [_brief(BY_ID[i]) for i in BY_WORD.get(w.get("kanji") or "", [])[:3]]


def finish(uid: int, lesson_id: str, right: list, missed: list) -> dict:
    """A lesson's questions are answered. right / missed: how each point went the first time."""
    L = LESSON[lesson_id]
    right, missed = set(right), set(missed)
    if right & missed or right | missed != set(L["points"]):
        raise ValueError("every point of the lesson, once")
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    with conn() as c:
        before = open_levels(uid, _best(c, uid))
    if L["level"] not in before:
        raise PermissionError(L["level"])
    day, total = userdb.today(user), len(L["points"])
    pct = round(100 * len(right) / total)
    import rewards                                                # it reads the whole app: not at import time
    with conn() as c:
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=MAX(counters.value, excluded.value)"""
                  .replace("MAX(", "GREATEST(" if userdb.IS_PG else "MAX("), (uid, f"grammar:l:{lesson_id}", pct))
        c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?,'grammar_day',?)
                     ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value""", (uid, day.toordinal()))
        # grammar work keeps the streak going, like word, kana and kanji work
        c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,?,?,0)
                     ON CONFLICT(user_id, day) DO UPDATE SET reviews=activity.reviews+excluded.reviews,
                     correct=activity.correct+excluded.correct""", (uid, day.isoformat(), total, len(right)))
        paw = PAW if rewards._paw(c, uid, f"grammar:{lesson_id}", PAW) else 0
        best = _best(c, uid)
    added = sum(userdb.add_card(uid, i, days=1) for i in L["points"])
    now = open_levels(uid, best)
    opened = next((lv for lv in now if lv not in before), None)       # the level this lesson opened
    nxt = _next(best, now, next(x for x in LESSONS if x["level"] == opened) if opened else L)
    return {"pct": pct, "correct": len(right), "total": total, "added": added, "paw_earned": paw,
            "opened": opened,
            "next": {k: nxt[k] for k in ("id", "title_en", "title_fa")} if nxt else None}


# ── Home and Progress ─────────────────────────────────────────────────────────
def today_step(uid: int, levels: Optional[dict] = None) -> dict:
    """The grammar stop on Home's daily path: whether the course is started, today's lesson, the next one"""
    day = userdb.today(userdb.get_user(uid) or userdb.ensure_user(uid)).toordinal()
    with conn() as c:
        best = _best(c, uid)
        last = userdb.counters(c, uid).get("grammar_day")
    nxt = _next(best, open_levels(uid, best, levels))
    return {"started": bool(best), "today": last == day,
            "next": {k: nxt[k] for k in ("id", "level", "title_en", "title_fa")} if nxt else None}


def level_count(uid: int, level: str) -> dict:
    """Progress's road: lessons done of this level (of the course's first level, below that)"""
    level = level if level in LEVELS else LEVELS[0]
    with conn() as c:
        best = _best(c, uid)
    ids = [L["id"] for L in LESSONS if L["level"] == level]
    return {"level": level, "done": sum(i in best for i in ids), "total": len(ids)}


# ── Review cards ──────────────────────────────────────────────────────────────
def card(p: dict, card_: Optional[dict]) -> dict:
    """The point with one example sentence, its grammar to be filled in; another sentence each time"""
    n = (card_["reps"] + card_["lapses"]) if card_ else 0
    return {"grammar": {**_brief(p), "example": p["examples"][n % len(p["examples"])]}}
