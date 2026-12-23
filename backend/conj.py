"""
Conjugation for quiz options: find which form a fill-in-the-blank answer is in
(飲みましょう is the ましょう form of 飲む) and put other words into the same form
(買いましょう, 作りましょう), so grammar never gives the answer away.

forms(word) → {form name: text};  form_of(word, text) → name;  inflect(word, name) → text
A word is a vocab dict: kanji, reading, verb_group (1 godan, 2 ichidan, 3 する/来る), pos_list.
"""
import re

ROWS = {  # godan ending → (a, i, e, o) row kana
    "う": "わいえお", "く": "かきけこ", "ぐ": "がぎげご", "す": "さしせそ", "つ": "たちてと",
    "ぬ": "なにねの", "ぶ": "ばびべぼ", "む": "まみめも", "る": "らりれろ",
}
TE = {"う": "って", "つ": "って", "る": "って", "む": "んで", "ぶ": "んで", "ぬ": "んで", "く": "いて", "ぐ": "いで", "す": "して"}
HONORIFIC = ("いらっしゃる", "くださる", "なさる", "おっしゃる", "ござる")   # masu stem ends in い

# forms built from a few stems: (name, stem kind, ending)
VERB_FORMS = [
    ("dict", "dict", ""), ("stem", "i", ""), ("masu", "i", "ます"), ("mashita", "i", "ました"), ("masen", "i", "ません"),
    ("masendeshita", "i", "ませんでした"), ("mashou", "i", "ましょう"), ("masuka", "i", "ますか"),
    ("tai", "i", "たい"), ("takatta", "i", "たかった"), ("takunai", "i", "たくない"), ("nagara", "i", "ながら"),
    ("yasui", "i", "やすい"), ("nikui", "i", "にくい"), ("sugiru", "i", "すぎる"), ("sugimasu", "i", "すぎます"),
    ("nai", "a", "ない"), ("nakatta", "a", "なかった"), ("nakute", "a", "なくて"), ("naide", "a", "ないで"),
    ("nakereba", "a", "なければ"), ("te", "te", ""), ("ta", "ta", ""), ("tara", "ta", "ら"), ("tari", "ta", "り"),
    ("teiru", "te", "いる"), ("teimasu", "te", "います"), ("teimashita", "te", "いました"), ("teita", "te", "いた"),
    ("tekudasai", "te", "ください"), ("teshimatta", "te", "しまった"), ("temiru", "te", "みる"), ("temo", "te", "も"),
    ("ba", "e", "ば"), ("volitional", "o", "う"), ("potential", "pot", ""), ("passive", "pass", ""),
    ("causative", "caus", ""), ("imperative", "imp", ""), ("zu", "a", "ず"), ("zuni", "a", "ずに"),
    ("nakya", "a", "なきゃ"), ("nasai", "i", "なさい"), ("tesh", "te", "しまう"), ("teoku", "te", "おく"),
    ("teita2", "te", "いて"), ("temasu", "te", "ます"),
]
# forms built on the potential / passive / causative verbs (they are ichidan verbs themselves)
DERIVED = ("pot", "pass", "caus")
DERIVED_ENDS = {"te": "て", "ta": "た", "nai": "ない", "masu": "ます", "mashita": "ました", "masen": "ません", "nakatta": "なかった"}


def _is_verb(w):
    return bool(w.get("verb_group")) and "verb" in (w.get("pos_list") or [])


def _verb_stems(base: str, group: int) -> dict | None:
    """Stems of a verb written `base` (dictionary form, kanji or kana)."""
    if not base:
        return None
    if group == 3:
        if base.endswith("する"):
            p = base[:-2]
            return {"dict": base, "i": p + "し", "a": p + "し", "te": p + "して", "ta": p + "した", "e": p + "すれ",
                    "o": p + "しよ", "pot": p + "できる", "pass": p + "される", "caus": p + "させる", "imp": p + "しろ"}
        if base.endswith("来る") or base.endswith("くる"):
            p, ki, ko = base[:-2], ("来" if "来" in base else "き"), ("来" if "来" in base else "こ")
            return {"dict": base, "i": p + ki, "a": p + ko, "te": p + ki + "て", "ta": p + ki + "た", "e": p + ko + "れ" if ko == "こ" else p + "来れ",
                    "o": p + ko + "よ", "pot": p + ko + "られる", "pass": p + ko + "られる", "caus": p + ko + "させる", "imp": p + ko + "い"}
        return None
    if group == 2:
        if not base.endswith("る"):
            return None
        s = base[:-1]
        return {"dict": base, "i": s, "a": s, "te": s + "て", "ta": s + "た", "e": s + "れ", "o": s + "よ",
                "pot": s + "られる", "pass": s + "られる", "caus": s + "させる", "imp": s + "ろ"}
    end = base[-1]
    if group != 1 or end not in ROWS:
        return None
    s, (a, i, e, o) = base[:-1], ROWS[end]
    te = TE[end]
    if base.endswith("行く") or base.endswith("いく") and base in ("いく", "行く"):
        te = "って"
    stems = {"dict": base, "i": s + i, "a": s + a, "te": s + te, "ta": s + te[:-1] + ("た" if te[-1] == "て" else "だ"),
             "e": s + e, "o": s + o, "pot": s + e + "る", "pass": s + a + "れる", "caus": s + a + "せる", "imp": s + e}
    if base.endswith(HONORIFIC):
        stems["i"] = s + "い"
    if base == "ある":
        stems["a"] = ""                         # ない, not あらない
    return stems


