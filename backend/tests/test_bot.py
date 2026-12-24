"""The Telegram bot through the webhook, and the 15-minute scheduler."""
import time

import alerts, bot, main, userdb
from conftest import TG_CALLS, TG_BLOCKED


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
        assert any(ep in ("sendMessage", "sendPoll", "sendPhoto", "sendAnimation") for ep, _ in calls), f"no reply to {text}"
    myid = [p["text"] for ep, p in replies_to(client, update(99, "/myid", uid)) if ep == "sendMessage"]
    assert str(uid) in myid[0]


def _app_link(calls):
    """The address behind the first button of the bot's last message"""
    import json
    marks = [p["reply_markup"] for _, p in calls if p.get("reply_markup")]
    mark = json.loads(marks[-1]) if isinstance(marks[-1], str) else marks[-1]
    return mark["inline_keyboard"][0][0]["web_app"]["url"]


def test_start_buttons_open_what_they_say(client, user, monkeypatch):
    uid, _ = user
    assert _app_link(replies_to(client, update(120, "/today", uid))).endswith("#review")      # new words wait
    monkeypatch.setattr(bot.deck, "queue", lambda *a, **k: {"due": 0, "new": 0, "missed": 0, "done_today": 9, "later": 0, "kinds": {}, "items": []})
    assert "#" not in _app_link(replies_to(client, update(121, "/today", uid)))               # nothing to review: Today
    # from a channel post through the bot's chat: the word itself
    assert _app_link(replies_to(client, update(122, "/start w_N5-0001", uid))).endswith("#w_N5-0001")
    assert "#" not in _app_link(replies_to(client, update(123, "/start channel", uid)))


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



def test_scheduled_messages_are_gone(client, user):
    assert client.get("/cron?key=s3cret").status_code in (404, 405)
    uid, _ = user
    for i, cmd in enumerate(["/time word 08:00", "/reminders off"], 400):
        assert not [c for c in replies_to(client, update(i, cmd, uid)) if c[0] == "sendMessage"]


def test_persian_users_get_persian_replies(client, user):
    import re
    uid, _ = user
    calls = replies_to(client, update(500, "/language fa", uid))
    assert userdb.get_user(uid)["lang"] == "fa"
    fa = re.compile(r"[؀-ۿ]")
    for i, text in enumerate(["/start", "/help", "/today", "/stats", "/settings", "財布", "/quiz 1"], 510):
        for ep, p in replies_to(client, update(i, text, uid)):
            body = p.get("text") or p.get("question") or ""
            if ep in ("sendMessage", "sendPoll"):
                assert fa.search(body), f"{text}: {body[:80]}"
            if ep == "sendPoll":
                options = [o if isinstance(o, str) else o.get("text") for o in p["options"]]
                assert all(fa.search(o) for o in options), options
    replies_to(client, update(530, "/language en", uid))
    assert userdb.get_user(uid)["lang"] == "en"


def test_admin_numbers_only_for_the_owner(client, user, monkeypatch):
    uid, _ = user
    replies_to(client, update(200, "/start", uid))
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(201, "/admin", uid)) if c[0] == "sendMessage"]   # not the owner: silence
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    sent = [p for ep, p in replies_to(client, update(202, "/admin", uid)) if ep == "sendMessage"]
    assert sent and "Users: <b>" in sent[0]["text"] and "Newest" in sent[0]["text"]
    assert "Opening the app" in sent[0]["text"] and "Most tapped" in sent[0]["text"] and "Came back next day" in sent[0]["text"]
    n = userdb.app_numbers()
    assert n["users"] >= 1 and n["new_today"] >= 1 and isinstance(n["latest"], list)


def button(n, data, uid, text):
    """A tap on an inline button under a bot message with this text."""
    chat = {"id": uid, "type": "private"}
    msg = {"message_id": 500 + n, "date": int(time.time()), "chat": chat,
           "from": {"id": 1, "is_bot": True, "first_name": "Bot"}, "text": text}
    return {"update_id": n, "callback_query": {"id": str(n), "chat_instance": "x", "data": data, "message": msg,
                                               "from": {"id": uid, "is_bot": False, "first_name": "M"}}}


