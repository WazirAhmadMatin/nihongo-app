"""Grammar questions for the Quiz tab, the daily quiz and "Fix mistakes".

Only points the learner has studied are asked: a finished lesson puts its points in the review deck
(grammar.finish), so "studied" means "has a card". Two kinds of question, in turn:
  grammar          a sentence with the grammar left out; the options are the point's own question
  grammar_meaning  the pattern in a sentence; pick what it means, among other points of its level
main.py runs them through the same quiz as the words. brief() gives a point the fields the quiz
screens read from a word (kanji = the pattern, english/persian = the meaning).
"""
import random
import re

import grammar
import items
import userdb
from userdb import conn

MODES = ("grammar", "grammar_meaning")
N = 4                                          # options in a question


def is_point(item_id: str) -> bool:
    return items.kind_of(item_id) == "grammar" and item_id in grammar.BY_ID


def studied(uid: int) -> list[str]:
    """Points in the learner's deck"""
    with conn() as c:
        rows = c.execute("SELECT word_id FROM cards WHERE user_id=? AND kind='grammar' ORDER BY word_id", (uid,)).fetchall()
    return [r[0] for r in rows if r[0] in grammar.BY_ID]


def met_today(uid: int) -> list[str]:
    """Points of a lesson finished today (in the deck, not reviewed yet), then those reviewed today"""
    day = userdb.today(userdb.get_user(uid) or userdb.ensure_user(uid))
    with conn() as c:
        row = c.execute("SELECT value FROM counters WHERE user_id=? AND key='grammar_day'", (uid,)).fetchone()
        fresh = c.execute("SELECT word_id FROM cards WHERE user_id=? AND kind='grammar' AND last_review IS NULL AND due>? ORDER BY word_id",
                          (uid, day.isoformat())).fetchall() if row and row[0] == day.toordinal() else []
        seen = c.execute("SELECT DISTINCT word_id FROM reviews WHERE user_id=? AND day=? AND kind='srs:grammar'",
                         (uid, day.isoformat())).fetchall()
    return [i for i in dict.fromkeys([r[0] for r in fresh] + [r[0] for r in seen]) if i in grammar.BY_ID]


def text(segs: list) -> str:
    return "".join(s[0] for s in segs)


def pattern(p: dict, lang: str) -> str:
    return p["pattern_fa"] if lang == "fa" else p["pattern"]


def meaning(p: dict, lang: str) -> str:
    return p["meaning_fa"] if lang == "fa" else p["meaning_en"]


def brief(p: dict, lang: str = "en") -> dict:
    """The point, with the fields of a word that the quiz screens show"""
    return {"id": p["id"], "kind": "grammar", "level": p["level"], "kanji": pattern(p, lang), "reading": "", "romaji": "",
            "english": p["meaning_en"], "persian": p["meaning_fa"], "hint": "",
            "example_jp": "", "example_en": "", "example_fa": "", "example_target": ""}


def _next_mode(uid: int, point_id: str) -> str:
    """The two kinds of question in turn"""
    if _NOUN_MARKS.search(grammar.BY_ID[point_id]["meaning_en"]):
        return MODES[0]
    with conn() as c:
        n = c.execute("SELECT COUNT(*) FROM reviews WHERE user_id=? AND word_id=? AND kind LIKE ?",
                      (uid, point_id, "quiz:%")).fetchone()[0]
    return MODES[n % 2]


_SMALL = set("a an the to of for in on at by with from as and or be is are it that this so you i one not do does".split())


_NOUN_MARKS = re.compile(r"\bN\d\b")                 # "N1 is N2": reads like JLPT levels among answers


def _too_close(a: str, b: str) -> bool:
    """Could both meanings be right? They share a word that matters ("is not", all small words: any word)"""
    wa, wb = (set(re.findall(r"[a-z]+", s.lower())) for s in (a, b))
    return bool(wa & wb - _SMALL) or bool(wa & wb and (wa <= _SMALL or wb <= _SMALL))


def _other_meanings(p: dict, lang: str) -> list[dict]:
    """Points of its level whose meaning can't also be right: not one to compare it with, and no word in common"""
    skip = {p["id"], *p["links"]}
    pool = [q for q in grammar.BY_ID.values() if q["level"] == p["level"] and q["id"] not in skip and p["id"] not in q["links"]
            and not _too_close(p["meaning_en"], q["meaning_en"]) and not _NOUN_MARKS.search(q["meaning_en"])
            and q["pattern"] != p["pattern"]]
    random.shuffle(pool)
    out, used = [], {meaning(p, lang)}
    for q in pool:
        if meaning(q, lang) not in used:
            used.add(meaning(q, lang))
            out.append(q)
        if len(out) == N - 1:
            break
    return out


def make(uid: int, point_id: str, lang: str = "en") -> dict:
    """{"mode", "card" (what the question shows), "choices", "answer"}. A choice is {text, correct, why,
    word_id}, like quizlib's, plus "segs" (with furigana) when it is Japanese."""
    p = grammar.BY_ID[point_id]
    mode = _next_mode(uid, point_id)
    last = userdb.last_choices(uid, point_id, mode) or {}
    if mode == "grammar":
        q = p["questions"][0]
        choices = [{"text": text(o), "segs": o, "correct": i == 0, "why": None, "word_id": None} for i, o in enumerate(q["options"])]
        shown = {"segs": q["segs"], "example_tr": q["fa"] if lang == "fa" else q["en"]}
    else:
        iso = (lambda s: f"\u2068{s}\u2069") if lang == "fa" else (lambda s: s)
        why = (lambda o: f"«{meaning(o, lang)}» معنی {iso(pattern(o, lang))} است.") if lang == "fa" \
            else (lambda o: f"“{meaning(o, lang)}” is {pattern(o, lang)}.")
        choices = [{"text": meaning(p, lang), "correct": True, "why": None, "word_id": point_id}] + [
            {"text": meaning(o, lang), "correct": False, "why": why(o), "word_id": o["id"]} for o in _other_meanings(p, lang)]
        ex = p["examples"][0]
        shown = {"kanji": pattern(p, lang), "segs": ex["segs"], "after_tr": ex["fa"] if lang == "fa" else ex["en"]}
    right, wrong = choices[0], choices[1:]
    random.shuffle(wrong)
    spots = [i for i in range(len(choices)) if i != last.get("pos")]       # never the same place twice in a row
    wrong.insert(random.choice(spots), right)
    userdb.save_last_choices(uid, point_id, mode, wrong)
    return {"mode": mode, "choices": wrong, "answer": right["text"],
            "card": {"id": point_id, "kind": "grammar", "level": p["level"], "mode": mode, "lang": lang, **shown}}
