"""
Question building shared by the API quiz and the bot's quiz polls.

make_choice_details() returns the options *with an explanation for every wrong one*,
so the results screen can say why an answer was wrong. Wrong options are chosen
to be close to the right one:
  • meaning / reverse / cloze: same topic and part of speech, or words that share a kanji
  • reading: like the JLPT: a kanji read another real way (外来 → げらい, そとらい), plus
    misreadings (long vowel, small っ, voiced/unvoiced kana, small ゃゅょ)
  • cloze: every option in the same form as the answer (飲みましょう / 買いましょう / 作りましょう),
    so only the meaning decides, never the grammar
"""
import random, re

from vocab import WORDS, LEVELS, BY_ID, TRAPS, filter_words
import conj, readings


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


def meaning_of(w: dict, lang: str = "en") -> str:
    """The word's meaning in the user's language (English or Persian)."""
    return (w.get("persian") or w["english"]) if lang == "fa" else w["english"]


def answer_of(w: dict, mode: str, lang: str = "en") -> str:
    return {"meaning": meaning_of(w, lang), "reverse": w["kanji"],
            "reading": w["reading"], "cloze": w["example_target"]}[mode]


ISO = lambda s: f"\u2068{s}\u2069"      # keeps Japanese/English runs in order inside Persian text


def _script(s: str) -> str:
    """kanji (any kanji in it), katakana (only katakana), or kana"""
    s = re.sub(r"[〜~()（）／/ー・\s]", "", s or "")
    if any("\u3400" <= c <= "\u9fff" for c in s):
        return "kanji"
    return "katakana" if s and all("\u30a0" <= c <= "\u30ff" for c in s) else "kana"


def _kanji(s: str) -> set:
    return {c for c in s if "一" <= c <= "鿿"}


def _label(w: dict) -> str:
    return f"{w['kanji']}【{w['reading']}】" if w.get("reading") else w["kanji"]


def _why(w: dict, mode: str, lang: str = "en") -> str:
    """Why a real word is the wrong answer."""
    if lang == "fa":
        fa = meaning_of(w, "fa")
        if mode == "meaning":
            return f"«{fa}» معنی {ISO(_label(w))} است."
        if mode == "reverse":
            return f"{ISO(_label(w))} یعنی «{fa}»."
        if mode == "reading":
            return f"{ISO(w['reading'])} خوانش {ISO(w['kanji'])} است ({fa})."
        if w["example_target"] == w["kanji"]:
            return f"{ISO(w['example_target'])} یعنی «{fa}» که به این جمله نمی‌خورد."
        return f"{ISO(w['example_target'])} از {ISO(_label(w))} به معنی «{fa}» است که به این جمله نمی‌خورد."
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


_TRAP_FA = {
    "long_missing": "کشش صدا جا افتاده: {a} است، نه {b}.",
    "no_tsu":       "\u2068っ\u2069 کوچک جا افتاده.",
    "extra_tsu":    "این واژه \u2068っ\u2069 کوچک ندارد.",
    "voice":        "{a} است، نه {b}.",
    "small":        "{a} کوچک است، نه {b} بزرگ.",
    "extra_long":   "کشش صدا ندارد: {a} است، نه {b}.",
}
_TRAP_EN = {
    "long_missing": "The long vowel is missing: it's {a}, not {b}.",
    "no_tsu":       "The small っ is missing.",
    "extra_tsu":    "There's no small っ in this word.",
    "voice":        "It's {a}, not {b}.",
    "small":        "It's a small {a}, not a big {b}.",
    "extra_long":   "There's no long vowel: it's {a}, not {b}.",
}


