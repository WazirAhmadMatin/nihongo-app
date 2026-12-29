"""The channel's post every 8 hours."""
import asyncio
import datetime as dt
import random

import pytest

import channel_posts as cp
import userdb, vocab


def at(h, m=0, day=10):
    return dt.datetime(2026, 12, day, h, m, tzinfo=dt.timezone.utc)


def test_five_slots_a_day():
    assert cp.hours() == [2, 5, 8, 11, 23]                         # 08:00-20:00 in Japan, every 3 hours
    assert cp.due_slot(at(14, 5)) is None                           # no 23:00 (Japan) post any more
    assert cp.due_slot(at(17, 30)) is None and cp.due_slot(at(20, 30)) is None
    assert cp.due_slot(at(11, 15))[0] == "2026-12-10@11"
    assert cp.due_slot(at(12, 59))[0] == "2026-12-10@11"        # a late run still posts
    assert cp.due_slot(at(0, 30))[0] == "2026-12-09@23"           # after midnight UTC: the 08:00 (Japan) slot
    assert cp.due_slot(at(23, 40))[0] == "2026-12-10@23"


def test_a_slot_late_in_the_day_posts_after_midnight(monkeypatch):
    monkeypatch.setenv("CHANNEL_POST_HOURS", "23")
    assert cp.due_slot(at(0, 30))[0] == "2026-12-09@23"


def test_the_days_plan():
    # Thursday 10 Dec 2026, Japan time 08 11 14 17 20
    plans = [cp.plan(cp.due_slot(at(h, 5, day=d))[2]) for h, d in ((23, 9), (2, 10), (5, 10), (8, 10), (11, 10))]
    assert [p[0] for p in plans] == ["word", "kanji", "blank", "phrase", "trio"]
    assert [p[1] for p in plans] == ["day"] * 5                    # no night look: readers are in every time zone
    assert cp.plan(at(11, 5, day=13))[0] == "week"                    # Sunday 20:00 in Japan


def test_quiz_polls_only_when_on(monkeypatch):
    monkeypatch.setenv("CHANNEL_POST_QUIZ", "1")
    assert cp.plan(at(8, 5))[0] == "quiz"


def test_words_are_not_repeated(client):
    rng = random.Random(1)
    seen = [cp.pick_word(rng)["id"] for _ in range(40)]
    assert len(set(seen)) == 40 and {i[:2] for i in seen} <= {"N5", "N4", "N3", "N2", "N1"} and len({i[:2] for i in seen}) >= 3


def test_post_texts():
    w = next(w for w in vocab.WORDS if w["id"] == "N5-0041")
    text = cp.word_post(w)
    assert "二【に】" in text and "2 (two)" in text and "#N5 #Time" in text and "دو" not in text
    q = cp.quiz_post(w)
    assert len(q["options"]) == 4 and all(len(o) <= 100 for o in q["options"])
    assert q["options"][q["correct"]] == "2 (two)" and "معنی" not in q["question"]


class FakeBot:
    username = "nihongo_test_bot"

    def __init__(self, fail=False):
        self.sent, self.fail = [], fail

    async def send_message(self, chat, text, **kw):
        if self.fail:
            raise RuntimeError("not enough rights")
        self.sent.append(("message", chat, text, kw))

    async def send_photo(self, chat, photo, **kw):
        if self.fail:
            raise RuntimeError("not enough rights")
        self.sent.append(("photo", chat, kw["caption"], kw))
        return type("Msg", (), {"message_id": len(self.sent)})()

    async def send_voice(self, chat, voice, **kw):
        self.sent.append(("voice", chat, kw["caption"], kw))

    async def send_poll(self, chat, q, opts, **kw):
        if self.fail:
            raise RuntimeError("not enough rights")
        self.sent.append(("poll", chat, q, kw))


def test_the_button_opens_the_app_on_the_posts_word_or_kanji():
    bot = FakeBot()
    bot.get_me = lambda: _me(has_main_web_app=True)
    link = lambda s: s[3]["reply_markup"].inline_keyboard[0][0].url
    word = asyncio.run(cp.post(bot, "word"))
    assert link(bot.sent[0]) == f"https://t.me/nihongo_test_bot?startapp=w_{word}"
    bot.sent.clear()
    ch = asyncio.run(cp.post(bot, "kanji"))
    assert link(bot.sent[0]) == f"https://t.me/nihongo_test_bot?startapp=k_{ord(ch):x}"
    bot.sent.clear()
    asyncio.run(cp.post(bot, "quiz"))                                   # a quiz must not lead to its answer
    assert link(bot.sent[0]) == "https://t.me/nihongo_test_bot?startapp=channel"


