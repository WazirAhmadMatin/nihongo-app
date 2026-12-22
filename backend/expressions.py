"""Expressions: what people really say, in short sets (greetings, asking the way, casual talk with friends…).

The Japanese and English are the phrases the channel posts (data/phrases.json); the sets, Persian and
furigana come from data/expressions.json, built by tools/build_expressions.py.
A set is learned card by card, then checked with one question for each expression. Every set is open:
there is no order to unlock, only a suggested next one.

Progress lives in counters:
  expr:{set id}    best score in % (a set is done once it has been finished)
A finished set's expressions also become cards of the one review deck (ids like P-0001, see items.py and
deck.py): back tomorrow if missed in the check, in 4 days if right.
"""
import json
import os
import random
from datetime import timedelta

import userdb
from userdb import conn

HERE = os.path.join(os.path.dirname(__file__), "data")
DATA = json.load(open(os.path.join(HERE, "expressions.json"), encoding="utf-8"))
_PHRASES = {p["id"]: p for p in json.load(open(os.path.join(HERE, "phrases.json"), encoding="utf-8"))}
CHAPTERS = DATA["chapters"]
SETS = {s["id"]: {**s, "chapter": c["id"]} for c in CHAPTERS for s in c["sets"]}
PAW = 3                        # paw points, once, for each finished set
CHOICES = 4
# When a set has too few expressions that can't be mixed up, choices also come from chapters that sound different
OTHERS = {"greet": ("opinion", "out"), "thanks": ("opinion", "out"), "ask": ("react", "out"), "out": ("react", "casual"),
          "react": ("out", "greet"), "opinion": ("out", "greet"), "work": ("out", "react"), "casual": ("out", "greet")}


def _entry(i: str) -> dict:
    p, x = _PHRASES[i], DATA["items"][i]
    return {"id": i, "level": p["level"], "phrase": p["phrase"], "reading": p["reading"], "ruby": x["ruby"],
            "casual": p["category"] == "slang", "forms": {k: v for k, v in p["register"].items() if v and v != p["phrase"]},
            "en": {"meaning": p["meaning"], "when": p["when"], "warning": p["warning"]},
            "fa": {k: x["fa"][k] for k in ("meaning", "when", "warning")},
            "dialogue": [{"who": ln["who"], "ruby": r, "en": ln["en"], "fa": fa}
                         for ln, r, fa in zip(p["dialogue"], x["lines_ruby"], x["fa"]["lines"])],
            "kansai": x.get("kansai")}


BY_ID = {i: _entry(i) for i in DATA["items"]}


def _done(c, uid: int) -> dict:
    return {r["key"][5:]: r["value"] for r in c.execute(
        "SELECT key, value FROM counters WHERE user_id=? AND key LIKE ?", (uid, "expr:%"))}


def overview(uid: int) -> dict:
    """The chapters with their sets, what is done, and the set to do next"""
    with conn() as c:
        best = _done(c, uid)
    chapters = [{**{k: ch[k] for k in ("id", "glyph", "title")},
                 "sets": [{"id": s["id"], "title": s["title"], "count": len(s["ids"]), "first": BY_ID[s["ids"][0]]["phrase"],
                           "best": best.get(s["id"])} for s in ch["sets"]]} for ch in CHAPTERS]
    return {"chapters": chapters, "done": sum(1 for s in SETS if s in best), "total": len(SETS),
            "learned": sum(len(s["ids"]) for k, s in SETS.items() if k in best), "expressions": len(BY_ID),
            "next": next((s for s in SETS if s not in best), None)}


def _wrong(i: str, rng) -> list[str]:
    """Wrong choices for an expression: from its own set first, never one that would be right too."""
    here = SETS[DATA["items"][i]["set"]]
    taken, out = {i, *DATA["items"][i]["alike"]}, []
    pools = [here["ids"]] + [[x for s in SETS.values() if s["chapter"] == ch for x in s["ids"]] for ch in OTHERS[here["chapter"]]]
    for pool in pools:
        for x in rng.sample(pool, len(pool)):
            if len(out) == CHOICES - 1:
                return out
            if x not in taken:
                out.append(x)
                taken |= {x, *DATA["items"][x]["alike"]}
    return out


def questions(set_id: str, rng=random) -> list[dict]:
    """One question for each expression of the set, in a new order each time:
    gap      a dialogue with the expression left out: which one do they say?
    when     a situation: which one do you say?
    meaning  the expression: what does it mean?"""
    out = []
    ids = SETS[set_id]["ids"]
    for n, i in enumerate(rng.sample(ids, len(ids))):
        kinds = ["when", "meaning"] + (["gap", "gap"] if DATA["items"][i]["gap"] else [])
        kind = kinds[(n + rng.randrange(2)) % len(kinds)]
        choices = [i, *_wrong(i, rng)]
        rng.shuffle(choices)
        q = {"type": kind, "id": i, "answer": choices.index(i),
             "choices": [{"id": x, "phrase": BY_ID[x]["phrase"], "en": BY_ID[x]["en"]["meaning"], "fa": BY_ID[x]["fa"]["meaning"]}
                         for x in choices]}
        if kind == "gap":
            q["gap"] = DATA["items"][i]["gap"]
        out.append(q)
    return out


def lesson(uid: int, set_id: str) -> dict:
    """KeyError: no such set"""
    s = SETS[set_id]
    order = list(SETS)
    after = order[order.index(set_id) + 1:][:1]
    with conn() as c:
        best = _done(c, uid).get(set_id)
    return {"id": set_id, "title": s["title"], "chapter": s["chapter"], "best": best,
            "items": [BY_ID[i] for i in s["ids"]], "questions": questions(set_id),
            "next": {"id": after[0], "title": SETS[after[0]]["title"]} if after else None}


def finish(uid: int, set_id: str, missed: list) -> dict:
    """The check is over: keep the best score, put the new expressions into the review deck, count the day's work.
    KeyError: no such set"""
    ids = SETS[set_id]["ids"]
    missed = set(missed) & set(ids)
    correct = len(ids) - len(missed)
    pct = round(100 * correct / len(ids))
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    paw = added = 0
    with userdb._lock, conn() as c:
        have = {r[0] for r in c.execute(
            f"SELECT word_id FROM cards WHERE user_id=? AND word_id IN ({','.join('?' * len(ids))})", (uid, *ids))}
        for i in ids:
            if i not in have:
                new = userdb.schedule(None, 0 if i in missed else 3)
                wait = 1 if i in missed else round(new["interval"])
                userdb.save_card(c, uid, i, new, day + timedelta(days=wait), day, reviewed=False)
                added += 1
        best = "GREATEST" if userdb.IS_PG else "MAX"
        c.execute(f"""INSERT INTO counters(user_id, key, value) VALUES (?,?,?)
                      ON CONFLICT(user_id, key) DO UPDATE SET value={best}(counters.value, excluded.value)""",
                  (uid, f"expr:{set_id}", pct))
        # like the other lessons, this keeps the streak going
        c.execute("""INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,?,?,0)
                     ON CONFLICT(user_id, day) DO UPDATE SET reviews=activity.reviews+excluded.reviews,
                     correct=activity.correct+excluded.correct""", (uid, day.isoformat(), len(ids), correct))
        import rewards
        if rewards._paw(c, uid, f"expr:{set_id}", PAW):
            paw = PAW
    return {"correct": correct, "total": len(ids), "pct": pct, "paw_earned": paw, "added": added}
