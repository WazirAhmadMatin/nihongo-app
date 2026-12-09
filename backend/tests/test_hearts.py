"""Hearts: 5 a day, one per wrong quiz answer, back with time, reviews and paw points."""
import time

import pytest

import rewards, userdb


@pytest.fixture(autouse=True)
def real_hearts(monkeypatch):
    monkeypatch.setattr(userdb, "HEARTS_MAX", 5)


def wrong(client, h):
    return client.post("/quiz/answer", json={"answer": "nope"}, headers=h).json()


def test_wrong_answers_cost_hearts_and_the_quiz_ends_at_zero(client, user):
    uid, h = user
    assert client.get("/me", headers=h).json()["hearts"] == {"hearts": 5, "max": 5, "next_in": None, "refill_cost": 50}
    client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 10}, headers=h)
    for i in range(4):
        d = wrong(client, h)
        assert d["hearts"]["hearts"] == 4 - i and not d["finished"]
    assert 0 < d["hearts"]["next_in"] <= 4 * 3600
    right = next(c["text"] for c in userdb.load_quiz(uid)["current"]["choices"] if c["correct"])
    assert client.post("/quiz/answer", json={"answer": right}, headers=h).json()["hearts"]["hearts"] == 1
    d = wrong(client, h)
    assert d["hearts"]["hearts"] == 0 and d["finished"] and d["out_of_hearts"] and d["summary"]["total"] == 6
    r = client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 5}, headers=h)
    assert r.status_code == 403 and "hearts" in r.json()["detail"]


def test_hearts_come_back_with_time_and_a_new_day(client, user):
    uid, h = user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -3)
    with userdb.conn() as c:
        c.execute("UPDATE users SET hearts_at=? WHERE user_id=?", (time.time() - 8.5 * 3600, uid))
    assert userdb.hearts(uid)["hearts"] == 4                 # two back after 8 hours
    with userdb.conn() as c:
        c.execute("UPDATE users SET hearts=0, hearts_day='2000-01-01' WHERE user_id=?", (uid,))
    assert userdb.hearts(uid)["hearts"] == 5                 # a new day: all back


def test_reviews_earn_hearts_and_paw_points_refill(client, user):
    uid, h = user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -5)
    q = client.get("/review/queue?limit=20", headers=h).json()["items"]
    earned = [client.post("/review/grade", json={"word_id": it["word"]["id"], "grade": 2}, headers=h).json()["heart_earned"]
              for it in q[:10]]
    assert earned == [False] * 9 + [True] and userdb.hearts(uid)["hearts"] == 1
    assert client.post("/hearts/refill", headers=h).status_code == 400        # no paw points yet
    with userdb.conn() as c:
        rewards._paw(c, uid, "gift", 80)
    d = client.post("/hearts/refill", headers=h).json()
    assert d["hearts"]["hearts"] == 5 and d["paw"] == rewards.paw_of(uid)


def test_rescue_and_trial_quizzes_cost_no_hearts(client, user, monkeypatch):
    uid, h = user
    client.get("/me", headers=h)
    userdb.change_hearts(uid, -5)
    monkeypatch.setattr(rewards, "rescue_status_for", lambda u: {"active": True})
    assert client.post("/quiz/start", json={"level": "N5", "mode": "meaning", "total": 3, "rescue": True}, headers=h).status_code == 200
    assert wrong(client, h)["hearts"]["hearts"] == 0 and not wrong(client, h)["finished"]
