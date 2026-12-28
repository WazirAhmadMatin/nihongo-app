import vocab
from quizlib import make_choice_details


def test_senses_of_one_word_never_mark_each_other_wrong():
    """すみません means "thank you, sorry" and "excuse me": as a wrong choice the other one would be right too."""
    from collections import defaultdict
    groups = defaultdict(list)
    for w in vocab.WORDS:
        groups[(w["kanji"], w["level"])].append(w)
    twins = [g for g in groups.values() if len(g) > 1]
    assert twins
    for g in twins[:40]:
        for w in g:
            other = {x["id"] for x in g} - {w["id"]}
            for mode in ("meaning", "reverse", "reading"):
                for _ in range(5):
                    picks = make_choice_details(w, mode)
                    assert not [c for c in picks if not c["correct"] and c.get("word_id") in other]


def test_sense_numbers_are_not_shown():
    import re
    assert not [w["id"] for w in vocab.WORDS if re.search("[①-⑳]", w["kanji"])]


# ── harder options ──
import random
import conj, readings
from quizlib import _script, mode_pool


def test_conjugation():
    v = lambda k, g: {"kanji": k, "reading": "", "verb_group": g, "pos_list": ["verb"]}
    assert conj.inflect(v("書く", 1), "te") == "書いて" and conj.inflect(v("行く", 1), "ta") == "行った"
    assert conj.inflect(v("飲む", 1), "mashou") == "飲みましょう" and conj.inflect(v("泳ぐ", 1), "te") == "泳いで"
    assert conj.inflect(v("食べる", 2), "nai") == "食べない" and conj.inflect(v("来る", 3), "nai") == "来ない"
    assert conj.inflect(v("する", 3), "zu") == "せず" and conj.inflect(v("ある", 1), "nai") == "ない"
    assert conj.inflect(v("振る", 1), "pass_te") == "振られて"
    suru = {"kanji": "勉強", "reading": "べんきょう", "verb_group": 3, "pos_list": ["noun", "verb"]}
    assert conj.inflect(suru, "masu") == "勉強します"
    i = {"kanji": "高い", "reading": "たかい", "verb_group": None, "pos_list": ["i-adjective"]}
    assert conj.inflect(i, "i_katta") == "高かった" and conj.form_of(i, "高くて") == "i_kute"


def test_fill_in_the_blank_options_share_the_answers_form():
    """飲みましょう among 買いましょう / 作りましょう…: grammar never gives the answer away"""
    random.seed(1)
    pool = [w for w in mode_pool(vocab.WORDS, "cloze") if conj.form_of(w, w["example_target"])]
    same = 0
    for w in random.sample(pool, 150):
        f = conj.form_of(w, w["example_target"])
        wrong = [c for c in make_choice_details(w, "cloze") if not c["correct"]]
        same += all(c["word_id"] in vocab.BY_ID and conj.form_of(vocab.BY_ID[c["word_id"]], c["text"]) == f for c in wrong)
    assert same / 150 > 0.9


def test_reading_traps_use_other_real_readings_but_never_a_correct_one():
    w = next(x for x in vocab.WORDS if x["kanji"] == "外来")
    alts = {a[0] for a in readings.alt_readings(w["kanji"], w["reading"])}
    assert "げらい" in alts and "そとらい" in alts and "がいらい" not in alts
    # 上手 is also read うわて: never offered as wrong
    assert "うわて" not in {a[0] for a in readings.alt_readings("上手", "じょうず")}
    for _ in range(20):
        opts = make_choice_details(w, "reading")
        assert sum(c["correct"] for c in opts) == 1 and all(c["why"] for c in opts if not c["correct"])


def test_reverse_options_share_the_answers_script():
    random.seed(2)
    for w in random.sample(mode_pool(vocab.WORDS, "reverse"), 120):
        opts = make_choice_details(w, "reverse")
        assert _script(w["kanji"]) in {_script(c["text"]) for c in opts if not c["correct"]}


def test_options_include_look_and_sound_alikes_but_never_the_same_word():
    import random
    from vocab import WORDS, BY_ID
    from quizlib import same_word, look_alikes, sound_alikes, _kanji, _sound
    random.seed(7)
    kikai = next(w for w in WORDS if w["kanji"] == "機会")
    assert "機械" in [w["kanji"] for w in sound_alikes(kikai, "reverse")]          # きかい / きかい
    seikatsu = next(w for w in WORDS if w["kanji"] == "生活")
    kana = next(w for w in WORDS if w["kanji"] == "せいかつ")
    assert same_word(seikatsu, kana) and kana not in sound_alikes(seikatsu, "meaning")
    assert all(_kanji(w["kanji"]) & {"生", "活"} for w in look_alikes(seikatsu, "meaning"))
    hits = 0
    for w in random.sample([w for w in WORDS if _kanji(w["kanji"])], 150):
        cs = [BY_ID[c["word_id"]] for c in make_choice_details(w, "reverse") if not c["correct"] and c["word_id"]]
        assert not any(same_word(w, c) for c in cs)
        hits += any(_kanji(c["kanji"]) & _kanji(w["kanji"]) or _sound(c) == _sound(w) for c in cs)
    assert hits > 150 * .6


def test_no_option_means_the_same_as_the_answer():
    """なぜ and どうして are both چرا: with both among the options, two would be right."""
    from quizlib import shares_sense
    one = lambda k: next(w for w in vocab.WORDS if w["kanji"] == k)
    assert shares_sense(one("なぜ"), one("どうして")) and not shares_sense(one("犬"), one("価値"))
    for k in ("なぜ", "気がつく", "価値", "必ず", "皮膚", "命令"):
        for mode in ("meaning", "reverse"):
            for lang in ("en", "fa"):
                opts = make_choice_details(one(k), mode, lang=lang)
                assert len(opts) == 4
                assert not any(shares_sense(one(k), vocab.BY_ID[o["word_id"]]) for o in opts if not o["correct"])
