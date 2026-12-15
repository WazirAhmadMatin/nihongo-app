"""Build the hiragana and katakana course from data/kana/kana.txt (our own wording).

Writes:
  backend/data/kana.json               lessons, kana, example words, hooks and notes in English and Persian
  frontend/public/kanji/<hex>.json     stroke order of each kana (KanjiVG, CC BY-SA 3.0), the same files the
                                       kanji section uses; only written when a KanjiVG checkout is given

Usage: python tools/build_kana.py [<path to a KanjiVG checkout>]
KanjiVG: https://github.com/KanjiVG/kanjivg (CC BY-SA 3.0, Ulrich Apel).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
SRC = os.path.join(ROOT, "data", "kana", "kana.txt")
OUT = os.path.join(ROOT, "backend", "data", "kana.json")
STROKES = os.path.join(ROOT, "frontend", "public", "kanji")

MARKS = {"゛": "dakuten", "゜": "handakuten"}
DAKU = dict(zip("がぎぐげござじずぜぞだぢづでどばびぶべぼ", "かきくけこさしすせそたちつてとはひふへほ"))
HANDAKU = dict(zip("ぱぴぷぺぽ", "はひふへほ"))

# How each sound looks in Persian letters (a reading aid, not exact phonetics)
CONS = [("sh", "ش"), ("ch", "چ"), ("ts", "تس"), ("ky", "کی"), ("gy", "گی"), ("ny", "نی"), ("hy", "هی"),
        ("my", "می"), ("ry", "ری"), ("by", "بی"), ("py", "پی"), ("j", "ج"), ("k", "ک"), ("g", "گ"), ("s", "س"),
        ("z", "ز"), ("t", "ت"), ("d", "د"), ("n", "ن"), ("h", "ه"), ("f", "ف"), ("b", "ب"), ("p", "پ"),
        ("m", "م"), ("y", "ی"), ("r", "ر"), ("w", "و"), ("v", "و")]
VOWEL_ALONE = {"a": "آ", "i": "ای", "u": "او", "e": "اِ", "o": "اُ", "ā": "آآ", "ī": "ایی", "ū": "اوو", "ē": "اِه", "ō": "اُو"}
VOWEL_AFTER = {"a": "ا", "i": "ی", "u": "و", "e": "ِه", "o": "ُ"}
VOWEL_AFTER_Y = {"a": "ا", "u": "و", "o": "ُ", "e": "ِه"}         # kya → کیا, kyo → کیُ


def fa_sound(romaji: str) -> str:
    r = romaji.strip()
    if r == "n":
        return "ن"
    if r.startswith("("):
        return ""
    if r in VOWEL_ALONE:
        return VOWEL_ALONE[r]
    for c, fa in CONS:
        if r.startswith(c):
            rest = r[len(c):]
            if rest in ("i",) and c.endswith("y") is False:
                return fa + "ی"
            table = VOWEL_AFTER_Y if c.endswith("y") and len(c) == 2 else VOWEL_AFTER
            if rest in table:
                return fa + table[rest]
    return ""


def to_hira(s: str) -> str:
    """Katakana → hiragana (for the spoken form of a sound)."""
    return "".join(chr(ord(ch) - 0x60) if "ァ" <= ch <= "ヶ" else ch for ch in s)


def sound_id(romaji: str) -> str:
    """The clip of a sound, shared by its hiragana and katakana: s-ka, s-kya, s-aa …"""
    r = romaji.replace("ā", "aa").replace("ī", "ii").replace("ū", "uu").replace("ē", "ee").replace("ō", "oo")
    return "s-" + re.sub(r"[^a-z]", "", r)


def base_and_mark(k: str):
    h = to_hira(k)
    if h in DAKU:
        return DAKU[h] if h == k else chr(ord(DAKU[h]) + 0x60), "゛"
    if h in HANDAKU:
        return HANDAKU[h] if h == k else chr(ord(HANDAKU[h]) + 0x60), "゜"
    if k == "ヴ":
        return "ウ", "゛"
    return None, None


def strokes(kvg_dir, ch):
    import xml.etree.ElementTree as ET
    path = os.path.join(kvg_dir, "kanji", f"{ord(ch):05x}.svg")
    if not os.path.exists(path):
        return None
    root = ET.parse(path).getroot()
    ns = "{http://www.w3.org/2000/svg}"
    paths = [p.get("d") for p in root.iter(f"{ns}path")]
    nums = []
    for t in root.iter(f"{ns}text"):
        m = re.search(r"matrix\(1 0 0 1 ([\d.]+) ([\d.]+)\)", t.get("transform") or "")
        if m:
            nums.append([round(float(m.group(1)), 1), round(float(m.group(2)), 1)])
    return {"s": paths, "n": nums}


def parse():
    lessons, cur = [], None
    for raw in open(SRC, encoding="utf-8"):
        line = raw.rstrip("\n")
        if not line.strip() or line.startswith("#"):
            continue
        f = line.split("|")
        if line.startswith("@"):
            lid, kind, ten, tfa, ien, ifa = f
            lid = lid[1:]
            cur = {"id": lid, "kind": kind, "script": "k" if lid.startswith("K") or lid in ("C2", "KT") else "h",
                   "title": {"en": ten, "fa": tfa}, "intro": {"en": ien, "fa": ifa}, "items": []}
            lessons.append(cur)
            continue
        assert len(f) == 11, (len(f), line)
        k, r, hen, hfa, w, wr, wen, wfa, emoji, nen, nfa = f[:11]
        item = {"k": k, "r": r, "fa": fa_sound(r), "word": {"w": w, "r": wr, "en": wen, "fa": wfa}, "emoji": emoji}
        if hen:
            item["hook"] = {"en": hen, "fa": hfa}
        if nen:
            item["note"] = {"en": nen, "fa": nfa}
        base, mark = base_and_mark(k)
        if base:
            item["base"], item["mark"] = base, mark
        if not r.startswith("(") and not re.search("[āīūēō]", r):
            item["snd"] = sound_id(r)
        if w == k:                                      # rare kana with no real word of its own
            item["rare"] = True
        elif w:
            item["wsnd"] = f"w-{cur['id']}-{len(cur['items'])}"
        cur["items"].append(item)
    return lessons


# Shapes that are easy to mix up (for the look-alike drill)
LOOK_ALIKE = ["あお", "さち", "ぬめ", "ねれわ", "るろ", "はほ", "いり", "きさ", "こに", "けは", "たな", "シツ", "ソン",
              "シツソン", "クケタ", "ウワフ", "ヌス", "ユコ", "チテ", "ナメ", "マム", "ルレ", "カか", "キき", "ヘへ", "リり",
              "モも", "ヤや", "ロ口", "ニに", "セせ"]


def main(kvg_dir=None):
    lessons = parse()
    # every learn lesson's kana are tested by the checkpoints and the final tests
    for L in lessons:
        if L["kind"] in ("check", "test"):
            i = lessons.index(L)
            back = [x for x in lessons[:i] if x["script"] == L["script"] and x["kind"] in ("learn", "marks", "combo")]
            if L["kind"] == "check":
                start = max((j for j, x in enumerate(lessons[:i]) if x["kind"] == "check" and x["script"] == L["script"]),
                            default=-1)
                back = [x for x in lessons[start + 1:i] if x["kind"] in ("learn", "marks", "combo") and x["script"] == L["script"]]
            L["from"] = [x["id"] for x in back]
    have = set()
    if kvg_dir:
        os.makedirs(STROKES, exist_ok=True)
        chars = {ch for L in lessons for it in L["items"] for ch in it["k"] if len(it["k"]) == 1}
        chars |= {ch for L in lessons for it in L["items"] for ch in it["k"]}
        for ch in sorted(chars):
            d = strokes(kvg_dir, ch)
            if d:
                with open(os.path.join(STROKES, f"{ord(ch):05x}.json"), "w", encoding="utf-8") as f:
                    json.dump(d, f, separators=(",", ":"))
                have.add(ch)
    else:
        have = {ch for L in lessons for it in L["items"] for ch in it["k"]
                if os.path.exists(os.path.join(STROKES, f"{ord(ch):05x}.json"))}
    for L in lessons:
        for it in L["items"]:
            if len(it["k"]) == 1 and it["k"] in have and L["kind"] in ("learn",):
                it["write"] = True
    out = {"lessons": lessons, "look_alike": LOOK_ALIKE}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    n = sum(len(L["items"]) for L in lessons)
    print(len(lessons), "lessons,", n, "items;", len(have), "with strokes")
    missing = [it["k"] for L in lessons for it in L["items"] if L["kind"] == "learn" and not it.get("write")]
    if missing:
        print("no strokes:", "".join(missing))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
