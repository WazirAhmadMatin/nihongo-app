"""IT Japanese: the job-to-demo course (words, expressions, missions, emails, spec drills).

The content is ours, in data/it_japanese.json. Progress lives in counters:
  itdone:{IT-M-xx | IT-D-xx}  best score in %
Words added to the reviews are cards of the one review deck under their own id (IT-V-xxxx, see items.py).
"""
import json
import os

import rewards
import userdb
import vocab
from userdb import conn

DATA = json.load(open(os.path.join(os.path.dirname(__file__), "data", "it_japanese.json"), encoding="utf-8"))
UNITS = {u["id"]: u for u in DATA["units"]}
VOCAB = {v["id"]: v for v in DATA["vocab"]}
EXPR = {e["id"]: e for e in DATA["expressions"]}
def allowed(uid: int) -> bool:
    """For now the course is only for the owner (ADMIN_CHAT_ID), plus anyone listed in IT_USERS."""
    ids = {os.getenv("ADMIN_CHAT_ID", "").strip()} | {x.strip() for x in os.getenv("IT_USERS", "").split(",")}
    return str(uid) in ids - {""}


PASS = 67                      # % to count a mission or drill as done
PAW = 12                       # paw points, once, for each mission or drill passed


def _by_unit(kind):
    out = {}
    for x in DATA[kind]:
        out.setdefault(x["unit"], []).append(x)
    return out


BY_UNIT = {k: _by_unit(k) for k in ("vocab", "expressions", "missions", "templates", "drills")}
TASKS = {x["id"]: x for x in DATA["missions"] + DATA["drills"]}


def _progress(uid) -> dict:
    with conn() as c:
        done = {r["key"][7:]: r["value"] for r in c.execute(
            "SELECT key, value FROM counters WHERE user_id=? AND key LIKE ?", (uid, "itdone:%"))}
        words = {r[0] for r in c.execute("SELECT word_id FROM cards WHERE user_id=? AND kind='it'", (uid,))}
    return {"done": done, "words": words}


def overview(uid: int) -> dict:
    p = _progress(uid)
    units = []
    for u in DATA["units"]:
        tasks = [x["id"] for x in BY_UNIT["missions"].get(u["id"], []) + BY_UNIT["drills"].get(u["id"], [])]
        units.append({**u, "words": len(BY_UNIT["vocab"].get(u["id"], [])),
                      "expressions": len(BY_UNIT["expressions"].get(u["id"], [])),
                      "templates": len(BY_UNIT["templates"].get(u["id"], [])),
                      "tasks": len(tasks), "passed": sum(1 for t in tasks if p["done"].get(t, 0) >= PASS)})
    return {"units": units, "counts": {k: len(DATA[k]) for k in ("vocab", "expressions", "missions", "templates", "drills")},
            "missions_done": sum(1 for m in DATA["missions"] if p["done"].get(m["id"], 0) >= PASS),
            "words_added": len(p["words"])}


def unit(uid: int, unit_id: str) -> dict | None:
    if unit_id not in UNITS:
        return None
    p = _progress(uid)
    def hide(qs):                          # answers come back only after the user finishes (see finish)
        return [{k: v for k, v in q.items() if k not in ("answer", "why")} for q in qs]
    mark = lambda xs: [{**x, "best": p["done"].get(x["id"]),
                        **({"quiz": hide(x["quiz"])} if "quiz" in x else {"questions": hide(x["questions"])})} for x in xs]
    return {"unit": UNITS[unit_id],
            "vocab": [{**v, "added": v["id"] in p["words"]} for v in BY_UNIT["vocab"].get(unit_id, [])],
            "expressions": BY_UNIT["expressions"].get(unit_id, []),
            "missions": mark(BY_UNIT["missions"].get(unit_id, [])),
            "templates": BY_UNIT["templates"].get(unit_id, []),
            "drills": mark(BY_UNIT["drills"].get(unit_id, []))}


def finish(uid: int, task_id: str, answers: list[int]) -> dict:
    """Score a mission quiz or spec drill on the server; the first pass earns paw points."""
    t = TASKS.get(task_id)
    if not t:
        raise KeyError(task_id)
    qs = t.get("quiz") or t.get("questions")
    right = [q["answer"] for q in qs]
    correct = sum(1 for a, r in zip(answers, right) if a == r)
    pct = round(100 * correct / len(right))
    paw = 0
    with conn() as c:
        best = "GREATEST" if userdb.IS_PG else "MAX"
        c.execute(f"""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                      ON CONFLICT(user_id, key) DO UPDATE SET value={best}(counters.value, excluded.value)""",
                  (uid, f"itdone:{task_id}", pct))
        if pct >= PASS and rewards._paw(c, uid, f"it:{task_id}", PAW):
            paw = PAW
        balance = rewards.paw_balance(c, uid)
    return {"correct": correct, "total": len(right), "pct": pct, "passed": pct >= PASS,
            "answers": right, "why": [q["why"] for q in qs], "paw_earned": paw, "paw": balance}


def word(vocab_id: str) -> dict | None:
    """An IT word in the shape of the app's other words (the review card, the word page, the word list)"""
    v = VOCAB.get(vocab_id)
    if not v:
        return None
    example = v.get("example") or ""
    return {"id": v["id"], "level": "IT", "src": "it", "kanji": v["term"], "reading": v.get("reading") or "", "romaji": "",
            "english": v["meaning"], "persian": "", "hint": "", "pos": "", "pos_list": [], "topic_no": None,
            "topic_ja": "", "topic_en": "IT Japanese", "example_jp": example, "example_en": v.get("example_en") or "",
            "example_fa": "", "example_target": v["term"] if v["term"] in example else "", "also_in": [],
            "has_kanji": bool(vocab._KANJI_RE.search(v["term"])), "verb_group": None, "transitivity": "", "suru_verb": False}


def add_word(uid: int, vocab_id: str) -> dict:
    """Put an IT word into the review deck, once."""
    if vocab_id not in VOCAB:
        raise KeyError(vocab_id)
    added = userdb.add_card(uid, vocab_id)
    return {"added": added, "already": not added, "word_id": vocab_id}


def anime_word(item_id: str) -> dict | None:
    """An IT word or phrase in the shape anime.lines_for reads ({kanji, reading})."""
    v = VOCAB.get(item_id)
    if v:
        return {"kanji": v["term"], "reading": v.get("reading") or "", "english": v.get("meaning") or ""}
    e = EXPR.get(item_id)
    if e:
        return {"kanji": e["phrase"], "reading": e.get("reading") or "", "english": e.get("meaning") or ""}
    return None
