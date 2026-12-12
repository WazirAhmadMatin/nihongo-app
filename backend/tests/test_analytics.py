"""Usage numbers for /admin: visits, taps, coming back."""
import time

import analytics
import userdb


def test_me_counts_a_visit_once_a_day(client, user):
    uid, h = user
    client.get("/me", headers=h); client.get("/me", headers=h)
    assert analytics.numbers()["open_today"] == 1


def test_track_keeps_screens_and_taps_only(client, user):
    uid, h = user
    items = [{"name": "screen", "detail": "review"}, {"name": "tap", "detail": "review: Show answer"},
             {"name": "Bad Name!", "detail": "x"}, {"name": "tap", "detail": "y" * 200}]
    assert client.post("/track", json={"items": items}, headers=h).json()["kept"] == 3
    n = analytics.numbers()
    assert n["screens"] == [("review", 1)] and ("review: Show answer", 1) in n["taps"]
    assert max(len(d) for d, _ in n["taps"]) <= 48
    assert client.post("/track", json={"items": [{"name": "tap"}] * 100}, headers=h).json()["kept"] == analytics.PER_CALL


def test_taps_per_day_are_capped(client, user, monkeypatch):
    uid, h = user
    monkeypatch.setattr(analytics, "PER_DAY", 5)
    assert analytics.record(uid, [{"name": "tap", "detail": "a"}] * 4) == 4
    assert analytics.record(uid, [{"name": "tap", "detail": "a"}] * 4) == 1


def test_coming_back(client, user):
    uid, _ = user
    from datetime import date, timedelta
    d = date.fromisoformat(analytics.today())
    with userdb.conn() as c:
        c.execute("UPDATE users SET created_at=? WHERE user_id=?", (time.time() - 8 * 86400, uid))
        joined = (d - timedelta(days=8)).isoformat()
        for day in (joined, (d - timedelta(days=7)).isoformat(), d.isoformat()):
            c.execute("INSERT INTO visits(user_id, day) VALUES (?,?) ON CONFLICT(user_id, day) DO NOTHING", (uid, day))
    n = analytics.numbers()
    assert n["back_d1"] == (1, 1) and n["back_d7"] == (1, 1)


def test_old_taps_are_forgotten(client, user):
    uid, _ = user
    with userdb.conn() as c:
        c.execute("INSERT INTO taps(user_id, ts, day, name, detail) VALUES (?,?,?,?,?)", (uid, 0, "2000-01-01", "tap", "old"))
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("prune:taps:%",))   # as on a new day
    analytics.record(uid, [{"name": "tap", "detail": "new"}])
    with userdb.conn() as c:
        assert c.execute("SELECT count(*) FROM taps WHERE day='2000-01-01'").fetchone()[0] == 0
