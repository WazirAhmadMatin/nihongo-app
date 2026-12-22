"""The one review deck: words, IT words, kanji, kana and grammar, each when its memory needs it.

All kinds live in the same `cards` table and follow the same schedule (userdb.schedule). What differs
is only how a card looks and how it is checked, and that is what a Kind says:
  load    {id: thing} for the ids that (still) exist
  face    what the app needs to show the card (from the thing and the learner's card, None if new)
  links   the items this one is tied to: a word's kanji, a kanji's words, a kana's example word
  allowed who may see this kind (IT Japanese is only for those who have the course)
  check   grade from the answers to the card's own questions (kanji) instead of the four buttons

A new kind needs an id prefix in items.py, one Kind here and one card face in
frontend/src/review/faces.jsx. The queue, the schedule, the counts and the rewards then include it.
"""
from collections import Counter
from dataclasses import dataclass
from datetime import date
from typing import Callable, Optional

import grammar
import it_japanese
import items
import kana
import kanji
import userdb
import vocab
from userdb import conn


@dataclass
class Kind:
    load: Callable[[int, list], dict]
    face: Callable[[object, Optional[dict]], dict]
    links: Callable[[object], list]
    allowed: Callable[[int], bool] = lambda uid: True
    check: Optional[Callable[[int, str, dict], dict]] = None


def _link(item_id: str, label: str, en: str, fa: str) -> dict:
    return {"id": item_id, "kind": items.kind_of(item_id), "label": label, "en": en or "", "fa": fa or en or ""}


# ── Words and IT words ────────────────────────────────────────────────────────
def _load_words(uid: int, ids: list) -> dict:
    mine = {w["id"]: w for w in userdb.my_words(uid)} if any(i.startswith("U") for i in ids) else {}
    return {i: w for i in ids if (w := vocab.BY_ID.get(i) or mine.get(i))}


def _load_it(uid: int, ids: list) -> dict:
    return {i: w for i in ids if (w := it_japanese.word(i))}


def _word_links(w: dict) -> list:
    return [_link(items.kanji_id(ch), ch, kanji.K[ch]["kw"], kanji.K[ch]["fa"])
            for ch in dict.fromkeys(w["kanji"]) if ch in kanji.K]


# ── Kanji: the card asks its own questions (meaning, reading, a word, writing) ─
def _load_kanji(uid: int, ids: list) -> dict:
    return {i: ch for i in ids if (ch := items.text_of(i)) in kanji.K}


def _kanji_links(ch: str) -> list:
    words = sorted(kanji.words_of(ch), key=lambda w: (vocab.LEVELS.index(w["level"]), len(w["kanji"])))
    return [_link(w["id"], w["kanji"], w["english"], w["persian"]) for w in words[:12]]


# ── Kana ──────────────────────────────────────────────────────────────────────
def _load_kana(uid: int, ids: list) -> dict:
    return {i: it for i in ids if (it := kana.BY_KANA.get(items.text_of(i)))}


def _kana_links(it: dict) -> list:
    """The example word, when it is in the word lists (same reading and same meaning)."""
    en = it["word"]["en"].split(",")[0].strip(" ?!").lower()
    w = next((w for w in vocab.WORDS if w["reading"] == it["word"]["w"] and en in w["english"].lower()), None)
    return [_link(w["id"], w["kanji"], w["english"], w.get("persian"))] if w else []


# ── Grammar: a sentence with the grammar left out ─────────────────────────────
def _load_grammar(uid: int, ids: list) -> dict:
    return {i: p for i in ids if (p := grammar.BY_ID.get(i))}


def _grammar_links(p: dict) -> list:
    """The points worth comparing it with"""
    return [{**_link(i, q["pattern"], q["meaning_en"], q["meaning_fa"]), "label_fa": q["pattern_fa"]} for i in p["links"] for q in [grammar.BY_ID[i]]]


KINDS: dict[str, Kind] = {
    "word": Kind(_load_words, lambda w, card: {"word": vocab.public(w)}, _word_links),
    "it": Kind(_load_it, lambda w, card: {"word": vocab.public(w)}, _word_links, allowed=it_japanese.allowed),
    "kanji": Kind(_load_kanji, kanji.review_item, _kanji_links, check=kanji.grade),
    "kana": Kind(_load_kana, lambda it, card: {"kana": it}, _kana_links),
    "grammar": Kind(_load_grammar, grammar.card, _grammar_links),
}
LINKS_SHOWN = 4


def kinds_for(uid: int, only: Optional[list] = None) -> list[str]:
    return [k for k, v in KINDS.items() if (only is None or k in only) and v.allowed(uid)]


def exists(uid: int, item_id: str) -> bool:
    kind = items.kind_of(item_id)
    return kind in kinds_for(uid) and item_id in KINDS[kind].load(uid, [item_id])


