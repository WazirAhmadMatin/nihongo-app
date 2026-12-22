"""Hearts: 10 a day, one per wrong quiz answer, back with time, reviews and paw points."""
import time

import pytest

import rewards, userdb


@pytest.fixture(autouse=True)
def real_hearts(monkeypatch):
    monkeypatch.setattr(userdb, "HEARTS_MAX", 10)


def wrong(client, h):
    return client.post("/quiz/answer", json={"answer": "nope"}, headers=h).json()


def meet(uid):
    """Mark every word of the running quiz as met before (a wrong guess on a new word is free)."""
    q = userdb.load_quiz(uid)
    for wid in set(q["order"]) | {q["current"]["word_id"]}:
        userdb.record_quiz(uid, wid, True, "bot:poll")


def test_a_wrong_guess_on_a_word_never_met_costs_no_heart(client, user):
    uid, h = user
    client.get("/me", headers=h)
    card = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h).json()
    assert card["first_time"] is True
    d = wrong(client, h)
    assert d["first_time"] and d["hearts"]["hearts"] == 10            # new word: no heart lost
    wid = d["word"]["id"]
    assert userdb.has_met(uid, wid)                                   # next time it counts
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    meet(uid)
    d = wrong(client, h)
    assert not d["first_time"] and d["hearts"]["hearts"] == 9


def test_wrong_answers_cost_hearts_but_the_quiz_runs_to_the_end(client, user):
    uid, h = user
    assert client.get("/me", headers=h).json()["hearts"] == {"hearts": 10, "max": 10, "next_in": None, "refill_cost": 100}
    userdb.change_hearts(uid, -7)                            # 3 left
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 10}, headers=h)
    meet(uid)
    right = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if c["correct"])
    d = client.post("/quiz/answer", json={"answer": right}, headers=h).json()
    assert d["hearts"]["hearts"] == 3 and not d["out_of_hearts"]
    for i in range(9):                                       # more wrong answers than hearts
        d = wrong(client, h)
        assert d["hearts"]["hearts"] == max(0, 2 - i) and d["finished"] == (i == 8)
    assert 0 < d["hearts"]["next_in"] <= 4 * 3600
    assert d["out_of_hearts"] and d["summary"]["total"] == 10
    r = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    assert r.status_code == 403 and "hearts" in r.json()["detail"]


def test_hearts_come_back_with_time_and_a_new_day(client, user):
    uid, h = user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -3)
    with userdb.conn() as c:
        c.execute("UPDATE users SET hearts_at=? WHERE user_id=?", (time.time() - 8.5 * 3600, uid))
    assert userdb.hearts(uid)["hearts"] == 9                 # two back after 8 hours
    with userdb.conn() as c:
        c.execute("UPDATE users SET hearts=0, hearts_day='2000-01-01' WHERE user_id=?", (uid,))
    assert userdb.hearts(uid)["hearts"] == 10                # a new day: all back


def test_reviews_earn_hearts_and_paw_points_refill(client, user, monkeypatch):
    uid, h = user
    monkeypatch.setattr(rewards, "_hour", lambda u: 12)      # late at night a badge's paw points would pay the refill
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -10)
    q = client.get("/review/queue?limit=20", headers=h).json()["items"]
    earned = [client.post("/review/grade", json={"word_id": it["word"]["id"], "grade": 2}, headers=h).json()["heart_earned"]
              for it in q[:10]]
    assert earned == [False] * 9 + [True] and userdb.hearts(uid)["hearts"] == 1
    assert client.post("/hearts/refill", headers=h).status_code == 400        # no paw points yet
    with userdb.conn() as c:
        rewards._paw(c, uid, "gift", 150)
    d = client.post("/hearts/refill", headers=h).json()
    assert d["hearts"]["hearts"] == 10 and d["paw"] == rewards.paw_of(uid)


def test_rescue_and_trial_quizzes_cost_no_hearts(client, user, monkeypatch):
    uid, h = user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -10)
    monkeypatch.setattr(rewards, "rescue_status_for", lambda u: {"active": True})
    assert client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 3, "rescue": True}, headers=h).status_code == 200
    assert wrong(client, h)["hearts"]["hearts"] == 0 and not wrong(client, h)["finished"]


@pytest.mark.parametrize("pct,total,secs,points", [
    (74, 10, 10, None), (75, 10, 10, 16), (80, 10, 10, 32), (90, 10, 10, 64), (100, 10, 10, 96),
    (100, 5, 10, 48), (100, 20, 10, 120), (100, 10, 5, 120), (100, 10, 15, 72), (100, 10, 20, 48), (100, 10, 0, 24),
    (75, 5, 0, 2), (75, 20, 5, 25), (85, 5, 20, 12),
])
def test_quiz_paw_points_are_whole(pct, total, secs, points):
    p = rewards.quiz_paw(pct, total, secs)
    assert (p and p["points"]) == points
    if p:
        assert p["base"] + p["length"] + p["speed"] == p["points"] and all(isinstance(v, int) for v in p.values())


def test_every_quiz_setting_pays_whole_points():
    for pct in range(75, 101):
        for total in (5, 10, 20):
            for secs in (0, 5, 10, 15, 20):
                p = rewards.quiz_paw(pct, total, secs)
                b = 16 * (1 + (pct - 75) // 5) * {5: 2, 10: 4, 20: 5}[total] * {0: 1, 5: 5, 10: 4, 15: 3, 20: 2}[secs]
                assert p["points"] * 16 == b                    # exact: no rounding anywhere


def test_a_finished_quiz_pays_paw_points(client, user):
    uid, h = user
    client.get("/me", headers=h)
    before = rewards.paw_of(uid)
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5, "time_limit": 5}, headers=h)
    for _ in range(5):
        right = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if c["correct"])
        d = client.post("/quiz/answer", json={"answer": right, "ms": 1000}, headers=h).json()
    assert d["rewards"]["quiz_paw"] == {"points": 60, "base": 96, "length": -48, "speed": 12}
    assert rewards.paw_of(uid) - before >= 60


def test_old_paw_balances_go_x4_once(client, user):
    uid, h = user
    with userdb.conn() as c:
        rewards._paw(c, uid, "old", 25)
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key='migrate:paw_x4'")
    userdb.init()
    userdb.init()                                            # a second cold start changes nothing
    assert rewards.paw_of(uid) == 100


def test_gifted_hearts_go_above_the_max_and_stay(client, user):
    uid, h = user
    assert userdb.gift_hearts(uid, 100)["hearts"] == 110
    assert userdb.change_hearts(uid, -1)["hearts"] == 109          # a wrong answer still costs one
    assert userdb.change_hearts(uid, +1)["hearts"] == 109          # earned hearts don't add above the max
    with userdb.conn() as c:                                       # a new day keeps the extras
        c.execute("UPDATE users SET hearts_day='2000-01-01' WHERE user_id=?", (uid,))
    assert client.get("/me", headers=h).json()["hearts"]["hearts"] == 109
    with pytest.raises(KeyError):
        userdb.gift_hearts(123, 5)
    with pytest.raises(ValueError):
        userdb.gift_hearts(uid, 0)
