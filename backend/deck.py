"""The one review deck: words, IT words, kanji and grammar, each when its memory needs it.

Kana cards follow the same schedule but stay out of the shared deck: letters are reviewed on their own
(only=["kana"]), and only while the learner is on the alphabet course. Reading words practises them after that.

A day has a size (day_size, from the learner's words a day), so a pile of cards never becomes one long
session: the most urgent cards make today's share, the rest wait for the next days, and new words slow
down until the pile fits again.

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
from datetime import date, datetime, time
from typing import Callable, Optional

import grammar
import it_japanese
import items
import kana
import kanji
import userdb
import vocab
from userdb import conn
from zoneinfo import ZoneInfo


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
OWN_DECK = ("kana",)                            # kinds reviewed apart, never mixed into the shared deck
LINKS_SHOWN = 4
DAY_MIN, DAY_MAX = 25, 100                      # reviews in one day, at least and at most


def kinds_for(uid: int, only: Optional[list] = None) -> list[str]:
    """The shared deck's kinds this learner can see, or just the ones asked for"""
    return [k for k, v in KINDS.items() if (k not in OWN_DECK if only is None else k in only) and v.allowed(uid)]


def exists(uid: int, item_id: str) -> bool:
    kind = items.kind_of(item_id)
    return KINDS[kind].allowed(uid) and item_id in KINDS[kind].load(uid, [item_id])


# ── The size of a day ─────────────────────────────────────────────────────────
def day_size(new_per_day: Optional[int]) -> int:
    """Reviews in one day: 25 at 5 new words a day, 40 at 10, 70 at 20"""
    return min(DAY_MAX, max(DAY_MIN, 10 + 3 * (new_per_day or 0)))