def due_count(c, uid: int, day: date) -> int:
    """Cards due by this day, of the kinds this learner can see"""
    kinds = kinds_for(uid)
    return c.execute(f"SELECT COUNT(*) FROM cards WHERE user_id=? AND due<=? AND kind IN ({','.join('?' * len(kinds))})",
                     (uid, day.isoformat(), *kinds)).fetchone()[0]


def queue(uid: int, limit: int = 50, only: Optional[list] = None) -> dict:
    """Today's deck: everything due, of every kind (what was answered wrong last time comes first and is
    marked "missed"), then new words up to the daily limit.
    only: just these kinds (a learner still on the alphabet reviews kana, with no new words yet)."""
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    kinds = kinds_for(uid, only)
    if not kinds:
        return {"due": 0, "new": 0, "missed": 0, "done_today": 0, "kinds": {}, "items": []}
    with conn() as c:
        rows = [userdb._card_dict(r) for r in c.execute(
            f"SELECT * FROM cards WHERE user_id=? AND due<=? AND kind IN ({','.join('?' * len(kinds))}) "
            "ORDER BY due, last_review", (uid, day.isoformat(), *kinds))]
        done = c.execute("SELECT reviews FROM activity WHERE user_id=? AND day=?", (uid, day.isoformat())).fetchone()
    things = {}
    for k in kinds:
        ids = [r["word_id"] for r in rows if r["kind"] == k]
        if ids:
            things.update(KINDS[k].load(uid, ids))
    rows = [r for r in rows if r["word_id"] in things]         # e.g. a word taken out of the lists
    missed = userdb.latest_wrong(uid, [r["word_id"] for r in rows])
    rows.sort(key=lambda r: r["word_id"] not in missed)        # mistakes first (stable: then by due day)
    new = userdb.new_words(uid, user) if "word" in kinds else []
    cards = {r["word_id"]: r for r in rows[:limit]}
    out = [{"id": r["word_id"], "kind": r["kind"], "interval": r["interval"], "missed": r["word_id"] in missed,
            "is_new": r["kind"] in items.VOCAB_KINDS and userdb.never_graded(r)} for r in rows[:limit]]
    for w in new[:max(0, limit - len(out))]:
        things[w["id"]] = w
        out.append({"id": w["id"], "kind": "word", "interval": 0, "is_new": True})
    return {"due": len(rows), "new": len(new), "missed": len(missed), "done_today": done[0] if done else 0,
            "kinds": dict(Counter(r["kind"] for r in rows)), "items": _dress(uid, out, things, cards)}


def _dress(uid: int, out: list, things: dict, cards: dict) -> list:
    """Add each card's face and links; a linked item in the learner's cards is marked and comes first"""
    links = {x["id"]: KINDS[x["kind"]].links(things[x["id"]]) for x in out}
    ids = list({ln["id"] for ls in links.values() for ln in ls})
    have = set()
    if ids:
        with conn() as c:
            have = {r[0] for r in c.execute(
                f"SELECT word_id FROM cards WHERE user_id=? AND word_id IN ({','.join('?' * len(ids))})", (uid, *ids))}
    for x in out:
        ls = [{**ln, "in_cards": ln["id"] in have} for ln in links[x["id"]]]
        if x["kind"] == "kanji":                                # many words: the learner's own first
            ls.sort(key=lambda ln: not ln["in_cards"])
        x["links"] = ls[:LINKS_SHOWN]
        x.update(KINDS[x["kind"]].face(things[x["id"]], cards.get(x["id"])))
    return out


def one(uid: int, item_id: str) -> dict:
    """One card as the queue sends it (a missed kanji gets fresh questions for its second try)"""
    kind = items.kind_of(item_id)
    with conn() as c:
        card = userdb._card(c, uid, item_id)
    return _dress(uid, [{"id": item_id, "kind": kind, "interval": (card or {}).get("interval", 0), "is_new": False}],
                  KINDS[kind].load(uid, [item_id]), {item_id: card})[0]


def grade(uid: int, item_id: str, g: Optional[int] = None, results: Optional[dict] = None) -> dict:
    """Grade any item: 0–3 from the buttons, or the results of the card's own questions (kanji).
    KeyError: no such item for this learner. ValueError: not graded the way this kind is."""
    if not exists(uid, item_id):
        raise KeyError(item_id)
    kind = items.kind_of(item_id)
    if KINDS[kind].check:
        if not results:
            raise ValueError("results are needed for this card")
        res = KINDS[kind].check(uid, items.text_of(item_id), results)
        if res["again"]:
            res["item"] = one(uid, item_id)
        return res
    res = userdb.grade(uid, item_id, g)
    if kind == "kana":
        kana.on_review(uid, items.text_of(item_id), g > 0)
    return res
