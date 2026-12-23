"""Kana → rōmaji, in the same style as the word list (gakkou, koohii, ookii): for quiz options
such as 飲みましょう → nomimashou. Example sentences come precomputed (tools/build_romaji.py)."""
import json, os, re

_K = {}
_ROWS = ["あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの", "はひふへほ", "まみむめも",
         "や-ゆ-よ", "らりるれろ", "わ---を", "がぎぐげご", "ざじずぜぞ", "だぢづでど", "ばびぶべぼ", "ぱぴぷぺぽ"]
_SYL = ["a i u e o", "ka ki ku ke ko", "sa shi su se so", "ta chi tsu te to", "na ni nu ne no",
        "ha hi fu he ho", "ma mi mu me mo", "ya - yu - yo", "ra ri ru re ro", "wa - - - wo",
        "ga gi gu ge go", "za ji zu ze zo", "da ji zu de do", "ba bi bu be bo", "pa pi pu pe po"]
for kana, rom in zip(_ROWS, _SYL):
    for k, r in zip(kana, rom.split()):
        if k != "-":
            _K[k] = r
_K.update({"ん": "n", "ゔ": "vu", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o", "ゎ": "wa", "ゐ": "i", "ゑ": "e"})
_SMALL = {"ゃ": "a", "ゅ": "u", "ょ": "o"}
_PUNCT = {"、": ", ", "。": ". ", "？": "? ", "！": "! ", "・": " ", "　": " ", "「": "\"", "」": "\"", "〜": "~"}


def _hira(s: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def to_romaji(s: str) -> str | None:
    """Rōmaji for a string of kana; None if it has anything else (kanji)."""
    s, out, i = _hira(s or ""), [], 0
    while i < len(s):
        c = s[i]
        nxt = s[i + 1] if i + 1 < len(s) else ""
        if c == "っ":                                      # small tsu: double the next consonant
            r = to_romaji(s[i + 1:i + 3] if s[i + 2:i + 3] in _SMALL else nxt) or ""
            out.append("t" if r.startswith("ch") else r[:1] if r[:1] not in "aiueo" else "")
            i += 1
            continue
        if c == "ー":                                      # long mark: repeat the vowel (koohii)
            prev = "".join(out)
            out.append(next((ch for ch in reversed(prev) if ch in "aiueo"), ""))
            i += 1
            continue
        if c in _PUNCT:
            out.append(_PUNCT[c]); i += 1; continue
        if c not in _K:
            if c.isascii():
                out.append(c); i += 1; continue
            return None
        r = _K[c]
        if nxt in _SMALL and r.endswith("i") and len(r) > 1:   # きゃ → kya, しゃ → sha, じゃ → ja
            base = r[:-1]
            r = (base if base in ("sh", "ch", "j") else base + "y") + _SMALL[nxt]
            i += 1
        elif c == "ん" and nxt and _K.get(nxt, "x")[0] in "aiueoy":
            r = "n'"
        out.append(r)
        i += 1
    return re.sub(r"\s+", " ", "".join(out)).strip()


_EX = None
def example(word_id: str) -> dict | None:
    """{"pre", "target", "post"}: the example sentence in rōmaji, split around the word (N5)."""
    global _EX
    if _EX is None:
        try:
            with open(os.path.join(os.path.dirname(__file__), "data", "example_romaji.json"), encoding="utf-8") as f:
                _EX = json.load(f)
        except FileNotFoundError:
            _EX = {}
    return _EX.get(word_id)


def of_choice(text: str, w: dict | None) -> str | None:
    """Rōmaji for a quiz option: kana as it is, a word through its reading (also conjugated:
    飲みましょう → nomimashou)."""
    r = to_romaji(text)
    if r is not None or not w:
        return r
    import conj
    if text in (w["kanji"], w["kanji"].strip("〜~")):
        return w.get("romaji") or to_romaji(w.get("reading") or "")
    reading = (w.get("reading") or "").split("・")[0]
    if not reading:
        return None
    form = conj.form_of(w, text)
    kana = conj.forms(w, reading).get(form) if form else None
    if kana is None and text.startswith(w["kanji"]):             # 先生 + に etc.
        kana = reading + text[len(w["kanji"]):]
    return to_romaji(kana) if kana else None
