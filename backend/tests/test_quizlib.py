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
