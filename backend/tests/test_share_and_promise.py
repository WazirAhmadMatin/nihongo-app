"""The first mini lesson, the 7-day promise and the progress card."""
import share
import userdb
import home


def test_mini_lesson_words_count_as_known(client, user):
    uid, h = user
    r = client.post("/onboard", json={"goal": "N5", "minutes": 10,
                                      "first": {"N5-0603": True, "N5-0601": True, "N5-0037": False}}, headers=h)
    assert r.status_code == 200
    s = client.get("/me", headers=h).json()["home"]
    assert s["known"] == 2
    assert s["promise"] == {"kind": "words", "day": 1, "days": 7, "have": 2, "need": 50}
    q = client.get("/review/queue?limit=30", headers=h).json()["items"]
    assert "N5-0037" in [it["word"]["id"] for it in q]               # the missed one waits in review


def test_kana_promise_and_promise_ends_after_7_days(client, user):
    uid, h = user
    client.post("/onboard", json={"goal": "kana", "minutes": 10}, headers=h)
    p = client.get("/me", headers=h).json()["home"]["promise"]
    assert p["kind"] == "kana" and p["have"] == 0 and p["need"] > 10
    with userdb.conn() as c:
        home._set(c, uid, "onboard_day", userdb.today(userdb.get_user(uid)).toordinal() - 7)
    assert client.get("/me", headers=h).json()["home"]["promise"] is None


def test_share_card_is_sent_to_your_chat(client, user, monkeypatch):
    uid, h = user
    sent = {}
    monkeypatch.setattr(share, "send_photo", lambda chat, png, text: sent.update(chat=chat, png=png, text=text) or True)
    r = client.post("/share/progress", headers=h).json()
    assert r["ok"] and sent["chat"] == uid and sent["png"][:4] == b"\x89PNG" and "t.me/" in sent["text"]
    monkeypatch.setattr(share, "send_photo", lambda *a: False)
    assert client.post("/share/progress", headers=h).status_code == 503
