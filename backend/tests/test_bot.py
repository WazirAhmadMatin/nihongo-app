"""The Telegram bot through the webhook, and the 15-minute scheduler."""
import time

import alerts, bot, main, userdb
from conftest import TG_CALLS


def update(n, text, uid):
    msg = {"message_id": n, "date": int(time.time()), "text": text,
           "chat": {"id": uid, "type": "private"}, "from": {"id": uid, "is_bot": False, "first_name": "M"}}
    if text.startswith("/"):
        msg["entities"] = [{"type": "bot_command", "offset": 0, "length": len(text.split()[0])}]
    return {"update_id": n, "message": msg}


def hook():
    return {"X-Telegram-Bot-Api-Secret-Token": main._webhook_secret()}


def replies_to(client, upd):
    n = len(TG_CALLS)
    assert client.post("/telegram/webhook", json=upd, headers=hook()).json()["ok"]
    return TG_CALLS[n:]


def test_webhook_needs_secret(client, user):
    uid, _ = user
    r = client.post("/telegram/webhook", json=update(1, "/start", uid),
                    headers={"X-Telegram-Bot-Api-Secret-Token": "wrong"})
    assert r.status_code == 403


def test_commands_answer(client, user):
    uid, _ = user
    for i, text in enumerate(["/start", "/help", "財布", "/quiz 2", "/today", "/stats", "/myid",
                              "/add 木漏れ日 こもれび sunlight through leaves", "/mywords"], 10):
        calls = replies_to(client, update(i, text, uid))
        assert any(ep in ("sendMessage", "sendPoll") for ep, _ in calls), f"no reply to {text}"
    myid = [p["text"] for ep, p in replies_to(client, update(99, "/myid", uid)) if ep == "sendMessage"]
    assert str(uid) in myid[0]


def test_bot_crash_alerts_admin_and_apologises(client, user, monkeypatch):
    uid, _ = user
    sent = []
    monkeypatch.setenv("ADMIN_CHAT_ID", "42")
    monkeypatch.setattr(alerts, "_send", sent.append)
    monkeypatch.setattr(alerts, "_last", {})
    monkeypatch.setattr(userdb, "stats", lambda *_: 1 / 0)
    calls = replies_to(client, update(200, "/stats", uid))
    assert sent and "ZeroDivisionError" in sent[0] and "/stats" in sent[0]
    assert any("Sorry" in p.get("text", "") for ep, p in calls if ep == "sendMessage")


def test_cron_needs_key_and_sends_once(client, user):
    uid, _ = user
    assert client.get("/cron").status_code == 403
    replies_to(client, update(300, "/start", uid))
    now = userdb.now_hhmm(userdb.get_user(uid))
    userdb.update_settings(uid, word_time=now, reminder_time=now)
    first = client.get("/cron", headers={"Authorization": "Bearer s3cret"}).json()
    second = client.get("/cron?key=s3cret").json()
    assert first["ok"] and first["words"] >= 1
    assert second["words"] == 0
