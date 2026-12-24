"""The Mini App's API: login, words, reviews, my words, stats, errors."""
import alerts, main


def test_health(client):
    d = client.get("/health").json()
    assert d["status"] == "ok" and d["words_loaded"] > 9000


def test_login_required(client):
    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"X-Telegram-Init-Data": "hash=fake"}).status_code == 401


def test_me(client, user):
    uid, h = user
    d = client.get("/me", headers=h).json()
    assert d["user"]["user_id"] == uid


def test_levels_and_topics_are_cached(client):
    r = client.get("/levels")
    assert [l["level"] for l in r.json()["levels"]] == ["N5", "N4", "N3", "N2", "N1"]
    assert "max-age" in r.headers["cache-control"]
    assert client.get("/topics?level=N4").json()["topics"]


def test_words_list_search_and_gzip(client, user):
    _, h = user
    r = client.get("/words?level=N4&limit=200", headers={**h, "Accept-Encoding": "gzip"})
    assert r.json()["total"] > 1000 and r.headers.get("content-encoding") == "gzip"
    assert client.get("/words?search=wallet", headers=h).json()["total"] >= 1


def test_review_flow(client, user):
    _, h = user
    q = client.get("/review/queue", headers=h).json()
    assert len(q["items"]) == 10
    wid = q["items"][0]["word"]["id"]
    for grade in (2, 0, 3):
        r = client.post("/review/grade", json={"word_id": wid, "grade": grade}, headers=h)
        assert r.status_code == 200


def test_my_words(client, user):
    _, h = user
    w = client.post("/mywords", json={"word": "猫舌", "reading": "ねこじた", "meaning": "can't take hot food"},
                    headers=h).json()
    assert client.get("/words?level=MY", headers=h).json()["total"] == 1
    assert client.delete(f"/mywords/{w['id']}", headers=h).json()["deleted"]


def test_stats_and_leaderboard(client, user):
    _, h = user
    client.put("/me/settings", json={"public_name": "Tester", "exam_date": "2030-12-01"}, headers=h)
    s = client.get("/stats", headers=h).json()
    assert s["exam_days_left"] > 0
    assert "board" in client.get("/leaderboard", headers=h).json()


def test_unexpected_error_gives_clean_message_and_alerts(client, user, monkeypatch):
    sent = []
    monkeypatch.setenv("ADMIN_CHAT_ID", "42")
    monkeypatch.setattr(alerts, "_send", sent.append)
    monkeypatch.setattr(alerts, "_last", {})
    monkeypatch.setattr(main.userdb, "stats", lambda uid: 1 / 0)
    _, h = user
    r = main_client_no_raise().get("/stats", headers=h)
    assert r.status_code == 500 and "try again" in r.json()["detail"]
    assert len(sent) == 1 and "ZeroDivisionError" in sent[0] and "/stats" in sent[0]
    main_client_no_raise().get("/stats", headers=h)      # same error again: no second message
    assert len(sent) == 1


def test_phone_crash_report(client, monkeypatch):
    sent = []
    monkeypatch.setenv("ADMIN_CHAT_ID", "42")
    monkeypatch.setattr(alerts, "_send", sent.append)
    monkeypatch.setattr(alerts, "_last", {})
    assert client.post("/client-error", json={"message": "x is undefined", "where": "QuizTab"}).json()["ok"]
    assert "x is undefined" in sent[0]
    # an old app copy sending the whole address: Telegram's sign-in data never reaches the alert
    client.post("/client-error", json={"message": "y failed", "where": "at Lazy #tgWebAppData=query_id%3Dabc%26user%3D1"})
    assert "y failed" in sent[1] and "tgWeb" not in sent[1] and "query_id" not in sent[1]


def test_alerts_off_without_admin(monkeypatch):
    monkeypatch.delenv("ADMIN_CHAT_ID", raising=False)
    monkeypatch.setattr(alerts, "_send", lambda t: (_ for _ in ()).throw(AssertionError("sent")))
    assert alerts.report("test", ValueError("boom")) is False


def main_client_no_raise():
    from fastapi.testclient import TestClient
    return TestClient(main.app, raise_server_exceptions=False)


def test_parallel_grades_do_not_lock_up(client, user):
    """The app saves review grades in parallel. With one transaction per request,
    an old process-wide lock made two such requests wait for each other forever."""
    from concurrent.futures import ThreadPoolExecutor, wait
    _, h = user
    items = client.get("/review/queue", headers=h).json()["items"]
    pool = ThreadPoolExecutor(max_workers=10)
    futs = [pool.submit(client.post, "/review/grade", json={"word_id": it["word"]["id"], "grade": 3}, headers=h)
            for it in items]
    done, not_done = wait(futs, timeout=20)
    pool.shutdown(wait=False)          # don't wait for stuck threads: fail instead of hanging
    assert not not_done, "grades locked up"
    assert {f.result().status_code for f in done} == {200}
    badges = [b["id"] for f in done for b in f.result().json()["new_badges"]]
    assert badges.count("inbox_zero") == 1


def test_events_and_final_trial(client, user):
    uid, h = user
    for _ in range(10):
        assert client.post("/events", json={"name": "cat_tap", "value": "1"}, headers=h).status_code == 200
    b = client.get("/badges", headers=h).json()
    assert "pet_the_cat" in b["owned"] and b["catalog"]["pet_the_cat"]["secret"]
    assert b["rank"]["id"] == "kitten" and b["trial"]["ready"] is False
    # unknown events are ignored, oversized values are cut
    assert client.post("/events", json={"name": "nope", "value": "x" * 5000}, headers=h).json()["new_badges"] == []
    # the Final Trial stays shut until every badge it needs is owned
    r = client.post("/quiz/start", json={"level": "N4", "total": 10, "mode": "meaning", "trial": True}, headers=h)
    assert r.status_code == 400


def test_a_new_users_first_requests_can_arrive_together(client):
    """Two servers both see no row and both insert: the second insert must not fail."""
    import userdb
    uid = 8_549_615_243
    real = userdb.conn

    class SeesNoRow:                      # makes the SELECT miss once, as on the other server
        def __init__(self, c): self.c, self.first = c, True
        def execute(self, sql, *a):
            if self.first and sql.startswith("SELECT * FROM users"):
                self.first = False
                return type("R", (), {"fetchone": lambda s: None})()
            return self.c.execute(sql, *a)
        def __getattr__(self, k): return getattr(self.c, k)

    userdb.ensure_user(uid, "First")
    from contextlib import contextmanager

    @contextmanager
    def racing():
        with real() as c:
            yield SeesNoRow(c)
    userdb.conn = racing
    try:
        u = userdb.ensure_user(uid, "Second")
    finally:
        userdb.conn = real
    assert u["user_id"] == uid


def test_deleting_a_word_with_a_broken_id(client, user):
    r = client.delete("/mywords/Uabc", headers=user[1])
    assert r.status_code < 500 and not r.json().get("deleted")
