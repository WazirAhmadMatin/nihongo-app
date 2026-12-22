"""One name for everything a learner can remember: words, IT words, kanji, kana, later grammar points.

Every item has one id, and the id alone says what kind it is:
  N5-0001, U12   word (a word list's word, or one of the learner's own)
  IT-V-0001      it      (IT Japanese, only for those who have the course)
  K:日           kanji
  A:あ           kana
  P-0001         expression (a phrase people say: greetings, asking the way, slang)
  G-N4-012       grammar (kept free for the grammar section)

Cards and the answer log use these ids, so all kinds share one memory schedule (userdb.schedule)
and one review deck (deck.py). Nothing here touches the database.
"""
PREFIXES = {"K:": "kanji", "A:": "kana", "G-": "grammar", "P-": "expression", "IT-": "it"}
VOCAB_KINDS = ("word", "it")                    # kinds that count as words (known words, new words a day)


def kind_of(item_id: str) -> str:
    return next((kind for p, kind in PREFIXES.items() if (item_id or "").startswith(p)), "word")


def kanji_id(ch: str) -> str:
    return f"K:{ch}"


def kana_id(k: str) -> str:
    return f"A:{k}"


def text_of(item_id: str) -> str:
    """K:日 → 日, A:あ → あ; other ids stay as they are"""
    return item_id[2:] if item_id[1:2] == ":" else item_id
