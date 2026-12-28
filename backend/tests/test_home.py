"""Today screen and first-run setup: word counts, the town, the word of the day, the plan."""
from datetime import date

import pytest

import home, userdb


def test_me_has_home(client, user):
    _, h = user
    d = client.get("/me", headers=h).json()["home"]
    assert d["known"] == 0 and d["kanji"] == 0 and d["town"] == []
    assert d["onboard"] is True and d["goal"] is None
    w = d["word"]
    assert w["example_jp"] and "〜" not in w["kanji"] and not w["done"]
    assert len(w["others"]) == 2 and all(o["id"] != w["id"] for o in w["others"])


def test_word_of_day_is_stable_and_done(client, user):
    uid, h = user
    first = client.get("/me", headers=h).json()["home"]["word"]
    assert client.post("/home/word/done", headers=h).json()["word_id"] == first["id"]
    again = client.get("/me", headers=h).json()["home"]["word"]
    assert again["id"] == first["id"] and again["done"]          # same word all day, even once it is a card
    with userdb.conn() as c:
        assert c.execute("SELECT 1 FROM cards WHERE user_id=? AND word_id=?", (uid, first["id"])).fetchone()


def test_town_and_counts_follow_right_answers(client, user):
    _, h = user
    items = client.get("/review/queue?limit=5", headers=h).json()["items"]
    for it in items:
        client.post("/review/grade", json={"word_id": it["word"]["id"], "grade": 2}, headers=h)
    d = client.get("/me", headers=h).json()["home"]
    assert d["known"] == len(items)
    assert {t["id"] for t in d["town"]} <= {it["word"]["id"] for it in items}
    assert all(len(t["kanji"]) <= 4 for t in d["town"])


def test_onboard(client, user):
    uid, h = user
    r = client.post("/onboard", json={"goal": "N4", "minutes": 15, "reminder": "21:30", "exam_date": "2027-07-04"}, headers=h)
    assert r.status_code == 200
    assert r.json()["estimate"]["goal"] == "N4"
    u = userdb.get_user(uid)
    assert u["new_per_day"] == 15 and u["reminder_time"] == "21:30" and u["notify"] == 1 and u["exam_date"] == "2027-07-04"
    d = client.get("/me", headers=h).json()
    assert d["home"]["goal"] == "N4" and d["home"]["minutes"] == 15 and not d["home"]["onboard"]
    assert d["kana"]["choice"] == "no"
    with userdb.conn() as c:                                       # the first-win word waits in the reviews
        assert c.execute("SELECT 1 FROM cards WHERE user_id=? AND word_id=?", (uid, home.FIRST_WORD)).fetchone()
    assert client.post("/onboard", json={"goal": "N9"}, headers=h).status_code == 400


def test_onboard_kana_goal_puts_the_alphabet_first(client, locked_user):
    _, h = locked_user
    client.post("/onboard", json={"goal": "kana", "minutes": 10}, headers=h)
    d = client.get("/me", headers=h).json()
    assert d["kana"]["first"] and d["home"]["goal"] == "kana"


def test_estimate():
    n5 = home.estimate("N5", 10)
    assert n5["goal"] == "N5" and n5["months"] == 4                 # 1,011 words at 10 a day
    assert home.estimate("N5", 20)["months"] < n5["months"]
    assert home.estimate("N3", 10)["months"] > n5["months"]
    assert home.estimate("kana", 10)["goal"] == "N5"
    assert home.minutes_of(12) == 10 and home.minutes_of(30) == 30


def test_old_users_skip_onboarding(client, user):
    uid, h = user
    userdb.add_card(uid, "N5-0001")
    assert client.get("/me", headers=h).json()["home"]["onboard"] is False


def test_the_reminder_follows_the_phones_time_zone(client, user, locked_user):
    ask = {"goal": "N5", "minutes": 10, "reminder": "20:00"}
    uid, h = user
    client.post("/onboard", json={**ask, "tz": "Asia/Tehran"}, headers=h)
    assert userdb.get_user(uid)["tz"] == "Asia/Tehran"
    client.post("/onboard", json={**ask, "tz": "Asia/Tokyo"}, headers=h)      # only the first time: later the zone moves with care
    assert userdb.get_user(uid)["tz"] == "Asia/Tehran"
    uid, h = locked_user
    assert client.post("/onboard", json={**ask, "tz": "Not/AZone"}, headers=h).status_code == 200
    assert userdb.get_user(uid)["tz"] == "Asia/Tokyo"


# ── People from before the phone's time zone was asked ─────────────────────────
@pytest.mark.parametrize("tz, dates, studied, moved", [
    ("Asia/Tehran", (28, 28), [27], True),            # the same date in both: nothing changes
    ("Asia/Tehran", (28, 27), [26, 27], True),        # a date behind, today's not studied yet
    ("Asia/Tehran", (28, 27), [26, 27, 28], False),   # today's is studied: it would be a day in the future
    ("Pacific/Auckland", (28, 29), [27], False),      # a date ahead: today would turn into a missed yesterday
    ("Pacific/Auckland", (28, 29), [27, 28], True),
    ("Pacific/Auckland", (28, 29), [], True),
    ("Not/AZone", (28, 28), [], False),
    ("Asia/Tokyo", (28, 28), [], False),
])
def test_moving_to_the_phones_time_zone_never_costs_a_streak_day(client, user, monkeypatch, tz, dates, studied, moved):
    uid, h = user
    monkeypatch.setattr(userdb, "today", lambda u: date(2026, 12, dates[u["tz"] != "Asia/Tokyo"]))
    with userdb.conn() as c:
        for d in studied:
            c.execute("INSERT INTO activity(user_id, day, reviews, correct, new_words) VALUES (?,?,5,5,0)", (uid, f"2026-12-{d}"))
    before = userdb.streak(uid)["current"]
    assert client.post("/me/zone", json={"tz": tz}, headers=h).json() == {"moved": moved}
    assert userdb.get_user(uid)["tz"] == (tz if moved else "Asia/Tokyo")
    assert userdb.streak(uid)["current"] == before
