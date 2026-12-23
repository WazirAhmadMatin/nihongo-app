"""
Build the Kanji section's data from data/kanji/content.tsv, KANJIDIC (backend/data/kanji.json)
and KanjiVG (stroke order and parts).

Writes:
  backend/data/kanji_learn.json      keywords, Persian meanings, stories, parts, look-alikes,
                                     lesson order and each kanji's app words with the reading used
  frontend/public/kanji/<hex>.json   stroke paths (KanjiVG, 109×109 box) and stroke-number spots

Usage: python tools/build_kanji_learn.py <path to a KanjiVG checkout>
KanjiVG: https://github.com/KanjiVG/kanjivg (CC BY-SA 3.0, Ulrich Apel).
"""
import csv, json, os, re, sys
import xml.etree.ElementTree as ET
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
import readings, vocab                                    # noqa: E402

KVG = "{http://kanjivg.tagaini.net}"
LEVELS = ["N5", "N4", "N3", "N2", "N1", "Other"]
EXTRA_N2 = 96                                             # after the books: N5–N3, then the 96 most-used N2 first

# Names of common parts that are not kanji of their own in the app (our wording)
PART_NAMES = {
    "亻": ("person", "آدم"), "氵": ("water", "آب"), "扌": ("hand", "دست"), "忄": ("heart", "دل"),
    "艹": ("grass", "علف"), "辶": ("road", "راه"), "宀": ("roof", "سقف"), "冖": ("cover", "پوشش"),
    "阝": ("hill or town", "تپه یا شهر"), "刂": ("knife", "چاقو"), "礻": ("altar", "محراب"),
    "衤": ("clothes", "لباس"), "疒": ("sickness", "بیماری"), "广": ("building", "ساختمان"),
    "尸": ("body", "بدن"), "彳": ("step", "گام"), "攵": ("strike", "ضربه"), "灬": ("fire", "آتش"),
    "罒": ("net", "تور"), "犭": ("dog", "سگ"), "饣": ("food", "غذا"), "飠": ("food", "غذا"),
    "訁": ("words", "سخن"), "釒": ("metal", "فلز"), "糹": ("thread", "نخ"), "⺮": ("bamboo", "بامبو"),
    "冫": ("ice", "یخ"), "亠": ("lid", "درپوش"), "儿": ("legs", "پاها"), "厂": ("cliff", "صخره"),
    "勹": ("wrap", "پیچیدن"), "匚": ("box", "جعبه"), "卩": ("kneel", "زانو زدن"), "厶": ("private", "خصوصی"),
    "又": ("again, hand", "دوباره، دست"), "囗": ("enclosure", "محوطه"), "夂": ("walking legs", "پاهای رونده"),
    "廴": ("long stride", "گام بلند"), "彡": ("hair", "مو"), "戈": ("halberd", "تبرزین"), "斤": ("axe", "تبر"),
    "歹": ("bones", "استخوان"), "殳": ("weapon", "سلاح"), "爫": ("claw", "چنگال"), "癶": ("legs apart", "پاهای باز"),
    "皿": ("dish", "بشقاب"), "隹": ("bird", "پرنده"), "頁": ("head", "سر"), "髟": ("long hair", "موی بلند"),
    "冂": ("frame", "قاب"), "几": ("table", "میز"), "凵": ("open box", "جعبه باز"), "丶": ("dot", "نقطه"),
    "丿": ("slash", "خط مورب"), "乙": ("hook", "قلاب"), "亅": ("hook", "قلاب"), "丨": ("line", "خط"),
    "ノ": ("slash", "خط مورب"), "⺌": ("small", "کوچک"), "⺍": ("sparks", "جرقه"), "耂": ("old", "پیر"),
    "龷": ("together", "با هم"), "𠂇": ("hand", "دست"), "⺈": ("knife", "چاقو"), "爿": ("bed", "تخت"),
    "丬": ("bed", "تخت"), "虍": ("tiger", "ببر"), "覀": ("west, cover", "پوشش"), "龶": ("life", "زندگی"),
    "⺧": ("cow", "گاو"), "⺶": ("sheep", "گوسفند"), "⺷": ("sheep", "گوسفند"), "⻊": ("foot", "پا"),
    "⻖": ("hill", "تپه"), "⻏": ("town", "شهر"), "⺼": ("moon, body", "ماه، بدن"), "⺹": ("old", "پیر"),
    "⺡": ("water", "آب"), "⺅": ("person", "آدم"), "⺘": ("hand", "دست"), "⺖": ("heart", "دل"),
    "⺾": ("grass", "علف"), "⻌": ("road", "راه"), "⻍": ("road", "راه"), "⺨": ("dog", "سگ"),
    "⻂": ("clothes", "لباس"), "⺭": ("altar", "محراب"), "⺩": ("jewel", "جواهر"), "⺊": ("fortune", "فال"),
    "禾": ("grain", "غله"), "寸": ("inch, hand", "وجب، دست"), "艮": ("stop", "ایست"), "酉": ("sake jar", "کوزه"),
    "卜": ("fortune", "فال"), "匕": ("spoon", "قاشق"), "且": ("stack", "پشته"), "刀": ("sword", "شمشیر"),
    "云": ("cloud", "ابر"), "尺": ("measure", "اندازه"), "走": ("run", "دویدن"), "辰": ("dragon", "اژدها"),
    "聿": ("brush", "قلم‌مو"), "匸": ("box", "جعبه"), "其": ("basket", "سبد"), "廾": ("two hands", "دو دست"),
    "毋": ("mother", "مادر"), "乍": ("saw", "اره"), "开": ("two posts", "دو ستون"), "韋": ("leather", "چرم"),
    "禺": ("monkey", "میمون"), "冓": ("frame", "قاب"), "廿": ("twenty", "بیست"), "也": ("snake", "مار"),
    "豕": ("pig", "خوک"), "帚": ("broom", "جارو"), "斗": ("ladle", "ملاقه"), "巴": ("snake", "مار"),
    "甬": ("tube", "لوله"), "壬": ("load", "بار"), "亥": ("pig", "خوک"), "甲": ("shell", "لاک"),
    "袁": ("robe", "ردا"), "亦": ("also", "همچنین"), "疋": ("foot", "پا"), "勺": ("ladle", "ملاقه"),
    "乂": ("cross", "ضربدر"), "昜": ("sunshine", "آفتاب"), "曽": ("increase", "افزایش"), "兌": ("brother", "برادر"),
    "咅": ("stand and mouth", "ایستادن و دهان"), "戈": ("halberd", "تبرزین"),
}