def reading_traps(r: str, lang: str = "en") -> list[tuple[str, str]]:
    """Misreadings of r, each with an explanation. JLPT 漢字読み distractors look like these."""
    T = _TRAP_FA if lang == "fa" else _TRAP_EN
    iso = ISO if lang == "fa" else (lambda s: s)
    msg = lambda k, a="", b="": T[k].format(a=iso(a), b=iso(b))
    out = []
    for i, ch in enumerate(r):
        prev = r[i - 1] if i else ""
        mora = r[i - 2:i] if i >= 2 and prev in _SMALL else prev          # しょ, not ょ
        if ch == "う" and prev and (prev in _O_ROW or prev in _U_ROW):        # こう→こ
            out.append((r[:i] + r[i + 1:], msg("long_missing", mora + "う", mora)))
        if ch == "い" and prev in _E_ROW:                                      # せい→せ
            out.append((r[:i] + r[i + 1:], msg("long_missing", mora + "い", mora)))
        if ch == "っ":
            out.append((r[:i] + r[i + 1:], msg("no_tsu")))
        elif i and ch in _DOUBLE_OK and prev not in "っんー" and "っ" not in r:
            out.append((r[:i] + "っ" + r[i:], msg("extra_tsu")))
        if ch in _VOICE:
            out.append((r[:i] + _VOICE[ch] + r[i + 1:], msg("voice", ch, _VOICE[ch])))
        if ch in _SMALL:
            out.append((r[:i] + _SMALL[ch] + r[i + 1:], msg("small", ch, _SMALL[ch])))
    for i, ch in enumerate(r):                                                 # こ→こう
        nxt = r[i + 1] if i + 1 < len(r) else ""
        if ch in _O_ROW and nxt not in "うおー":
            out.append((r[:i + 1] + "う" + r[i + 1:], msg("extra_long", ch, ch + "う")))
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
    if mode == "meaning":           # related meanings: "export" vs "import"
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


def make_choice_details(word: dict, mode: str, n: int = 4, last: dict | None = None,
                        lang: str = "en") -> list[dict]:
    """Options as dicts: {text, correct, why, word_id}. `why` explains each wrong option.

    `last` is how this word was shown to the same user before ({"pos", "wrong"}): the right
    answer then goes to a different place, and the earlier wrong options are swapped for
    new ones as long as there are enough others."""
    last = last or {}
    key = lambda t: norm(re.sub(r"\([^)]*\)", "", t))      # "(my) wife" and "wife" count as the same
    seen_before = {key(t) for t in last.get("wrong", [])}
    picks = _pick_wrong(word, mode, n, avoid=seen_before, lang=lang)
    if len(picks) < n - 1:                                 # small pool: reuse some earlier options
        picks = _pick_wrong(word, mode, n, avoid=set(), start=picks, lang=lang)
    random.shuffle(picks)
    spots = [i for i in range(n) if i != last.get("pos")] or list(range(n))
    choices = list(picks)
    choices.insert(random.choice(spots), {"text": answer_of(word, mode, lang), "correct": True, "why": None,
                                          "word_id": word["id"]})
    return choices


_EVERYONE = {}
def _everyone(mode):
    if mode not in _EVERYONE:
        _EVERYONE[mode] = mode_pool(WORDS, mode)
    return _EVERYONE[mode]


