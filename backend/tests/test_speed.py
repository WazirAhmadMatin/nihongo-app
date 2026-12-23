"""Each question to the database is a trip across the network: the screens must not ask one by one."""
import os

import pytest

import userdb


@pytest.fixture
def trips(monkeypatch):
    seen = []
    real = userdb._PG.execute
    monkeypatch.setattr(userdb._PG, "execute", lambda self, sql, params=(): (seen.append(sql), real(self, sql, params))[1])
    return seen


@pytest.mark.skipif(not userdb.IS_PG, reason="SQLite has no trips")
@pytest.mark.parametrize("path, most", [("/me", 4), ("/learn", 3), ("/stats", 3), ("/deck", 5), ("/kanji", 4), ("/kana", 4)])
def test_a_screen_takes_a_few_trips(client, user, trips, path, most):
    uid, h = user
    for w in userdb.vocab.WORDS[:12]:
        userdb.grade(uid, w["id"], 2)
        userdb.record_quiz(uid, w["id"], False)
    client.post("/onboard", json={"goal": "N5", "minutes": 10}, headers=h)
    client.get("/me", headers=h)                       # the day's first visit also writes a few things
    trips.clear()
    assert client.get(path, headers=h).status_code == 200
    assert len(trips) <= most, "\n".join(trips)


def test_a_request_remembers_reads_until_something_is_written(user):
    uid, _ = user
    with userdb.request_scope():
        with userdb.conn() as c:
            userdb.fetch_ahead(userdb.basics(uid))
            assert userdb.counters(c, uid) == {}
            for n in (1, 2):
                c.execute("""INSERT INTO counters(user_id, key, value) VALUES (?, 'x', 1)
                             ON CONFLICT(user_id, key) DO UPDATE SET value=counters.value+1""", (uid,))
                assert userdb.counters(c, uid) == {"x": n}
            assert userdb.get_user(uid)["level"] == "N5"
            userdb.update_settings(uid, new_per_day=30)
            assert userdb.get_user(uid)["new_per_day"] == 30
            rows = c.execute(userdb.USER, (uid,))
            assert rows.fetchone()["user_id"] == uid and rows.fetchone() is None


def test_a_database_that_is_set_up_is_not_set_up_again(user):
    assert userdb._is_set_up()
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("schema:%",))
    assert not userdb._is_set_up()
    userdb.init()
    assert userdb._is_set_up()


def test_the_last_answer_counts(user):
    uid, _ = user
    ids = [w["id"] for w in userdb.vocab.WORDS[:8]]
    for ok in (True, False, True):
        for i in ids:
            userdb.record_quiz(uid, i, ok)
    userdb.record_quiz(uid, ids[0], False)
    with userdb.conn() as c:
        assert userdb._latest(c, uid, ids[:2]) == {ids[0]: 0, ids[1]: 1}
        assert userdb._latest(c, uid, ids) == userdb._latest(c, uid) == {i: int(i != ids[0]) for i in ids}


@pytest.mark.skipif(not userdb.IS_PG, reason="SQLite is set up while loading")
def test_the_first_request_waits_for_the_tables(user, monkeypatch):
    """The server starts before the database is ready: requests that come together wait, and the tables are set up once"""
    import threading
    uid, _ = user
    calls = []
    real = userdb.init
    monkeypatch.setattr(userdb, "init", lambda: (calls.append(userdb._req.get()), real()))
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("schema:%",))
    start = userdb._Start()
    monkeypatch.setattr(userdb, "_start", start)
    start.start()
    seen = []

    def ask():
        with userdb.request_scope(), userdb.conn() as c:
            seen.append(c.execute("SELECT user_id FROM users WHERE user_id=?", (uid,)).fetchone()[0])
    threads = [threading.Thread(target=ask) for _ in range(3)]
    [t.start() for t in threads]
    [t.join(30) for t in threads]
    assert seen == [uid] * 3 and calls == [None] and userdb._start is None
    assert userdb._is_set_up()


def test_server_package_stays_small():
    """Above 225 MB Vercel adds the packages at every cold start, which takes seconds. The packages are about 130 MB,
    so what we ship ourselves must stay well under the rest (the voice clips once got in: 153 MB)."""
    import fnmatch
    import json
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(root, "vercel.json"), encoding="utf-8") as f:
        left_out = json.load(f)["functions"]["main.py"]["excludeFiles"].strip("{}").split(",")
    size = 0
    for folder, _, names in os.walk(root):
        for name in names:
            path = os.path.relpath(os.path.join(folder, name), root).replace(os.sep, "/")
            if "__pycache__" not in path and not any(fnmatch.fnmatch(path, p) for p in left_out):
                size += os.path.getsize(os.path.join(root, path))
    assert size < 60e6, f"{size / 1e6:.0f} MB: leave big files out in vercel.json (functions, excludeFiles)"