def new_pace(new_per_day: Optional[int], pile: int) -> int:
    """New words today: the learner's own number, a third of it while more reviews wait than a day holds.
    (A word is reviewed about 4 times in its first two months, so at a third the pile shrinks again.)"""
    n = new_per_day or 0
    return min(n, max(1, n // 3)) if pile > day_size(n) else n


def _done_read(user: dict, day: date, kinds: list) -> tuple:
    start = datetime.combine(day, time(), ZoneInfo(user.get("tz") or userdb.DEFAULT_TZ)).timestamp()
    return (f"SELECT COUNT(*) FROM cards WHERE user_id=? AND last_review>=? AND due>? AND COALESCE(added, '')<>? "
            f"AND kind IN ({','.join('?' * len(kinds))})", (user["user_id"], start, day.isoformat(), day.isoformat(), *kinds))


def _done_today(c, user: dict, day: date, kinds: list) -> int:
    """Reviews finished today: cards answered today that are no longer due (today's new words aside)"""
    return c.execute(*_done_read(user, day, kinds)).fetchone()[0]


def _due_read(uid: int, day: date, kinds: list) -> tuple:
    return (f"SELECT * FROM cards WHERE user_id=? AND due<=? AND kind IN ({','.join('?' * len(kinds))}) "
            "ORDER BY due, last_review", (uid, day.isoformat(), *kinds))


def reads(uid: int, user: dict) -> list:
    """What queue() asks the database, to fetch in one trip (userdb.fetch_ahead)"""
    day, kinds = userdb.today(user), kinds_for(uid)
    return [_due_read(uid, day, kinds), _done_read(user, day, kinds), (userdb.DAY, (uid, day.isoformat())),
            (userdb.WAITING_NEW, (uid, day.isoformat())), (userdb.LATEST_ANSWERS, (uid,)), (userdb.CARD_IDS, (uid,))]


def _urgency(card: dict, day: date) -> float:
    """How late a card is for its interval: two days late matters for a 1-day card, hardly for a 60-day one"""
    return ((day - date.fromisoformat(card["due"])).days + 1) / max(card["interval"], 1)


def left_today(c, uid: int, user: dict, day: date) -> tuple[int, int]:
    """(reviews, new words a day): what is left of today's share of the shared deck, and today's pace"""
    kinds = kinds_for(uid)
    waiting = c.execute(f"SELECT COUNT(*) FROM cards WHERE user_id=? AND due<=? AND kind IN ({','.join('?' * len(kinds))})",
                        (uid, day.isoformat(), *kinds)).fetchone()[0]
    done = _done_today(c, user, day, kinds)
    per_day = user.get("new_per_day")
    return min(waiting, max(0, day_size(per_day) - done)), new_pace(per_day, waiting + done)


def queue(uid: int, limit: int = 50, only: Optional[list] = None, more: bool = False) -> dict:
    """Today's deck: today's share of what is due (what was answered wrong last time comes first and is
    marked "missed", then the most urgent), then new words up to the day's pace. "later": the cards due
    that wait for the next days.
    only: just these kinds. Kinds of the shared deck show their part of today's share, so a button that says
    "Review 17 kanji" opens those 17; kana has its own deck (no new words on the alphabet course).
    more: the learner is done and wants to go on: the cards that would wait, no new words."""
    user = userdb.get_user(uid) or userdb.ensure_user(uid)
    day = userdb.today(user)
    kinds = kinds_for(uid, only)
    if not kinds:
        return {"due": 0, "new": 0, "missed": 0, "done_today": 0, "later": 0, "kinds": {}, "items": []}
    whole = kinds if set(kinds) & set(OWN_DECK) else kinds_for(uid)        # the deck whose share it is
    with conn() as c:
        rows = [userdb._card_dict(r) for r in c.execute(*_due_read(uid, day, whole))]
        reviewed = _done_today(c, user, day, whole)
        done = c.execute(userdb.DAY, (uid, day.isoformat())).fetchone()
    things = {}
    for k in whole:
        ids = [r["word_id"] for r in rows if r["kind"] == k]
        if ids:
            things.update(KINDS[k].load(uid, ids))
    rows = [r for r in rows if r["word_id"] in things]         # e.g. a word taken out of the lists
    missed = userdb.latest_wrong(uid, [r["word_id"] for r in rows])
    rows.sort(key=lambda r: (r["word_id"] not in missed, -_urgency(r, day)))      # mistakes first
    pile = len(rows)
    waiting = sum(r["kind"] in kinds for r in rows)
    if not more:
        rows = rows[:max(0, day_size(user["new_per_day"]) - reviewed)]
    rows = [r for r in rows if r["kind"] in kinds]
    missed &= {r["word_id"] for r in rows}
    new = userdb.new_words(uid, user, new_pace(user["new_per_day"], pile + reviewed)) if "word" in kinds and not more else []
    cards = {r["word_id"]: r for r in rows[:limit]}
    out = [{"id": r["word_id"], "kind": r["kind"], "interval": r["interval"], "missed": r["word_id"] in missed,
            "is_new": r["kind"] in items.VOCAB_KINDS and userdb.never_graded(r)} for r in rows[:limit]]
    for w in new[:max(0, limit - len(out))]:
        things[w["id"]] = w
        out.append({"id": w["id"], "kind": "word", "interval": 0, "is_new": True})
    return {"due": len(rows), "new": len(new), "missed": len(missed), "done_today": done[0] if done else 0,
            "later": waiting - (len(out) if more else len(rows)), "kinds": dict(Counter(r["kind"] for r in rows)), "items": _dress(user, out, things, cards)}


def _dress(user: dict, out: list, things: dict, cards: dict) -> list:
    """Add each card's face, its links (one in the learner's cards is marked and comes first) and, for the four
    buttons, "next": the days each would make it wait"""
    uid, day = user["user_id"], userdb.today(user)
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
        card = cards.get(x["id"])
        if not KINDS[x["kind"]].check:
            x["next"] = userdb.waits(card, userdb.days_since(card, user, day))
        x.update(KINDS[x["kind"]].face(things[x["id"]], card))
    return out


def one(uid: int, item_id: str) -> dict:
    """One card as the queue sends it (a missed kanji gets fresh questions for its second try)"""
    kind = items.kind_of(item_id)
    with conn() as c:
        card = userdb._card(c, uid, item_id)
    return _dress(userdb.get_user(uid), [{"id": item_id, "kind": kind, "interval": (card or {}).get("interval", 0), "is_new": False}],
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
