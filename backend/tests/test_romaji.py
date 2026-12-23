"""Rōmaji for N5 words: kana conversion, quiz options, and fill-in-the-blank sentences without the answer."""
import random

import main, romaji, vocab
from quizlib import make_choice_details


def test_kana_to_romaji():
    r = romaji.to_romaji
    assert [r(x) for x in ("がっこう", "コーヒー", "きっぷ", "しゃしん", "まっちゃ", "きんえん", "のみましょう")] == \
        ["gakkou", "koohii", "kippu", "shashin", "matcha", "kin'en", "nomimashou"]
    assert r("飲む") is None


def test_n5_questions_carry_romaji_but_never_the_answer(client, user):
    uid, h = user
    for mode in ("meaning", "reverse", "reading", "cloze"):
        card = client.post("/quiz/start", json={"level": "N5", "mode": mode, "total": 1}, headers=h).json()
        ro = card["roma"]
        assert len(ro["choices"]) == 4
        if mode == "reading":
            assert "word" not in ro                          # the reading is the question
        if mode == "cloze" and "sentence" in ro:
            ans = romaji.example(card["id"])["target"].lower()
            assert ans not in " ".join(ro["sentence"]).lower()
        if mode != "meaning":
            assert sum(c is not None for c in ro["choices"]) >= 3
        client.post("/quiz/stop", headers=h)
    card = client.post("/quiz/start", json={"level": "N4", "mode": "meaning", "total": 1}, headers=h).json()
    assert "roma" not in card


def test_options_and_examples_mostly_have_romaji():
    random.seed(5)
    n = miss = 0
    for w in random.sample([x for x in vocab.WORDS if x["level"] == "N5"], 150):
        for mode in ("reverse", "reading", "cloze"):
            if main.mode_pool([w], mode):
                ch = main.quiz_romaji(w, mode, make_choice_details(w, mode))["choices"]
                n, miss = n + len(ch), miss + ch.count(None)
    assert miss <= n * .02
    assert vocab.public(next(w for w in vocab.WORDS if w["kanji"] == "(お)さら"))["example_romaji"] == "Osara o aratte kudasai."
    assert sum("example_romaji" in vocab.public(w) for w in vocab.WORDS if w["level"] == "N5" and w["example_jp"]) > 1000


def test_romaji_setting_is_saved(client, user):
    uid, h = user
    assert client.get("/me", headers=h).json()["user"]["romaji"] == 0
    assert client.put("/me/settings", json={"romaji": True}, headers=h).status_code == 200
    assert client.get("/me", headers=h).json()["user"]["romaji"] == 1
