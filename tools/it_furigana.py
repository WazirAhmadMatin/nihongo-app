"""Add furigana (and the step's key words) to every Japanese line of backend/data/it_japanese.json.

Each Japanese string gets a twin "<field>_r": a list of segments [text, reading, word id].
  reading  hiragana over the kanji ("" when the text has no kanji)
  word id  an IT word of the step this text belongs to ("" when it isn't one), shown tappable

Run after editing the course (needs: pip install fugashi unidic-lite):
    python3 tools/it_furigana.py
"""
import json, os, re

import fugashi

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "..", "backend", "data", "it_japanese.json")
KANJI = re.compile(r"[㐀-鿿々〆ヶ]")
TAGGER = fugashi.Tagger()
FIX = {"二日": "ふつか", "一日": "いちにち", "今日": "きょう", "明日": "あした", "一人": "ひとり", "二人": "ふたり",
       "大人": "おとな", "上手": "じょうず", "下手": "へた", "何人": "なんにん", "何名": "なんめい", "一つ": "ひとつ",
       "二つ": "ふたつ", "三つ": "みっつ", "一言": "ひとこと", "十分": "じゅうぶん", "御社": "おんしゃ", "貴社": "きしゃ",
       "弊社": "へいしゃ", "本日": "ほんじつ", "先日": "せんじつ", "昨日": "きのう", "今年": "ことし", "一点": "いってん",
       "何件": "なんけん", "何時": "なんじ", "何日": "なんにち", "今回": "こんかい", "次回": "じかい", "前日": "ぜんじつ",
       "当日": "とうじつ", "一日中": "いちにちじゅう", "今日中": "きょうじゅう", "十日": "とおか", "二十日": "はつか"}

# Readings that depend on the words around them, set last. One group = one stretch of text that gets the reading.
TENS = "(?:[二三四五六七八九]?十)"
AROUND = [(re.compile(p), r) for p, r in (
    ("(日本)", "にほん"), ("(私)", "わたし"), ("外国(人)", "じん"), ("〜(人)", "にん"), ("(人日)", "にんにち"),
    ("曜(日)", "び"), ("(?:入社|希望|出荷|営業|購入)(日)", "び"), ("年(月日)", "がっぴ"), ("十(二日)", "ににち"),
    ("(?<!十)(一)(?=[件個回]|週間|か月)", "いっ"), ("(九)時", "く"), ("(四)月", "し"), ("(四)時", "よ"), ("(八)件", "はっ"),
    (f"({TENS})(?=[件％])", None), (f"({TENS}分)", None), ("(二〇〇五)", "にせんご"), ("(二〇二一)", "にせんにじゅういち"),
    ("(九九九)", "きゅうひゃくきゅうじゅうきゅう"), ("(一行)", "いちぎょう"), ("第三(版)", "ぱん"), ("(?:前の|古い)(版)", "はん"),
    ("(何)(?=[かをがもす])", "なに"), ("の(方)(?=[もはを]|$)", "かた"), ("(言)う", "い"), ("(他)の機能", "ほか"),
    ("後ろ(倒)", "だお"), ("使い(勝手)", "がって"), ("予定(通)", "どお"), ("報連(相)", "そう"), ("(朝会)", "あさかい"),
    ("仕様(書)だ", "しょ"), ("確認(不足)", "ぶそく"), ("末(払)", "ばら"), ("株式(会社)", "がいしゃ"), ("決裁が(下)", "お"))]
DIGIT = dict(zip("二三四五六七八九", ("に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう")))


def tens(s):
    """二十 before 件, ％ and in minutes: にじゅっ, にじゅっぷん"""
    return DIGIT.get(s[0], "") + "じゅっ" + ("ぷん" if s.endswith("分") else "")


def around(segs, rules=AROUND):
    """[[text, reading]] with the readings of AROUND"""
    text = "".join(s for s, _ in segs)
    for pat, reading in rules:
        for m in pat.finditer(text):
            a, b = m.span(1)
            said = reading(m[1]) if callable(reading) else reading or tens(m[1])
            out, pos = [], 0
            for s, r in segs:
                x, y = pos, pos + len(s)
                pos = y
                if y <= a or x >= b:
                    out.append([s, r])
                    continue
                assert not r or (x >= a and y <= b), f"{text}: {s} is wider than {m[1]}"
                out += [[t, k] for t, k in ((s[:max(0, a - x)], ""), (m[1], said) if x <= a else ("", ""),
                                            (s[b - x:] if y > b else "", "")) if t]
            segs = out
    return segs


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s or "")


