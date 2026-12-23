"""Repeated mistakes: what counts as one, and the PDF the bot sends."""
import datetime as dt

import kanji
import mistakes
import share
import userdb


def miss(uid, item_id, n):
    for _ in range(n):
        userdb.record_quiz(uid, item_id, False)


def test_only_what_was_missed_twice_counts_and_the_most_missed_comes_first(client, user):
    uid, h = user
    miss(uid, "N5-0001", 1)
    miss(uid, "N5-0002", 2)
    miss(uid, "N5-0003", 4)
    miss(uid, "G-N5-001", 3)                                     # grammar isn't in this list
    found = mistakes.repeated(uid)
    assert [(w["id"], n) for w, n in found["words"]] == [("N5-0003", 4), ("N5-0002", 2)]
    assert client.get("/mistakes", headers=h).json() == {"words": 2, "kanji": 0, "least": 2}


def test_kanji_reviews_and_kanji_quizzes_count_together(client, user):
    uid, h = user
    userdb.grade(uid, "K:日", 0)
    assert client.get("/mistakes", headers=h).json()["kanji"] == 0
    client.post("/kanji/quiz/answer", json={"correct": False, "kanji": "日"}, headers=h)
    client.post("/kanji/quiz/answer", json={"correct": True, "kanji": "月"}, headers=h)
    assert mistakes.repeated(uid)["kanji"] == [("日", 2)]


def test_a_word_mastered_since_is_left_out_until_missed_again(user):
    uid, _ = user
    miss(uid, "N5-0002", 2)
    userdb.grade(uid, "N5-0002", 2)
    assert len(mistakes.repeated(uid)["words"]) == 1
    with userdb.conn() as c:
        c.execute("UPDATE cards SET ivl=60 WHERE user_id=? AND word_id='N5-0002'", (uid,))
    assert mistakes.repeated(uid)["words"] == []
    miss(uid, "N5-0002", 1)
    assert len(mistakes.repeated(uid)["words"]) == 1


def test_the_bot_sends_words_and_kanji_as_separate_pdfs(client, user, monkeypatch):
    uid, h = user
    sent = {}
    monkeypatch.setattr(share, "send_file", lambda chat, pdf, text, name: sent.update(chat=chat, pdf=pdf, text=text, name=name) or True)
    assert client.post("/mistakes/pdf?part=words", headers=h).status_code == 404 and not sent
    assert client.post("/mistakes/pdf?part=all", headers=h).status_code == 422
    miss(uid, "N5-0002", 2)
    mine = userdb.add_my_word(uid, "猫舌 🐱", "ねこじた", "someone who can't eat <hot> food")
    miss(uid, mine["id"], 3)
    for _ in range(2):
        userdb.grade(uid, "K:日", 0)
    for lang, part, n, says in (("en", "words", 2, "2 words"), ("fa", "words", 2, "۲ واژه"),
                                ("en", "kanji", 1, "1 kanji"), ("fa", "kanji", 1, "۱ کانجی")):
        userdb.update_settings(uid, lang=lang)
        assert client.post(f"/mistakes/pdf?part={part}", headers=h).json() == {"ok": True, "count": n}
        assert sent["chat"] == uid and sent["pdf"][:5] == b"%PDF-" and part in sent["name"] and says in sent["text"]

    def blocked(*a):
        raise OSError("403")
    monkeypatch.setattr(share, "send_file", blocked)
    assert client.post("/mistakes/pdf?part=kanji", headers=h).status_code == 503


def test_a_long_list_runs_over_many_pages(user):
    import vocab
    for lang, part, found in (("en", "words", [(w, 3) for w in vocab.WORDS[:80]]), ("fa", "kanji", [(ch, 2) for ch in list(kanji.K)[:60]])):
        pdf = mistakes.render(part, found, lang, dt.date(2026, 12, 23))
        pages = pdf.count(b"/Type /Page\n")
        assert pages >= 4 and pdf.count(b"https://t.me/NihongoVocabBot") == pages      # the bot's signature on each


def test_persian_calendar():
    assert mistakes.persian_date(dt.date(2026, 12, 23)) == (1405, 10, 2)
    assert mistakes.persian_date(dt.date(2026, 3, 21)) == (1405, 1, 1)
    assert mistakes.persian_date(dt.date(2025, 3, 20)) == (1403, 12, 30)       # a leap year's last day