async def _me(**kw):
    return type("User", (), kw)()


def test_one_post_per_slot(client, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    bot = FakeBot()
    r = asyncio.run(cp.run(bot, at(11, 5)))
    assert r and r["slot"] == "2026-12-10@11" and bot.sent[0][0] == "photo" and bot.sent[0][1] == "@NihongoLandRN5"
    assert "?start=" in str(bot.sent[0][3]["reply_markup"])            # no main Mini App: through the bot's chat
    before = len(bot.sent)
    assert asyncio.run(cp.run(bot, at(11, 35))) is None and len(bot.sent) == before     # same slot: nothing
    asyncio.run(cp.run(bot, at(23, 5)))
    photos = [s for s in bot.sent if s[0] == "photo"]
    assert len(photos) == 2                                                          # one post per slot


def test_a_pause_ends_by_itself(client, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    bot = FakeBot()
    for day, h in ((24, 11), (24, 23), (25, 2), (25, 5), (25, 8), (25, 11)):          # Thu 20:00 to Fri 20:00 in Japan
        assert asyncio.run(cp.run(bot, at(h, 5, day=day))) is None
    assert not bot.sent
    r = asyncio.run(cp.run(bot, at(23, 5, day=25)))                                   # Sat 08:00 in Japan
    assert r["slot"] == "2026-12-25@23" and bot.sent


def test_a_failed_post_is_tried_again(client, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    with pytest.raises(RuntimeError):
        asyncio.run(cp.run(FakeBot(fail=True), at(2, 5, day=11)))
    bot = FakeBot()
    asyncio.run(cp.run(bot, at(2, 35, day=11)))
    assert bot.sent


def test_no_channel_no_posts(client, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "")
    assert asyncio.run(cp.run(FakeBot(), at(10, 5, day=12))) is None


def test_the_cron_endpoint_needs_the_key(client):
    assert client.get("/channel-posts/run").status_code == 403


def test_picture_cards_render():
    import io
    from PIL import Image
    import postcard
    rng = random.Random(3)
    for w in [cp.pick_word(rng) for _ in range(12)] + [next(w for w in vocab.WORDS if w["id"] == "N5-0041")]:
        im = Image.open(io.BytesIO(postcard.render(w, "nihongo_test_bot", rng)))
        assert im.size == (1080, 1350) and im.format == "JPEG"


def test_caption_is_short():
    w = next(w for w in vocab.WORDS if w["id"] == "N5-0041")
    c = cp.caption(w)
    assert "二【に】" in c and "2 (two)" in c and "#N5" in c and len(c) < 1024


def test_every_kind_posts_a_picture(client, monkeypatch):
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    monkeypatch.setattr(cp, "clip_bytes", lambda i: b"OggS")
    bot = FakeBot()
    for kind in ("word", "kanji", "blank", "trio", "week"):
        asyncio.run(cp.post(bot, kind, "night" if kind == "word" else "day"))
    kinds = [s[0] for s in bot.sent]
    assert kinds == ["photo", "voice", "photo", "photo", "photo", "photo"]   # the word can be heard
    assert bot.sent[1][3]["reply_to_message_id"] == 1                # the sound answers its picture
    assert "Kanji of the day" in bot.sent[2][2] and "KanjiVG" in bot.sent[2][2] and "KANJIDIC" in bot.sent[2][2]
    assert "tg-spoiler" in bot.sent[3][2]                           # the blank's answer is hidden
    assert "3 words" in bot.sent[4][2]
    assert "This week" in bot.sent[5][2]                            # enough words this week by now


def test_post_numbers_go_up(client):
    a, b = cp.next_number(), cp.next_number()
    assert b == a + 1


def test_every_recorded_clip_is_in_the_repo():
    import json, os
    for folder, ids in ((cp.AUDIO, {w["id"] for w in vocab.WORDS if w["example_jp"]}), (cp.PHRASE_AUDIO, {p["id"] for p in cp.phrases()})):
        voices = json.load(open(os.path.join(folder, "voices.json"), encoding="utf-8"))
        assert set(voices) == ids == {f[:-4] for f in os.listdir(folder) if f.endswith(".ogg")}
    split = json.load(open(os.path.join(cp.AUDIO, "split.json"), encoding="utf-8"))
    assert {w["id"] for w in vocab.WORDS if w["example_jp"]} == set(split)          # the app plays the word or its sentence alone


def test_clips_come_from_the_repo_when_not_deployed(monkeypatch, tmp_path):
    import json, urllib.request
    (tmp_path / "voices.json").write_text(json.dumps({"N1-0001": ["冥鳴ひまり"]}), encoding="utf-8")
    monkeypatch.setattr(cp, "AUDIO", str(tmp_path))
    asked = []

    class R:
        def __init__(self, url): asked.append(url)
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self): return b"OggS"
    monkeypatch.setattr(urllib.request, "urlopen", lambda url, timeout=0: R(url))
    assert cp.clip_bytes("N1-0001") == b"OggS" and asked[0].endswith("/backend/data/audio/N1-0001.ogg")
    assert cp.clip_bytes("N1-9999") is None and len(asked) == 1          # never recorded: not even asked


def test_kanji_cards():
    import io
    from PIL import Image
    import postcard
    w = next(w for w in vocab.WORDS if w["kanji"] == "故障")
    parts = postcard.kanji_parts(w, cp.kanji_data())
    assert [k for k, _ in parts] == ["故", "障"] and parts[0][1]["s"] == 9
    assert Image.open(io.BytesIO(postcard.render_kanji(w, parts, "b"))).size == (1080, 1350)


def test_voice_credit(monkeypatch, tmp_path):
    import json
    (tmp_path / "voices.json").write_text(json.dumps({"N5-0959": ["冥鳴ひまり", "青山龍星"]}), encoding="utf-8")
    monkeypatch.setattr(cp, "AUDIO", str(tmp_path))
    assert cp.voices_of("N5-0959") == ["冥鳴ひまり", "青山龍星"] and cp.voices_of("N5-0001") == []


def test_phrase_posts(client, monkeypatch):
    import io
    from PIL import Image
    import postcard
    monkeypatch.setenv("REQUIRED_CHANNEL", "@NihongoLandRN5")
    monkeypatch.setattr(cp, "clip_bytes", lambda *a: b"OggS")
    ready = cp.phrases()
    assert len(ready) >= 30 and all(p["status"] == "ok" for p in ready)
    for p in ready:                                                  # every card can be drawn
        assert Image.open(io.BytesIO(postcard.render_phrase(p, "b"))).size == (1080, 1350)
    bot = FakeBot()
    first = asyncio.run(cp.post(bot, "phrase"))
    second = asyncio.run(cp.post(bot, "phrase"))
    assert first != second                                           # in order, no repeats
    assert bot.sent[0][0] == "photo" and bot.sent[1][0] == "voice" and "#Phrase" in bot.sent[0][2]


def test_everyday_expressions_take_turns_with_the_rest(client):
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanphrase:%",))
    ready = cp.phrases()
    everyday = sum(p["category"] == "everyday" for p in ready)
    got = [cp.pick_phrase() for _ in range(2 * everyday + 4)]
    assert len({p["id"] for p in got}) == len(got)
    assert [p["category"] == "everyday" for p in got] == [True, False] * everyday + [False] * 4
    with userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key LIKE ?", ("chanphrase:%",))


def test_kansai_line_in_the_caption():
    ready = cp.phrases()
    assert sum("kansai" in p for p in ready) >= 60
    for p in ready:
        text = cp.phrase_caption(p)
        assert len(text) <= 1024, p["id"]                            # Telegram's limit under a picture
        assert ("In Kansai" in text) == ("kansai" in p), p["id"]
        if "kansai" in p:
            assert p["kansai"]["say"] != p["phrase"] and p["kansai"]["say"] in text and p["kansai"]["note"]


def test_phrase_data_is_clean():
    import subprocess, sys, os
    r = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "..", "..", "tools", "check_phrases.py")],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stdout