def test_broadcast_owner_only_with_preview_and_languages(client, user, monkeypatch):
    uid, _ = user
    fa_uid = uid + 7
    replies_to(client, update(300, "/start", uid))
    replies_to(client, update(301, "/start", fa_uid))
    userdb.update_settings(fa_uid, lang="fa")
    text = "The app is updated!\n---\nبرنامه به‌روز شد!"
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(302, f"/broadcast {text}", uid)) if c[0] == "sendMessage"]
    assert not [c for c in replies_to(client, button(303, "bc:send", uid, text)) if c[0] == "sendMessage"]
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    pv = [p for ep, p in replies_to(client, update(304, f"/broadcast {text}", uid)) if ep == "sendMessage"]
    assert "Preview below" in pv[0]["text"] and pv[1]["text"] == text and "reply_markup" in pv[1]
    assert "reply_parameters" not in pv[1]                                  # not a reply: the buttons carry it
    cancel = [p for ep, p in replies_to(client, button(305, "bc:cancel", uid, text)) if ep == "sendMessage"]
    assert len(cancel) == 1 and "Nothing was sent" in cancel[0]["text"]
    calls = replies_to(client, button(306, "bc:send", uid, text))
    got = {}
    for ep, p in calls:
        if ep == "sendMessage":
            got.setdefault(p["chat_id"], p["text"])                     # first message each user got
    assert got[uid] == "The app is updated!" and got[fa_uid] == "برنامه به‌روز شد!"
    assert any(ep == "editMessageReplyMarkup" for ep, p in calls)            # buttons gone: no double send
    report = [p["text"] for ep, p in calls if ep == "sendMessage" and "Sent to" in p["text"]][0]
    assert "Blocked" not in report and "• M" in report                        # names, not just a count


def test_broadcast_names_who_blocked_and_admin_counts_it(client, user, monkeypatch):
    uid, _ = user
    gone = uid + 9
    replies_to(client, update(320, "/start", uid))
    replies_to(client, update(321, "/start", gone))
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    TG_BLOCKED.add(gone)
    try:
        calls = replies_to(client, button(322, "bc:send", uid, "Hello"))
    finally:
        TG_BLOCKED.discard(gone)
    report = [p["text"] for ep, p in calls if ep == "sendMessage" and "Sent to" in p["text"]][0]
    assert "Blocked the bot: 1" in report and report.count("• ") >= 2
    assert userdb.get_user(gone)["blocked_at"]
    admin = [p["text"] for ep, p in replies_to(client, update(323, "/admin", uid)) if ep == "sendMessage"][0]
    assert "Blocked the bot: 1" in admin
    replies_to(client, update(324, "/start", gone))                          # they came back
    assert not userdb.get_user(gone)["blocked_at"]


def test_stickers_pack_is_made_by_the_owner_and_used(client, user, monkeypatch):
    """The owner's /stickers creates the cat sticker pack; /start then sends the hello sticker."""
    import bot
    from conftest import TG_CALLS
    uid, _ = user
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    bot._stickers.update(ids=None, checked=0.0)
    made = {}

    async def fake_get(self, name, **kw):
        if not made:
            raise RuntimeError("Stickerset_invalid")
        from types import SimpleNamespace
        return SimpleNamespace(stickers=[SimpleNamespace(file_id=f"F{i}") for i in range(8)])

    async def fake_create(self, user_id, name, title, stickers, **kw):
        made.update(user=user_id, name=name, n=len(stickers), emoji=[s.emoji_list for s in stickers])
        return True
    monkeypatch.setattr(bot.Bot if hasattr(bot, "Bot") else __import__("telegram").Bot, "get_sticker_set", fake_get)
    monkeypatch.setattr(__import__("telegram").Bot, "create_new_sticker_set", fake_create)
    TG_CALLS.clear()
    replies_to(client, update(9201, "/stickers", uid))
    assert made["user"] == uid and made["n"] == 8 and made["name"].startswith("nihongo_cat_by_")
    assert any(ep == "sendSticker" and p.get("sticker") == "F0" for ep, p in TG_CALLS)       # the hello sticker
    assert any("addstickers/nihongo_cat_by_" in str(p.get("text", "")) for ep, p in TG_CALLS)
    TG_CALLS.clear()
    replies_to(client, update(9202, "/start", uid))
    calls = [(ep, p) for ep, p in TG_CALLS if ep != "getMe"]
    assert calls[0][0] == "sendAnimation"                                                  # the welcome card, waving
    assert calls[0][1]["animation"].endswith("/welcome.mp4") and "Open the app" in str(calls[0][1]["reply_markup"])
    assert "sendPhoto" not in [ep for ep, _ in calls]                                     # not twice
    bot._stickers.update(ids=None, checked=0.0)


