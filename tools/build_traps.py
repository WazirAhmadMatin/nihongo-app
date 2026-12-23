"""
Precompute meaning "traps" for every word and store them in the vocabulary DB
(table `traps`), so quizzes can offer wrong answers that are close but not correct.

For each word, candidates are words of the same part of speech (same or easier level).
They're ranked by how related their English meanings are (spaCy word vectors), with a
bonus for the same topic or a shared kanji. Candidates that would also be a correct
answer are dropped: same key English word, WordNet synonyms, or the identical meaning.

Run once after changing the vocabulary (needs: pip install spacy nltk; the
en_core_web_md model; the NLTK WordNet corpus):
    python tools/build_traps.py
"""
import json, os, re, sqlite3, sys

import numpy as np
import spacy
from jamdict import Jamdict
from nltk.corpus import wordnet as wn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, "backend", "data", "jlpt_vocab.sqlite")
ORDER = ["N5", "N4", "N3", "N2", "N1"]
KEEP = 15

STOP = set("""a an the to of for in on at by with from up out off into over as and or be is are
something someone somebody one's oneself (someone's (something) etc thing things polite form
casual version formal honorific humble used do make get""".split())

nlp = spacy.load("en_core_web_md", disable=["parser", "ner"])
jam = Jamdict()


def dict_lemmas(word: str, reading: str) -> set:
    """Every English content word in all JMdict senses of this word: a trap must not be one of
    them, or it would be another correct answer (飲む = take medicine, but also drink)."""
    out = set()
    w = re.sub(r"[〜~()（）]", "", word)
    # look up the written form; the reading alone would also match unrelated homophones
    for q in ({w} if kanji(w) else {w, reading}) - {"", None}:
        try:
            res = jam.lookup(q, strict_lookup=True)
        except Exception:
            continue
        for e in res.entries[:3]:
            forms = {k.text for k in e.kanji_forms} | {k.text for k in e.kana_forms}
            if q not in forms:
                continue
            for sense in e.senses:
                for g in sense.gloss:
                    out |= {t.lemma_.lower() for t in content(re.sub(r"\([^)]*\)", " ", g.text))}
    return out


def senses(gloss: str) -> list[str]:
    g = re.sub(r"\([^)]*\)", " ", gloss or "")          # drop notes in brackets
    return [s.strip() for s in re.split(r"[,;/]", g) if s.strip()]


def content(text: str) -> list:
    return [t for t in nlp(text) if t.is_alpha and t.lower_ not in STOP and not t.is_stop]


def kanji(s: str) -> set:
    return {c for c in s if "一" <= c <= "鿿"}


def main():
    con = sqlite3.connect(DB)
    rows = con.execute("SELECT id, level, word, reading, pos, meaning, topic_no FROM vocab").fetchall()
    words = []
    for wid, lv, word, reading, pos, meaning, topic in rows:
        toks = [t for s in senses(meaning) for t in content(s)]
        vecs = [t.vector for t in toks if t.has_vector]
        v = np.mean(vecs, axis=0) if vecs else None
        if v is not None:
            v = v / (np.linalg.norm(v) or 1)
        lemmas = {t.lemma_.lower() for t in toks}
        syn = set()
        for l in lemmas:
            for s in wn.synsets(l)[:4]:
                syn.add(s.name())
        words.append(dict(id=wid, lv=lv, word=word, pos=set((pos or "").split(";")) - {""},
                          dict_lemmas=dict_lemmas(word, reading or word),
                          meaning=meaning, topic=topic, v=v, lemmas=lemmas, syn=syn, kj=kanji(word)))
    print(len(words), "words")
    by_lv = {lv: [w for w in words if w["lv"] == lv] for lv in ORDER}
    out = []
    for i, w in enumerate(words):
        if w["v"] is None:
            continue
        allowed = ORDER[max(0, ORDER.index(w["lv"]) - 1): ORDER.index(w["lv"]) + 1] if w["lv"] in ORDER else ["N4"]
        cands = [c for lv in allowed for c in by_lv[lv]]
        scored = []
        for c in cands:
            if c["id"] == w["id"] or c["v"] is None or not (c["pos"] & w["pos"]):
                continue
            if c["lemmas"] & w["lemmas"] or c["syn"] & w["syn"]:   # would also be correct
                continue
            if c["lemmas"] & w["dict_lemmas"] or w["lemmas"] & c["dict_lemmas"]:   # another real meaning
                continue
            if c["meaning"].lower() == w["meaning"].lower():
                continue
            # The md model merges close words into one vector (son = daughter = 1.0), so a high
            # similarity means "related", not "same". Real synonyms are caught above by WordNet.
            sim = float(np.dot(w["v"], c["v"]))
            score = sim + (0.08 if c["topic"] == w["topic"] and c["lv"] == w["lv"] else 0) \
                        + (0.06 if c["kj"] & w["kj"] else 0)
            scored.append((score, c["id"]))
        scored.sort(reverse=True)
        out.append((w["id"], json.dumps([cid for _, cid in scored[:KEEP]])))
        if i % 1000 == 0:
            print(i, w["word"], w["meaning"], "→", [next(x["meaning"] for x in words if x["id"] == cid) for _, cid in scored[:4]])
            sys.stdout.flush()
    con.execute("DROP TABLE IF EXISTS traps")
    con.execute("CREATE TABLE traps (word_id TEXT PRIMARY KEY, ids TEXT)")
    con.executemany("INSERT INTO traps VALUES (?,?)", out)
    con.commit()
    con.execute("VACUUM")
    con.close()
    print("saved", len(out))


if __name__ == "__main__":
    main()