def kanji_rows():
    with open(os.path.join(ROOT, "data", "kanji", "content.tsv"), encoding="utf-8") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def book_units():
    """data/kanji/book_order.tsv: which kanji each lesson unit teaches, in order (a topic map only)."""
    units = {}
    with open(os.path.join(ROOT, "data", "kanji", "book_order.tsv"), encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            for ch in r["kanji"]:
                units.setdefault(ch, int(r["unit"]))
    return units


def strokes_and_parts(kvg_dir, ch):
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
    top = next((g for g in root.iter(f"{ns}g") if g.get(f"{KVG}element") == ch), None)
    parts = []
    if top is not None:
        for g in top.findall(f"{ns}g"):
            el = g.get(f"{KVG}element")
            if el and el != ch and el not in [p[0] for p in parts]:
                parts.append([el, g.get(f"{KVG}original") or ""])
        radical = next((g.get(f"{KVG}element") for g in top.iter(f"{ns}g") if g.get(f"{KVG}radical") == "general"), None)
    else:
        radical = None
    return {"s": paths, "n": nums}, parts, radical


def main(kvg_dir):
    kanjidic = json.load(open(os.path.join(ROOT, "backend", "data", "kanji.json"), encoding="utf-8"))
    rows = kanji_rows()
    content = {r["kanji"]: r for r in rows}

    # each kanji's app words, and which reading the word uses (on, kun, or a special reading)
    words, usage = {}, Counter()
    for w in vocab.WORDS:
        if not w["has_kanji"]:
            continue
        parts = readings.split(w["kanji"], w["reading"] or w["kanji"]) or []
        by_char = {}
        for ch, used, base in parts:
            if base is None:
                continue
            on, kun = readings.readings_of(ch)
            by_char.setdefault(ch, ("on" if base in on else "kun" if base in kun else "", base))
        for ch in dict.fromkeys(c for c in w["kanji"] if c in content):
            kind, base = by_char.get(ch, ("", ""))
            words.setdefault(ch, []).append([w["id"], kind, base])
            usage[ch] += 1

    out_dir = os.path.join(ROOT, "frontend", "public", "kanji")
    os.makedirs(out_dir, exist_ok=True)
    data, missing = {}, []
    for ch, r in content.items():
        got = strokes_and_parts(kvg_dir, ch)
        if not got:
            missing.append(ch)
            strokes, parts, radical = None, [], None
        else:
            strokes, parts, radical = got
            with open(os.path.join(out_dir, f"{ord(ch):05x}.json"), "w", encoding="utf-8") as f:
                json.dump(strokes, f, separators=(",", ":"))
        kd = kanjidic.get(ch, {})
        data[ch] = {"kw": r["keyword_en"], "fa": r["meaning_fa"], "story": r["story_en"],
                    "lv": r["level"], "draft": r.get("reviewed", "").strip() != "1",
                    "s": kd.get("s") or (len(strokes["s"]) if strokes else None),
                    "parts": parts, "rad": radical, "has_strokes": bool(strokes)}

    # look-alikes: kanji that share a part, with a close stroke count
    by_part = {}
    for ch, d in data.items():
        for p, orig in d["parts"]:
            by_part.setdefault(p, set()).add(ch)
            if orig:
                by_part.setdefault(orig, set()).add(ch)
    for ch, d in data.items():
        score = Counter()
        for p, orig in d["parts"]:
            for other in by_part.get(p, ()) | by_part.get(orig, set()):
                if other != ch:
                    score[other] += 2
        if ch in by_part:                                  # kanji built from this one look alike too
            for other in by_part[ch]:
                score[other] += 1
        cands = sorted(score, key=lambda o: (-score[o], abs((data[o]["s"] or 0) - (d["s"] or 0)),
                                              LEVELS.index(data[o]["lv"])))
        d["like"] = cands[:6]

    # lesson order: first the 45 units of the book order (the 500 basic kanji), then level by level;
    # inside a level simpler kanji first (fewer strokes), then the most used
    units = {ch: u for ch, u in book_units().items() if ch in data}      # 々 is a mark, not a kanji to learn
    for ch, u in units.items():
        data[ch]["unit"] = u
    def key(ch):
        return (data[ch]["s"] or 99, -usage[ch], ch)
    by_level = {lv: sorted([c for c in data if data[c]["lv"] == lv and c not in units], key=key) for lv in LEVELS}
    n2_top = set(sorted(by_level["N2"], key=lambda c: -usage[c])[:EXTRA_N2])
    order = (list(units) + by_level["N5"] + by_level["N4"] + by_level["N3"]
             + [c for c in by_level["N2"] if c in n2_top] + [c for c in by_level["N2"] if c not in n2_top]
             + by_level["N1"] + by_level["Other"])
    assert len(order) == len(data)

    part_names = {p: {"en": en, "fa": fa} for p, (en, fa) in PART_NAMES.items()}
    out = {"kanji": data, "order": order, "words": words, "part_names": part_names}
    path = os.path.join(ROOT, "backend", "data", "kanji_learn.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(len(data), "kanji;", len(missing), "without strokes:", "".join(missing))
    print(os.path.getsize(path) // 1024, "KB kanji_learn.json")


if __name__ == "__main__":
    main(sys.argv[1])