def test_no_sticker_pack_no_problem(client, user):
    import bot
    from conftest import TG_CALLS
    uid, _ = user
    bot._stickers.update(ids=None, checked=0.0)
    TG_CALLS.clear()
    replies_to(client, update(9203, "/start", uid))
    assert "sendAnimation" in [ep for ep, _ in TG_CALLS]                                  # the welcome still comes
    bot._stickers.update(ids=None, checked=0.0)


def test_welcome_falls_back_to_the_still_card(client, user, monkeypatch):
    """Telegram can't fetch the waving cat: the still card comes instead, with the same button."""
    import telegram
    from conftest import TG_CALLS
    uid, _ = user

    async def broken(*a, **k):
        raise telegram.error.BadRequest("Wrong file identifier/http url specified")
    monkeypatch.setattr(telegram.Message, "reply_animation", broken)
    TG_CALLS.clear()
    replies_to(client, update(9204, "/start", uid))
    photos = [p for ep, p in TG_CALLS if ep == "sendPhoto"]
    assert len(photos) == 1 and photos[0]["photo"].endswith("/welcome.jpg") and "Open the app" in str(photos[0]["reply_markup"])


def test_givehearts_only_for_the_owner(client, user, monkeypatch):
    import userdb
    uid, _ = user
    other = uid + 7
    userdb.ensure_user(other, "Friend", "Friend_Cat")
    monkeypatch.setattr(userdb, "HEARTS_MAX", 10)
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(301, f"/givehearts {other}", uid)) if c[0] == "sendMessage"]
    assert userdb.hearts(other)["hearts"] == 10
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    sent = [p for ep, p in replies_to(client, update(302, f"/givehearts {other}", uid)) if ep == "sendMessage"]
    assert userdb.hearts(other)["hearts"] == 110
    assert any(p.get("chat_id") == other and "100" in p["text"] for p in sent)       # the friend is told
    assert any(p.get("chat_id") == uid and "110" in p["text"] for p in sent)         # and so is the owner
    replies_to(client, update(305, "/givehearts @friend_cat 5", uid))          # by username, any case
    assert userdb.hearts(other)["hearts"] == 115
    replies_to(client, update(306, "/givehearts Friend_Cat", uid))
    assert userdb.hearts(other)["hearts"] == 215
    sent = [p for ep, p in replies_to(client, update(303, "/givehearts 5 20", uid)) if ep == "sendMessage"]
    assert "No user" in sent[-1]["text"]
    sent = [p for ep, p in replies_to(client, update(307, "/givehearts @nobody_here", uid)) if ep == "sendMessage"]
    assert "No user" in sent[-1]["text"]
    sent = [p for ep, p in replies_to(client, update(304, "/givehearts", uid)) if ep == "sendMessage"]
    assert "Usage" in sent[-1]["text"]