def _verb_forms(base, group):
    st = _verb_stems(base, group)
    if not st:
        return {}
    out = {}
    for name, kind, end in VERB_FORMS:
        stem = st.get(kind)
        if stem is None:
            continue
        if name == "volitional":
            out[name] = stem + "う"
        elif kind == "a" and stem == "" and end.startswith("な"):
            out[name] = end                     # ある → ない
        elif kind == "a" and end.startswith("ず") and base.endswith("する"):
            out[name] = base[:-2] + "せ" + end  # する → せず
        else:
            out[name] = stem + end
    for d in DERIVED:                            # 振られて, 読めない, 食べさせた
        v = st.get(d)
        if v:
            for name, end in DERIVED_ENDS.items():
                out[f"{d}_{name}"] = v[:-1] + end
    return out


def _iadj_forms(base):
    if not base.endswith("い"):
        return {}
    s = base[:-1]
    if base in ("いい", "良い", "よい"):
        s = "良" if base == "良い" else "よ"
    return {"i_dict": base, "i_ku": s + "く", "i_kute": s + "くて", "i_kunai": s + "くない", "i_katta": s + "かった",
            "i_kunakatta": s + "くなかった", "i_kereba": s + "ければ", "i_sa": s + "さ", "i_sou": s + "そう",
            "i_sugiru": s + "すぎる", "i_desu": base + "です", "i_kattara": s + "かったら", "i_kunatta": s + "くなった",
            "i_kunaru": s + "くなる"}


def _naadj_forms(base):
    b = re.sub(r"[なだ]$", "", base) if base.endswith(("な",)) else base
    return {"na_stem": b, "na_na": b + "な", "na_ni": b + "に", "na_de": b + "で", "na_da": b + "だ", "na_desu": b + "です",
            "na_datta": b + "だった", "na_ja": b + "じゃない", "na_dewa": b + "ではない", "na_ni_naru": b + "になる",
            "na_ni_natta": b + "になった", "na_sou": b + "そう"}


def _bases(w):
    """How the word can be written: the first spelling (替える／代える → 替える), then its reading."""
    k = re.split(r"[／/]", w.get("kanji") or "")[0]
    out = [re.sub(r"[〜~（）()]", "", k).strip()]
    r = re.split(r"[／/]", w.get("reading") or "")[0]
    r = re.sub(r"[〜~（）()]", "", r).strip()
    if r and r not in out:
        out.append(r)
    return [b for b in out if b]


def _base(w):
    b = _bases(w)
    return b[0] if b else ""


def kind_of(w) -> str | None:
    pos = w.get("pos_list") or []
    if _is_verb(w):
        g = w["verb_group"]
        if g == 3 and not _base(w).endswith(("する", "来る", "くる")):
            return "suru_noun"                  # 勉強 → 勉強します
        return "verb"
    if "i-adjective" in pos:
        return "i_adj"
    if "na-adjective" in pos:
        return "na_adj"
    return None


def forms(w, base: str | None = None) -> dict:
    b, k = base or _base(w), kind_of(w)
    if k == "verb":
        return _verb_forms(b, w["verb_group"])
    if k == "suru_noun":
        return {name: b + text for name, text in _verb_forms("する", 3).items()} | {"noun": b}
    if k == "i_adj":
        return _iadj_forms(b)
    if k == "na_adj":
        return _naadj_forms(b)
    return {}


def form_of(w, text: str) -> str | None:
    """Which form of w the text is (None if not found, or if it's the plain word)."""
    for b in _bases(w):
        for name, t in forms(w, b).items():
            if t == text:
                return None if name in ("dict", "noun", "i_dict") else name
    return None


def inflect(w, name: str) -> str | None:
    return forms(w).get(name)