def _pick_wrong(word: dict, mode: str, n: int, avoid: set, start: list | None = None,
                lang: str = "en") -> list[dict]:
    correct = answer_of(word, mode, lang)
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

    if mode == "cloze":
        form = conj.form_of(word, correct)
        if form:                                   # an inflected answer: conjugate the others to match
            _pick_conjugated(word, form, same_lv, add, picks, n, lang)
            if len(picks) >= n - 1:
                return picks
    plain = mode == "cloze" and correct == conj._base(word)
    if mode == "reading":
        alts = readings.alt_readings(word["kanji"], correct)[:5]
        random.shuffle(alts)
        for text, ch, alt, here in alts[:2]:                   # a kanji read another real way …
            add(text, _alt_why(word, ch, alt, here, lang))
        for text, why in reading_traps(correct, lang)[:3 - min(2, len(alts))]:   # … and misreadings
            add(text, why)
    # same kind of word first (nouns with nouns, する-nouns with する-nouns, adverbs with adverbs…);
    # only if that runs out, anything
    pos, kind = set(word["pos_list"]), conj.kind_of(word)
    fits = lambda w: bool(set(w["pos_list"]) & pos) and conj.kind_of(w) == kind
    # reverse: options in the same script too (パターン among katakana words, not among kanji ones)
    sc = _script(word["kanji"])
    looks = (lambda w: fits(w) and _script(w["kanji"]) == sc) if mode == "reverse" else fits
    near = _similar_pools(word, mode, same_lv) + [(same_lv, n)]
    everyone = lambda: _everyone(mode)
    # each tier is only built if the ones before it didn't fill the options
    pools = [(lambda p=p: [w for w in p if looks(w)], k) for p, k in near] \
        + [(lambda: [w for w in everyone() if looks(w)], n)] \
        + ([(lambda p=p: [w for w in p if fits(w)], k) for p, k in near] if looks is not fits else []) \
        + [(lambda: [w for w in everyone() if fits(w)], n)] + [(lambda p=p: p, k) for p, k in near] + [(everyone, n)]
    for make, take in pools:                              # … the rest real, similar words
        if len(picks) >= n - 1:
            break
        pool = list(make())
        if not (pool and TRAPS.get(word["id"]) and pool[0]["id"] in TRAPS[word["id"]]):
            random.shuffle(pool)                          # trap lists keep their order
        got = 0
        for w in pool:
            if len(picks) >= n - 1 or got >= take:
                break
            if w["kanji"] == word["kanji"]:              # another sense of the same word: could be right too
                continue
            before = len(picks)
            if mode == "cloze" and plain:              # the answer is the plain word: so are the others
                text = conj._base(w)
                add(text, _conj_why(w, text, lang), w["id"])
            else:
                add(answer_of(w, mode, lang), _why(w, mode, lang), w["id"])
            got += len(picks) - before
        if len(picks) >= n - 1:
            break
    if mode == "reading":
        for text, why in reading_traps(correct, lang):
            add(text, why)
    return picks


def _alt_why(w: dict, ch: str, alt: str, used: str, lang: str) -> str:
    if lang == "fa":
        return f"{ISO(ch)} را می‌شود {ISO(alt)} هم خواند، ولی در {ISO(w['kanji'])} خوانده می‌شود {ISO(used)}."
    return f"{ch} can be read {alt}, but in {w['kanji']} it's read {used}."


def _conj_why(w: dict, text: str, lang: str) -> str:
    plain = text == conj._base(w)          # 濃い, not a conjugated form of it
    if lang == "fa":
        if plain:
            return f"{ISO(_label(w))} یعنی «{meaning_of(w, 'fa')}» که به این جمله نمی‌خورد."
        return f"{ISO(text)} از {ISO(_label(w))} به معنی «{meaning_of(w, 'fa')}» است که به این جمله نمی‌خورد."
    if plain:
        return f"{_label(w)} means “{w['english']}”, which doesn't fit this sentence."
    return f"{text} comes from {_label(w)}, “{w['english']}”, which doesn't fit this sentence."


def _pick_conjugated(word, form, same_lv, add, picks, n, lang):
    """Wrong options for an inflected cloze answer: close words of the same kind, put in the same form.
    Verbs also match transitivity, so the particle before the blank (を / が) doesn't give it away."""
    kind = conj.kind_of(word)
    trans = word.get("transitivity") or ""
    def ok(w):
        if w["id"] == word["id"] or w["kanji"] == word["kanji"] or conj.kind_of(w) != kind:
            return False
        return not (kind == "verb" and trans and w.get("transitivity") and w["transitivity"] != trans)
    all_lv = [w for w in WORDS if w.get("english")]
    pools = [[BY_ID[i] for i in TRAPS.get(word["id"], [])[:12] if i in BY_ID],                    # close meanings
             [w for w in same_lv if w["topic_no"] == word["topic_no"]],                          # same topic
             same_lv, all_lv]
    for i, pool in enumerate(pools):
        pool = [w for w in pool if ok(w)]
        if i:
            random.shuffle(pool)
        for w in pool:
            if len(picks) >= n - 1:
                return
            text = conj.inflect(w, form)
            if text:
                add(text, _conj_why(w, text, lang), w["id"])


def make_choices(word: dict, mode: str, n: int = 4, lang: str = "en") -> list[str]:
    return [c["text"] for c in make_choice_details(word, mode, n, lang=lang)]