def test_givehearts_all_gives_everyone_once(client, user, monkeypatch):
    uid, _ = user
    a, b = uid + 11, uid + 12
    userdb.ensure_user(a, "A", None)
    userdb.ensure_user(b, "B", None)
    monkeypatch.setattr(userdb, "HEARTS_MAX", 10)
    userdb.change_hearts(a, -4)                                                    # 6 left
    userdb.gift_hearts(b, 5)                                                       # 15
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(401, "/givehearts all 20", uid)) if c[0] == "sendMessage"]
    assert not [c for c in replies_to(client, button(402, f"gh:20:{bot._gift_campaign()}", uid, "x"))
                if c[0] == "sendMessage"]                                           # strangers can't tap Give
    assert userdb.hearts(a)["hearts"] == 6
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    sent = [p for ep, p in replies_to(client, update(403, "/givehearts all 20", uid)) if ep == "sendMessage"]
    assert userdb.hearts(a)["hearts"] == 6                                         # a preview changes nothing
    keys = str(sent[-1]["reply_markup"])
    data = f"gh:20:{bot._gift_campaign()}"
    assert data in keys and "gh:cancel" in keys
    replies_to(client, button(404, "gh:cancel", uid, sent[-1]["text"]))
    assert userdb.hearts(a)["hearts"] == 6
    sent = [p for ep, p in replies_to(client, button(405, data, uid, sent[-1]["text"])) if ep == "sendMessage"]
    assert userdb.hearts(a)["hearts"] == 26 and userdb.hearts(b)["hearts"] == 35 and userdb.hearts(uid)["hearts"] >= 30
    assert "Gave 20 hearts" in sent[-1]["text"]
    assert not any(p.get("chat_id") == a for p in sent)                            # users aren't messaged
    sent = [p for ep, p in replies_to(client, button(406, data, uid, "x")) if ep == "sendMessage"]
    assert userdb.hearts(a)["hearts"] == 26 and "skipped" in sent[-1]["text"]      # a second tap gives nothing
    sent = [p for ep, p in replies_to(client, update(407, "/givehearts all 20", uid)) if ep == "sendMessage"]
    assert "already given" in sent[-1]["text"] and "reply_markup" not in sent[-1]
    sent = [p for ep, p in replies_to(client, update(408, "/givehearts all lots", uid)) if ep == "sendMessage"]
    assert "between 1 and 10000" in sent[-1]["text"]


def test_user_record_only_for_the_owner(client, user, monkeypatch):
    """/user <@username or id>: one person's history, for the owner only."""
    import analytics, vocab
    uid, _ = user
    other = uid + 31
    replies_to(client, update(700, "/start", uid))
    userdb.ensure_user(other, "Rita", "Safari_Rita")
    w1, w2 = vocab.filter_words("N5")[:2]
    userdb.record_quiz(other, w1["id"], True, "quiz:meaning")
    userdb.record_quiz(other, w2["id"], False, "bot:poll")
    analytics.visit(other)
    analytics.record(other, [{"name": "screen", "detail": "kanji"}, {"name": "tap", "detail": "home: Start"},
                             {"name": "anime_play", "detail": ""}])
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid + 1))
    assert not [c for c in replies_to(client, update(701, "/user @Safari_Rita", uid)) if c[0] == "sendMessage"]
    monkeypatch.setenv("ADMIN_CHAT_ID", str(uid))
    import home
    home.onboard(other, "N5", 15, "21:00", None)
    userdb.update_settings(other, lang="fa")
    for i, who in enumerate(["@safari_rita", str(other)], 702):
        sent = [p for ep, p in replies_to(client, update(i, f"/user {who}", uid)) if ep == "sendMessage"]
        assert len(sent) == 2
        st = sent[1]["text"]
        assert "App language: Persian" in st and "Goal (first-run answer): N5" in st and "15 new words a day" in st
        assert "Reminders: on · reminder time 21:00" in st and "Time zone:" in st
        t = sent[0]["text"]
        assert "Rita (@Safari_Rita)" in t and str(other) in t
        assert "Answers: 2 (50% right)" in t and "Days studied: 1" in t and "Streak: 1 now" in t
        assert "app quizzes 1 (1 right)" in t and "bot polls 1 (0 right)" in t
        assert "N5: " in t and "kanji 1" in t and "home: Start 1" in t
        assert "1 plays and taps" in t and "Days the app was opened: 1" in t and "Hearts:" in t
    miss = [p for ep, p in replies_to(client, update(710, "/user rit", uid)) if ep == "sendMessage"][0]["text"]
    assert "Did you mean" in miss and f"/user {other}" in miss
    usage = [p for ep, p in replies_to(client, update(711, "/user", uid)) if ep == "sendMessage"][0]["text"]
    assert "Usage" in usage
