"""
Question building shared by the API quiz and the bot's quiz polls.

make_choice_details() returns the options *with an explanation for every wrong one*,
so the results screen can say why an answer was wrong. Wrong options are chosen
to be close to the right one:
  • meaning / reverse / cloze: same topic and part of speech, or words that share a kanji
  • reading: JLPT-style traps (long vowel, small っ, voiced/unvoiced kana, small ゃゅょ)
    mixed with real readings of similar words
"""
import random, re

from vocab import WORDS, LEVELS, filter_words


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip().lower()


def mode_pool(words: list[dict], mode: str) -> list[dict]:
    if mode == "reading":   # skip readings with optional parts like (お)しり or two forms
        return [w for w in words if w["has_kanji"] and w["reading"]
                and not any(ch in w["reading"] for ch in "()（）／/")]
    if mode == "cloze":
        return [w for w in words if w["example_jp"] and w["example_target"]
                and w["example_target"] in w["example_jp"]]
    return [w for w in words if w["english"]]


def answer_of(w: dict, mode: str) -> str:
    return {"meaning": w["english"], "reverse": w["kanji"],
            "reading": w["reading"], "cloze": w["example_target"]}[mode]


def _kanji(s: str) -> set:
    return {c for c in s if "一" <= c <= "鿿"}


def _label(w: dict) -> str:
    return f"{w['kanji']}【{w['reading']}】" if w.get("reading") else w["kanji"]


def _why(w: dict, mode: str) -> str:
    """Why a real word is the wrong answer."""
    if mode == "meaning":
        return f"“{w['english']}” is {_label(w)}."
    if mode == "reverse":
        return f"{_label(w)} means “{w['english']}”."
    if mode == "reading":
        return f"{w['reading']} is the reading of {w['kanji']} ({w['english']})."
    if w["example_target"] == w["kanji"]:
        return f"{w['example_target']} means “{w['english']}”, which doesn't fit this sentence."
    return f"{w['example_target']} comes from {_label(w)}, “{w['english']}”, which doesn't fit this sentence."

# ── Reading traps ─────────────────────────────────────────────────────────────
_VOICE = {}
for _p, _v in zip("かきくけこさしすせそたちつてとはひふへほ", "がぎぐげござじずぜぞだぢづでどばびぶべぼ"):
    _VOICE[_p], _VOICE[_v] = _v, _p
for _v, _p in zip("ばびぶべぼ", "ぱぴぷぺぽ"):
    _VOICE[_p] = _v
_O_ROW = set("おこそとのほもよろごぞどぼぽょ")
_U_ROW = set("くすつぬふむゆるぐずぶぷゅ")
_E_ROW = set("えけせてねへめれげぜでべぺ")
_SMALL = {"ゃ": "や", "ゅ": "ゆ", "ょ": "よ"}
_DOUBLE_OK = set("かきくけこさしすせそたちつてとぱぴぷぺぽ")


def reading_traps(r: str) -> list[tuple[str, str]]:
    """Misreadings of r, each with an explanation. JLPT 漢字読み distractors look like these."""
    out = []
    for i, ch in enumerate(r):
        prev = r[i - 1] if i else ""
        mora = r[i - 2:i] if i >= 2 and prev in _SMALL else prev          # しょ, not ょ
        if ch == "う" and prev and (prev in _O_ROW or prev in _U_ROW):        # こう→こ
            out.append((r[:i] + r[i + 1:], f"The long vowel is missing: it's {mora}う, not {mora}."))
        if ch == "い" and prev in _E_ROW:                                      # せい→せ
            out.append((r[:i] + r[i + 1:], f"The long vowel is missing: it's {mora}い, not {mora}."))
        if ch == "っ":
            out.append((r[:i] + r[i + 1:], "The small っ is missing."))
        elif i and ch in _DOUBLE_OK and prev not in "っんー" and "っ" not in r:
            out.append((r[:i] + "っ" + r[i:], "There's no small っ in this word."))
        if ch in _VOICE:
            out.append((r[:i] + _VOICE[ch] + r[i + 1:], f"It's {ch}, not {_VOICE[ch]}."))
        if ch in _SMALL:
            out.append((r[:i] + _SMALL[ch] + r[i + 1:], f"It's a small {ch}, not a big {_SMALL[ch]}."))
    for i, ch in enumerate(r):                                                 # こ→こう
        nxt = r[i + 1] if i + 1 < len(r) else ""
        if ch in _O_ROW and nxt not in "うおー":
            out.append((r[:i + 1] + "う" + r[i + 1:], f"There's no long vowel: it's {ch}, not {ch}う."))
            break
    seen, uniq = {r}, []
    for text, why in out:
        if text and text not in seen:
            seen.add(text)
            uniq.append((text, why))
    random.shuffle(uniq)
    return uniq

# ── Choices ───────────────────────────────────────────────────────────────────
def _similar_pools(word: dict, mode: str, same_lv: list[dict]) -> list[list[dict]]:
    pos = set(word["pos_list"])
    kj = _kanji(word["kanji"])
    same_pos = [w for w in same_lv if set(w["pos_list"]) & pos]
    same_topic_pos = [w for w in same_pos if w["topic_no"] == word["topic_no"]]
    shares_kanji = ([w for w in mode_pool(WORDS, mode) if w["id"] != word["id"]
                     and _kanji(w["kanji"]) & kj and set(w["pos_list"]) & pos] if kj else [])
    if mode == "reverse":           # look-alike words first: 案内 / 案外
        return [shares_kanji, same_topic_pos, same_pos]
    if mode == "cloze":             # same form: inflected vs dictionary form
        infl = word["example_target"] != word["kanji"].strip("〜~")
        match = [w for w in same_pos if (w["example_target"] != w["kanji"].strip("〜~")) == infl]
        return [[w for w in match if w["topic_no"] == word["topic_no"]], match, same_pos]
    if mode == "reading":
        r = word["reading"]
        close = [w for w in same_lv if abs(len(w["reading"]) - len(r)) <= 1 and set(w["reading"]) & set(r)]
        return [[w for w in shares_kanji if w["reading"]], close]
    return [same_topic_pos, shares_kanji, same_pos]      # meaning


def make_choice_details(word: dict, mode: str, n: int = 4) -> list[dict]:
    """Options as dicts: {text, correct, why, word_id}. `why` explains each wrong option."""
    correct = answer_of(word, mode)
    level = word["level"] if word["level"] in LEVELS else "N4"
    same_lv = mode_pool([w for w in filter_words(level) if w["id"] != word["id"]], mode)
    used = {norm(correct)}
    picks: list[dict] = []

    def add(text, why, wid=None):
        k = norm(text)
        if k and k not in used and len(picks) < n - 1:
            used.add(k)
            picks.append({"text": text, "correct": False, "why": why, "word_id": wid})

    if mode == "reading":
        for text, why in reading_traps(correct)[:2]:      # two traps …
            add(text, why)
    for pool in _similar_pools(word, mode, same_lv) + [same_lv, mode_pool(WORDS, mode)]:
        pool = list(pool)                                 # … the rest real, similar words
        random.shuffle(pool)
        for w in pool:
            add(answer_of(w, mode), _why(w, mode), w["id"])
            if len(picks) >= n - 1:
                break
        if len(picks) >= n - 1:
            break
    if mode == "reading":
        for text, why in reading_traps(correct):
            add(text, why)
    choices = picks + [{"text": correct, "correct": True, "why": None, "word_id": word["id"]}]
    random.shuffle(choices)
    return choices


def make_choices(word: dict, mode: str, n: int = 4) -> list[str]:
    return [c["text"] for c in make_choice_details(word, mode, n)]
