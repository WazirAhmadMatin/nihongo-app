"""Channel gate: only members of REQUIRED_CHANNEL use the app and the bot."""
import pytest

import bot, channel, userdb
from test_bot import update, replies_to


@pytest.fixture
def gate(monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "@nihongo_cat")
    monkeypatch.setenv("BOT_TOKEN", "123:abc")
    monkeypatch.delenv("ADMIN_CHAT_ID", raising=False)
    answers = {"member": False, "asked": 0}

    def ask(uid):
        answers["asked"] += 1
        return answers["member"]
    monkeypatch.setattr(channel, "_ask_telegram", ask)
    return answers


def test_off_with_an_empty_channel(client, user, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "")
    assert client.get("/me", headers=user[1]).status_code == 200


def test_the_default_channel(monkeypatch):
    monkeypatch.delenv("REQUIRED_CHANNEL", raising=False)
    assert channel.channel() == "@NihongoLandRN5" and channel.url() == "https://t.me/NihongoLandRN5"


def test_non_members_get_the_join_screen(client, user, gate):
    uid, h = user
    r = client.get("/me", headers=h)
    assert r.status_code == 403
    assert r.json()["detail"] == {"code": "join", "channel": "@nihongo_cat", "url": "https://t.me/nihongo_cat"}
    assert client.post("/quiz/start", json={"level": "N5"}, headers=h).status_code == 403
    assert client.post("/channel/check", headers=h).json()["member"] is False
    gate["member"] = True
    assert client.post("/channel/check", headers=h).json()["member"] is True
    asked = gate["asked"]
    assert client.get("/me", headers=h).status_code == 200
    assert client.get("/stats", headers=h).status_code == 200
    assert gate["asked"] == asked                      # remembered: no new question to Telegram


def test_members_are_checked_again_later(client, user, gate):
    uid, h = user
    gate["member"] = True
    assert client.get("/me", headers=h).status_code == 200
    with userdb.conn() as c:
        c.execute("UPDATE users SET member_at=? WHERE user_id=?", (1.0, uid))   # long ago
    gate["member"] = False                             # left the channel
    assert client.get("/me", headers=h).status_code == 403


def test_owner_and_telegram_trouble_let_people_in(client, user, gate, monkeypatch):
    uid, h = user
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    assert client.get("/me", headers=h).status_code == 200
    monkeypatch.delenv("ADMIN_CHAT_ID")
    monkeypatch.setattr(channel, "_ask_telegram", lambda uid: None)
    assert client.get("/me", headers=h).status_code == 200


def test_the_bot_asks_non_members_to_join(client, user, gate, monkeypatch):
    uid, _ = user
    state = {"member": False}

    async def member(ctx, u, fresh=False):
        return state["member"]
    monkeypatch.setattr(bot, "_member", member)
    calls = replies_to(client, update(9001, "/today", uid))
    sent = [p for ep, p in calls if ep == "sendMessage"]
    assert len(sent) == 1 and "@nihongo_cat" in sent[0]["text"]          # the join message only
    assert "join:check" in str(sent[0]["reply_markup"]) and "t.me/nihongo_cat" in str(sent[0]["reply_markup"])
    cb = {"update_id": 9002, "callback_query": {"id": "1", "data": "join:check", "chat_instance": "x",
          "from": {"id": uid, "is_bot": False, "first_name": "M"},
          "message": {"message_id": 5, "date": 0, "chat": {"id": uid, "type": "private"}, "text": "j"}}}
    calls = replies_to(client, cb)
    assert any(ep == "answerCallbackQuery" and p.get("show_alert") for ep, p in calls)       # not yet
    state["member"] = True
    calls = replies_to(client, {**cb, "update_id": 9003})
    assert any(ep == "editMessageText" for ep, p in calls)
    calls = replies_to(client, update(9004, "/today", uid))
    assert not any("@nihongo_cat" in str(p.get("text", "")) for ep, p in calls)            # in: normal answers


def test_a_network_blip_is_tried_again_before_alerting(monkeypatch):
    import io, json, urllib.error, urllib.request
    import alerts
    monkeypatch.setenv("BOT_TOKEN", "x")
    monkeypatch.setattr(channel.time, "sleep", lambda s: None)
    reports = []
    monkeypatch.setattr(alerts, "report", lambda *a, **k: reports.append(a))
    calls = []

    class Ok(io.BytesIO):
        def __enter__(self): return self
        def __exit__(self, *a): pass

    def flaky(url, timeout=0):
        calls.append(url)
        if len(calls) == 1:
            raise urllib.error.URLError(OSError(99, "Cannot assign requested address"))
        return Ok(json.dumps({"result": {"status": "member"}}).encode())
    monkeypatch.setattr(urllib.request, "urlopen", flaky)
    assert channel._ask_telegram(5) is True and len(calls) == 2 and not reports

    def down(url, timeout=0):
        raise urllib.error.URLError(OSError(99, "Cannot assign requested address"))
    monkeypatch.setattr(urllib.request, "urlopen", down)
    channel._trouble.clear()
    assert channel._ask_telegram(5) is None and not reports           # one failed check: only logged
    assert channel._ask_telegram(6) is None and not reports
    assert channel._ask_telegram(7) is None and len(reports) == 1     # keeps happening: the owner hears


def test_bot_gate_lets_people_in_on_a_timeout_without_alerting(monkeypatch):
    import asyncio
    import alerts
    import bot
    from telegram.error import BadRequest, TimedOut
    monkeypatch.setenv("BOT_TOKEN", "x")
    monkeypatch.setenv("REQUIRED_CHANNEL", "@chan")
    monkeypatch.setattr(channel, "_recent", lambda uid: False)
    monkeypatch.setattr(channel, "remember", lambda uid, ok: None)
    real_sleep = asyncio.sleep
    monkeypatch.setattr(asyncio, "sleep", lambda s: real_sleep(0))
    reports = []
    monkeypatch.setattr(alerts, "report", lambda *a, **k: reports.append((a, k)))
    channel._trouble.clear()

    class Member:
        status, is_member = "member", None

    class Bot:
        def __init__(self, errors): self.errors, self.calls = list(errors), 0
        async def get_chat_member(self, chat, uid, **kw):
            self.calls += 1
            if self.errors:
                raise self.errors.pop(0)
            return Member()

    class Ctx:
        def __init__(self, b): self.bot = b

    b = Bot([TimedOut()])                                     # one timeout, then an answer
    assert asyncio.run(bot._member(Ctx(b), 5)) is True and b.calls == 2 and not reports
    b = Bot([TimedOut(), TimedOut()])                         # no answer twice: let in, no alert yet
    assert asyncio.run(bot._member(Ctx(b), 5)) is True and not reports
    b = Bot([BadRequest("User not found")])
    assert asyncio.run(bot._member(Ctx(b), 5)) is False and not reports
    b = Bot([BadRequest("Member list is inaccessible")])     # a real rights problem: alert at once
    assert asyncio.run(bot._member(Ctx(b), 5)) is True and len(reports) == 1
    assert "admin" in reports[0][1]["detail"]