def test_kanji_of_the_day_goes_through_the_lessons_in_order(client):
    import kanji
    with cp.userdb.conn() as c:
        c.execute("DELETE FROM counters WHERE user_id=-1 AND key='chankanji:n'")
    assert [cp.next_kanji()[0] for _ in range(3)] == kanji.ORDER[:3] == ["日", "月", "木"]


def test_kanji_of_the_day_picture_and_caption():
    import io
    from PIL import Image
    import postcard
    k = cp.kanji_day_info("働")
    s = cp.kanji_strokes(k["hex"])
    assert s and len(s["s"]) == 13
    pts = postcard.svg_points(s["s"][0])
    assert len(pts) > 5 and all(0 <= x <= 109 and 0 <= y <= 109 for x, y in pts)
    assert Image.open(io.BytesIO(postcard.render_kanji_day(k, s, "b", number=3))).size == (1080, 1350)
    assert Image.open(io.BytesIO(postcard.render_kanji_day(k, None, "b"))).size == (1080, 1350)   # no strokes: still a card
    c = cp.kanji_day_caption(k, 3)
    assert "Kanji of the day · 働" in c and "13 strokes" in c and "ドウ" in c and len(c) < 1024


def test_join_screen_preview_shows_posts_and_real_count(client, monkeypatch):
    import channel
    with userdb.conn() as c:
        c.execute("DELETE FROM channel_log")
    channel.log_post("word", "N5-0037")
    channel.log_post("kanji", "日")
    channel.log_post("trio", "N5-0248,N5-0239,N5-0601")
    channel.log_post("word", "nope")                           # unknown: left out
    monkeypatch.setattr(channel, "members", lambda: 1234)
    d = client.get("/channel/preview").json()
    assert d["members"] == 1234                                # (the gate is off in tests: no channel name)
    assert [p["big"] for p in d["posts"]] == ["日本", "日", "水"]
    assert d["posts"][2]["en"] == "water" and d["posts"][2]["fa"] == "آب"