def align(surface, reading):
    """[(text, ruby)] for one token: ruby only over the kanji, kana kept outside (遅れる → 遅|おく + れる)."""
    if not KANJI.search(surface) or not reading:
        return [(surface, "")]
    parts = re.findall(r"[㐀-鿿々〆ヶ]+|[^㐀-鿿々〆ヶ]+", surface)
    pat = "".join("(.+?)" if KANJI.match(p) else "(" + re.escape(hira(p)) + ")" for p in parts)
    m = re.fullmatch(pat, reading)
    if not m:
        return [(surface, reading)]
    return [(p, g if KANJI.match(p) else "") for p, g in zip(parts, m.groups())]


def ruby(text, fix=FIX, rules=AROUND):
    out = []
    i = 0
    toks = list(TAGGER(text))
    while i < len(toks):
        # known compounds the dictionary reads wrongly when split
        hit = None
        for n in (4, 3, 2, 1):
            s = "".join(t.surface for t in toks[i:i + n])
            if len(toks[i:i + n]) == n and s in fix:
                hit = (s, fix[s], n)
                break
        if hit:
            out += align(hit[0], hit[1]); i += hit[2]; continue
        t = toks[i]
        kana = getattr(t.feature, "kana", None) or ""
        out += align(t.surface, hira(kana) if kana and kana != "*" else "")
        i += 1
    # merge neighbours without ruby; keep the original spacing (the tagger drops spaces)
    segs, pos = [], 0
    for s, r in out:
        j = text.find(s, pos)
        if j > pos:
            segs.append([text[pos:j], ""])
        segs.append([s, r]); pos = j + len(s) if j >= 0 else pos + len(s)
    if pos < len(text):
        segs.append([text[pos:], ""])
    merged = []
    for s, r in around(segs, rules):
        if merged and not r and not merged[-1][1]:
            merged[-1][0] += s
        else:
            merged.append([s, r])
    return merged


def forms(term):
    """Ways an IT word shows up in a sentence: as written, and the stem of する-verbs."""
    t = re.sub(r"（.*?）", "", term).strip("〜")
    out = {t}
    if t.endswith("する"):
        out.add(t[:-2])
    elif t.endswith("る") and len(t) >= 3 and KANJI.search(t):   # 遅れる → 遅れ (遅れが…, 遅れています)
        out.add(t[:-1])
    return {f for f in out if len(f) >= 2}


def with_words(segs, words):
    """Mark the spans that are one of the step's words: [text, reading, word id]."""
    text = "".join(s for s, _ in segs)
    marks = [""] * len(text)
    for vid, fs in sorted((w for w in words if w[1]), key=lambda w: -max(len(f) for f in w[1])):
        for f in sorted(fs, key=len, reverse=True):
            for m in re.finditer(re.escape(f), text):
                if not any(marks[m.start():m.end()]):
                    marks[m.start():m.end()] = [vid] * len(f)
    out, pos = [], 0
    for s, r in segs:
        ids = marks[pos:pos + len(s)]
        if r or len(set(ids)) == 1:              # a ruby segment stays whole (its word id from its first char)
            out.append([s, r, ids[0] if ids else ""])
        else:                                    # plain kana text: split where marks change
            k = 0
            while k < len(s):
                e = k
                while e < len(s) and ids[e] == ids[k]:
                    e += 1
                out.append([s[k:e], "", ids[k]])
                k = e
        pos += len(s)
    merged = []
    for s, r, w in out:
        if merged and not r and not merged[-1][1] and merged[-1][2] == w:
            merged[-1][0] += s
        else:
            merged.append([s, r, w])
    return merged


def main():
    d = json.load(open(PATH, encoding="utf-8"))
    unit_words = {}
    for v in d["vocab"]:
        unit_words.setdefault(v["unit"], []).append((v["id"], forms(v["term"])))
    R = lambda text, words=(): with_words(ruby(text), words)
    for v in d["vocab"]:
        v["example_r"] = R(v["example"], [(v["id"], forms(v["term"]))])
    for e in d["expressions"]:
        e["phrase_r"] = R(e["phrase"])
        for k in ("casual", "polite", "very_polite"):
            if e["register"].get(k):
                e["register"][k + "_r"] = R(e["register"][k])
        for ln in e["dialogue"]:
            ln["jp_r"] = R(ln["jp"], unit_words.get(e["unit"], []))
    for m in d["missions"]:
        w = unit_words.get(m["unit"], [])
        for ln in m["dialogue"]:
            ln["jp_r"] = R(ln["jp"], w)
        for q in m["quiz"]:
            q["situation_r"] = R(q["situation"])
            q["options_r"] = [R(o) for o in q["options"]]
    for t in d["templates"]:
        t["subject_r"] = R(t["subject"])
        t["body_r"] = [R(line) for line in t["body"].split("\n")]
    for dr in d["drills"]:
        dr["spec_r"] = [R(line) for line in dr["spec"].split("\n")]
        for q in dr["questions"]:
            q["q_r"] = R(q["q"])
            q["options_r"] = [R(o) for o in q["options"]]
    json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("furigana added")


if __name__ == "__main__":
    main()
