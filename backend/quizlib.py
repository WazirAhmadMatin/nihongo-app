"""
Question building shared by the API quiz and the bot's quiz polls.

make_choice_details() returns the options *with an explanation for every wrong one*,
so the results screen can say why an answer was wrong. Wrong options are chosen
to be close to the right one:
  • meaning / persian / reverse / cloze: same topic and part of speech, or words that share a kanji
  • reading: JLPT-style traps (long vowel, small っ, voiced/unvoiced kana, small ゃゅょ)
    mixed with real readings of similar words
"""
import random, re

from vocab import WORDS, LEVELS, BY_ID, TRAPS, filter_words


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip().lower()


def mode_pool(words: list[dict], mode: str) -> list[dict]:
    if mode == "reading":   # skip readings with optional parts like (お)しり or two forms
        return [w for w in words if w["has_kanji"] and w["reading"]
                and not any(ch in w["reading"] for ch in "()（）／/")]
    if mode == "cloze":
        return [w for w in words if w["example_jp"] and w["example_target"]
                and w["example_target"] in w["example_jp"]]
    if mode == "persian":
        return [w for w in words if w.get("persian")]
    return [w for w in words if w["english"]]


def answer_of(w: dict, mode: str) -> str:
    return {"meaning": w["english"], "persian": w.get("persian", ""), "reverse": w["kanji"],
            "reading": w["reading"], "cloze": w["example_target"]}[mode]


def _kanji(s: str) -> set:
    return {c for c in s if "一" <= c <= "鿿"}


def _label(w: dict) -> str:
    return f"{w['kanji']}【{w['reading']}】" if w.get("reading") else w["kanji"]


def _why(w: dict, mode: str) -> str:
    """Why a real word is the wrong answer."""
    if mode == "meaning":
        return f"“{w['english']}” is {_label(w)}."
    if mode == "persian":
        return f"«\u2068{w['persian']}\u2069» is {_label(w)} ({w['english']})."   # isolated: RTL inside LTR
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
def _traps(word: dict, mode: str, top: int = 8) -> list[dict]:
    """Close-but-wrong words for this word (precomputed), best first, a little shuffled."""
    ids = TRAPS.get(word["id"], [])[:top]
    ok = {w["id"] for w in mode_pool([BY_ID[i] for i in ids if i in BY_ID], mode)}
    picks = [BY_ID[i] for i in ids if i in ok]
    best, rest = picks[:1], picks[1:]          # the closest trap always, the rest varied
    random.shuffle(rest)
    return best + rest


def _similar_pools(word: dict, mode: str, same_lv: list[dict]) -> list[tuple[list[dict], int]]:
    """(pool, how many to take at most), in order of preference."""
    pos = set(word["pos_list"])
    kj = _kanji(word["kanji"])
    same_pos = [w for w in same_lv if set(w["pos_list"]) & pos]
    same_topic_pos = [w for w in same_pos if w["topic_no"] == word["topic_no"]]
    shares_kanji = ([w for w in mode_pool(WORDS, mode) if w["id"] != word["id"]
                     and _kanji(w["kanji"]) & kj and set(w["pos_list"]) & pos] if kj else [])
    traps = _traps(word, mode)
    if mode in ("meaning", "persian"):  # related meanings: "export" vs "import"
        return [(traps, 3), (same_topic_pos, 3), (shares_kanji, 3), (same_pos, 3)]
    if mode == "reverse":           # a look-alike word plus words with related meanings
        return [(shares_kanji, 1), (traps, 3), (same_topic_pos, 3), (same_pos, 3)]
    if mode == "cloze":             # same form (inflected or not), related meaning first
        infl = word["example_target"] != word["kanji"].strip("〜~")
        form = lambda ws: [w for w in ws if (w["example_target"] != w["kanji"].strip("〜~")) == infl]
        return [(form(traps), 2), (form([w for w in same_pos if w["topic_no"] == word["topic_no"]]), 3),
                (form(same_pos), 3), (same_pos, 3)]
    r = word["reading"]             # reading
    close = [w for w in same_lv if abs(len(w["reading"]) - len(r)) <= 1 and set(w["reading"]) & set(r)]
    return [([w for w in shares_kanji if w["reading"]], 1), (close, 3)]


def make_choice_details(word: dict, mode: str, n: int = 4, last: dict | None = None) -> list[dict]:
    """Options as dicts: {text, correct, why, word_id}. `why` explains each wrong option.

    `last` is how this word was shown to the same user before ({"pos", "wrong"}): the right
    answer then goes to a different place, and the earlier wrong options are swapped for
    new ones as long as there are enough others."""
    last = last or {}
    key = lambda t: norm(re.sub(r"\([^)]*\)", "", t))      # "(my) wife" and "wife" count as the same
    seen_before = {key(t) for t in last.get("wrong", [])}
    picks = _pick_wrong(word, mode, n, avoid=seen_before)
    if len(picks) < n - 1:                                 # small pool: reuse some earlier options
        picks = _pick_wrong(word, mode, n, avoid=set(), start=picks)
    random.shuffle(picks)
    spots = [i for i in range(n) if i != last.get("pos")] or list(range(n))
    choices = list(picks)
    choices.insert(random.choice(spots), {"text": answer_of(word, mode), "correct": True, "why": None,
                                          "word_id": word["id"]})
    return choices


def _pick_wrong(word: dict, mode: str, n: int, avoid: set, start: list | None = None) -> list[dict]:
    correct = answer_of(word, mode)
    level = word["level"] if word["level"] in LEVELS else "N4"
    same_lv = mode_pool([w for w in filter_words(level) if w["id"] != word["id"]], mode)
    key = lambda t: norm(re.sub(r"\([^)]*\)", "", t))
    picks: list[dict] = list(start or [])
    used = {key(correct)} | {key(p["text"]) for p in picks}

    def add(text, why, wid=None):
        k = key(text)
        if k and k not in used and k not in avoid and len(picks) < n - 1:
            used.add(k)
            picks.append({"text": text, "correct": False, "why": why, "word_id": wid})

    if mode == "reading":
        for text, why in reading_traps(correct)[:2]:      # two traps …
            add(text, why)
    pools = _similar_pools(word, mode, same_lv) + [(same_lv, n), (mode_pool(WORDS, mode), n)]
    for pool, take in pools:                              # … the rest real, similar words
        pool = list(pool)
        if not (pool and TRAPS.get(word["id"]) and pool[0]["id"] in TRAPS[word["id"]]):
            random.shuffle(pool)                          # trap lists keep their order
        got = 0
        for w in pool:
            if len(picks) >= n - 1 or got >= take:
                break
            before = len(picks)
            add(answer_of(w, mode), _why(w, mode), w["id"])
            got += len(picks) - before
        if len(picks) >= n - 1:
            break
    if mode == "reading":
        for text, why in reading_traps(correct):
            add(text, why)
    return picks


def make_choices(word: dict, mode: str, n: int = 4) -> list[str]:
    return [c["text"] for c in make_choice_details(word, mode, n)]