def test_christmas_and_new_year_looks_only_on_their_days(monkeypatch):
    import io
    import postcard
    from PIL import Image
    monkeypatch.delenv("CHANNEL_SEASON", raising=False)
    jst = lambda m, d, h=0: dt.datetime(2026, m, d, h, tzinfo=dt.timezone(dt.timedelta(hours=9)))
    assert postcard.season(jst(12, 1)) == postcard.season(jst(12, 26, 23)) == "xmas"
    assert postcard.season(jst(11, 30, 23)) == postcard.season(jst(1, 8)) == ""
    assert postcard.season(jst(12, 27)) == postcard.season(jst(1, 1)) == postcard.season(jst(1, 7, 23)) == "newyear"
    assert postcard.season(dt.datetime(2026, 12, 26, 16, tzinfo=dt.timezone.utc)) == "newyear"    # 27 Dec already in Japan
    monkeypatch.setenv("CHANNEL_SEASON", "off")
    assert postcard.season(jst(12, 24)) == ""
    w = next(w for w in vocab.WORDS if w["id"] == "N5-0041")
    plain = Image.open(io.BytesIO(postcard.render(w, "b", random.Random(1))))
    monkeypatch.setenv("CHANNEL_SEASON", "xmas")
    for theme in ("day", "night"):                                   # every cat, both looks
        for seed in range(6):
            assert Image.open(io.BytesIO(postcard.render(w, "b", random.Random(seed), theme=theme))).size == (1080, 1350)
    festive = Image.open(io.BytesIO(postcard.render(w, "b", random.Random(1))))
    assert plain.tobytes() != festive.tobytes()
    monkeypatch.setenv("CHANNEL_SEASON", "newyear")
    new_year = Image.open(io.BytesIO(postcard.render(w, "b", random.Random(1))))
    assert new_year.size == (1080, 1350) and new_year.tobytes() not in (plain.tobytes(), festive.tobytes())
    kanji = {"kanji": "議", "kw": "debate", "level": "N3", "strokes": 20, "on": ["ギ"], "kun": [], "words": []}
    for card in (postcard.render_week(vocab.WORDS[:8], "b"), postcard.render_trio(vocab.WORDS[:3], "b", number=1204),
                 postcard.render_blank(next(x for x in vocab.WORDS if x.get("example_target")), list("abcd"), "b"),
                 postcard.render_phrase(cp.phrases()[0], "b"),
                 postcard.render_kanji_day(kanji, cp.kanji_strokes("08b70"), "b")):
        assert Image.open(io.BytesIO(card)).size == (1080, 1350)


def test_the_bot_tries_telegram_once_more(monkeypatch):
    """Telegram not answering the first call of a cold server doesn't cost a channel post."""
    import asyncio

    import bot, main
    from telegram.error import InvalidToken, TimedOut

    class App:
        def __init__(self, fails):
            self.fails, self.calls = list(fails), 0

        async def initialize(self):
            self.calls += 1
            if self.fails:
                raise self.fails.pop(0)

    def start(*fails):
        app = App(fails)
        monkeypatch.setattr(bot, "build_app", lambda polling=True: app)
        monkeypatch.setattr(main, "_tg", {"app": None, "loop": None})
        return app

    app = start(TimedOut())
    assert asyncio.run(main._bot_app()) is app and app.calls == 2
    app = start(TimedOut(), TimedOut())
    with pytest.raises(TimedOut):
        asyncio.run(main._bot_app())
    assert app.calls == 2 and main._tg["app"] is None          # not kept half-started
    app = start(InvalidToken())                                # a wrong token won't get better
    with pytest.raises(InvalidToken):
        asyncio.run(main._bot_app())
    assert app.calls == 1
