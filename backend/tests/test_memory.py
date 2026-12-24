"""The review schedule: FSRS-6 (memory.py), cards from before it, and what the four buttons say."""
import time
from datetime import timedelta

import pytest

import deck, memory, userdb, vocab

N5 = [w["id"] for w in vocab.WORDS if w["level"] == "N5"]


@pytest.mark.parametrize("answers, expected", [           # numbers from py-fsrs 6.3.4 (no steps, no fuzz)
    ([(2, 0), (2, 2), (2, 11), (2, 46)],
     [(2.307, 2.118, 2), (10.964, 2.111, 11), (46.28, 2.104, 46), (162.862, 2.097, 163)]),
    ([(3, 0), (1, 8), (0, 20), (2, 0), (2, 3)],
     [(8.296, 1.0, 8), (26.704, 4.011, 27), (2.173, 8.017, 2), (2.173, 8.004, 2), (6.02, 7.991, 6)]),
    ([(0, 0), (2, 0), (2, 1), (3, 9)],
     [(0.212, 6.413, 1), (0.247, 6.402, 1), (2.021, 6.391, 2), (22.123, 5.17, 22)])])
def test_same_numbers_as_the_reference(answers, expected):
    state, got = None, []
    for grade, days in answers:
        state = memory.review(state, grade, days)
        got.append((round(state[0], 3), round(state[1], 3), memory.interval(state[0])))
    assert got == expected


def test_a_late_card_that_was_remembered_goes_further():
    card = userdb.schedule(userdb.schedule(None, 2), 2)
    waits = [userdb.schedule(card, 2, days)["interval"] for days in (0, 5, 11, 30, 100)]
    assert waits == sorted(set(waits)) and userdb.schedule(card, 0, 30)["interval"] == 0


@pytest.mark.parametrize("ivl, ease", [(1, 2.5), (6, 2.5), (40, 2.5), (120, 2.2), (30, 1.8)])
def test_a_card_from_before_fsrs_goes_on_where_it_was(ivl, ease):
    """Reviewed on its day, a Good sends it about as far as the old schedule did"""
    old = {"reps": 3, "interval": ivl, "ease": ease, "lapses": 1, "last_review": 1.0, "stability": None, "difficulty": None}
    new = userdb.schedule(old, 2)
    assert new["interval"] == pytest.approx(ivl * ease, rel=0.05, abs=1) and new["reps"] == 4 and new["ease"] == ease
    hard, good, easy = userdb.waits(old, ivl)[1:]
    assert ivl <= hard <= good <= easy


def test_an_old_card_missed_or_never_studied():
    missed = {"reps": 0, "interval": 0.0, "ease": 2.3, "lapses": 2, "last_review": 1.0, "stability": None, "difficulty": None}
    assert userdb.schedule(missed, 2)["interval"] == 1
    added = {**missed, "lapses": 0, "last_review": None}                         # only put in the deck
    assert userdb.waits(added, None) == userdb.waits(None, None) == [0, 1, 2, 8]


def test_the_buttons_say_what_happens(client, user):
    uid, h = user
    now = time.time()
    for i, w in enumerate(N5[:4]):
        userdb.grade(uid, w, 2)
    with userdb.conn() as c:
        for i, w in enumerate(N5[:4]):               # two studied before FSRS, two after it, all of them late
            c.execute("UPDATE cards SET ivl=?, due='2000-01-01', last_review=?" + (", stability=NULL, difficulty=NULL" if i < 2 else "")
                      + " WHERE user_id=? AND word_id=?", (2 + i, now - 86400 * (4 + i), uid, w))
    said = {x["id"]: x["next"] for x in client.get("/deck", headers=h).json()["items"]}
    assert said[N5[4]] == [0, 1, 2, 8]                                           # a new word
    day = userdb.today(userdb.get_user(uid))
    for g, w in enumerate(N5[:4]):
        r = client.post("/review/grade", json={"word_id": w, "grade": g}, headers=h).json()
        assert r["interval"] == said[w][g] and r["due"] == (day + timedelta(days=said[w][g])).isoformat()
    # "Again" asks once more a few cards later: the answer brought what its buttons say then
    r = client.post("/review/grade", json={"word_id": N5[0], "grade": 0}, headers=h).json()
    assert client.post("/review/grade", json={"word_id": N5[0], "grade": 2}, headers=h).json()["interval"] == r["next"][2]
