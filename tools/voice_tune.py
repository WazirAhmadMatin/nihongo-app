"""The melody of a word said alone, compared with its accent in the dictionary (電話 stays high, 海 falls after its first mora).

ZONOS3 goes on talking after a word on its own, and gets its melody wrong more often than in a sentence. So the word is said in a longer
line, cut out at the pause after it, and the take with the melody nearest to the dictionary's is kept.
"""
import re

import fugashi
import numpy as np
import pyopenjtalk
import pyworld

from voice_ear import phones
from voice_readings import kata, sound

RATE = 16000
STEP = RATE // 200                                                      # 5 ms
_tagger = fugashi.Tagger()


def morae(kana: str) -> list:
    return re.findall("[ァ-ヶー][ャュョァィゥェォヮ]?", kata(kana))


def accents(term: str, kana: str) -> set:
    """After which mora the voice may fall (0: it doesn't); empty when the dictionaries don't know"""
    n, words = len(morae(kana)), [w for w in pyopenjtalk.run_frontend(term) if w["mora_size"]]
    if (not words or sum(w["mora_size"] for w in words) != n or any(w["chain_flag"] != 1 for w in words[1:])
            or sound("".join(w["pron"] for w in words).replace("’", "")) != sound(kana)):
        return set()
    found, tokens = {words[0]["acc"]}, list(_tagger(term))
    if len(tokens) == 1:
        found |= {int(a) for a in (tokens[0].feature.aType or "").split(",") if a.isdigit()}
    return {0 if a >= n else a for a in found}


def _shape(a: int, n: int) -> np.ndarray:
    """Semitones per mora for this accent: low, high, a slow fall, and a clear one after the accent"""
    return np.array([max(-9, (-2.5 if m == 1 and a != 1 else 0) - 0.4 * max(0, m - 2) if a == 0 or m <= a else -4 - 1.5 * (m - a - 1) - 0.4 * max(0, m - 2))
                     for m in range(1, n + 1)])


def off_tune(heights: np.ndarray, may: set) -> float:
    """0: no other accent fits this melody better; above about 0.4 it sounds like another one"""
    ok = ~np.isnan(heights)
    if not may or ok.sum() < 2:
        return 0.0
    y = heights[ok] - heights[ok].mean()
    cost = []
    for a in range(len(heights)):
        t = _shape(a, len(heights))[ok]
        t = t - t.mean()
        cost.append(min(np.sqrt(np.mean((y - c * t) ** 2)) + 0.15 * abs(c - 1) for c in np.arange(0.5, 2.01, 0.1)))
    return float(min(cost[a] for a in may if a < len(cost)) - min(cost))


HARD = {"g": "k", "b": "p", "d": "t"}


def heard_as(ours: list, heard: list, at: list) -> list:
    """Every place where the word is heard: [(when each of its phonemes starts, how many phonemes of what was heard it takes, from which)].
    What the ear writes in more than one way counts as the same: めい as "mee" or "mei", バッグ as "bakku", a long vowel written once"""
    out = []
    for s in range(len(heard)):
        k, when = s, []
        for i, p in enumerate(ours):
            h, before = heard[k] if k < len(heard) else "", ours[i - 1] if i else ""
            if (h == p or before == "e" == p and h == "i" or before == "o" == p and h == "u" or before == "cl" and HARD.get(p) == h
                    or {h, p} in ({"r", "d"}, {"h", "w"})):                 # the particle は
                when.append(at[k])
                k += 1
            elif p == "cl" and i in (0, len(ours) - 1):                 # っぱなし, うまっ: nothing to hear
                when.append(when[-1] + 0.01 if i else at[k])
            elif i and p in "aiueo" and (p == before or before == "e" and p == "i") and (at[k] if k < len(at) else when[-1] + 1) - when[-1] >= 0.17:
                when.append(when[-1] + 0.09)                            # one long vowel: long enough to be two
            else:
                break
        if len(when) == len(ours):
            k += len(ours) > 4 and p in "aiueo" and heard[k:k + 1] == [p]        # セキュリティ: the last vowel drawn out a little
            out.append((when, k - s, s))
    return out


def cuts(x: np.ndarray, kana: str, may: set, heard: list, at: list, pause: float = 0.08) -> list:
    """Every time the word (kana) is said right in this sound (16000 a second) with a pause after it: [(off tune, from, to, where the next sound starts)] in seconds"""
    ours, parts = phones(kana), morae(kana)
    if not ours or len(x) < RATE // 4:
        return []
    ends = [len(phones("".join(parts[:i]))) for i in range(1, len(parts) + 1)]
    x = x.astype(np.float64)
    f0, t = pyworld.dio(x, RATE, f0_floor=70, f0_ceil=600, frame_period=5)
    f0 = pyworld.stonemask(x, f0, t, RATE)
    loud = np.array([np.sqrt(np.mean(y ** 2)) if len(y := x[i * STEP:(i + 2) * STEP]) else 0 for i in range(len(f0))])
    on, voiced = loud > 0.03 * loud.max(), (f0 > 0) & (loud > 0.05 * loud.max())
    frame = lambda s: min(len(on), max(0, int(s * 200)))
    need, out = int(pause * 200), []
    for when, size, s in heard_as(ours, heard, at):
        limit = frame(at[s + size]) if s + size < len(heard) else len(on)
        end = next((i for i in range(frame(when[-1]) + 4, limit) if not on[i:i + need].any() and (i + need <= limit or limit == len(on))), None)
        if end is None or size < len(ours) and end / 200 - when[-1] < 0.05:         # it runs into the next word, or its long vowel is short
            continue
        after = next((i for i in range(end, len(on)) if on[i]), len(on))
        start = frame(when[0])
        while start > 0 and on[start - 4:start].any():
            start -= 1
        if when[0] - start / 200 > 0.35:                                # the sound before it runs into the word
            continue
        heights = []
        for i, e in enumerate(ends):
            a = max(0, when[e - 1] - 0.01)
            b = max(a + 0.04, when[ends[i]] if i + 1 < len(ends) else end / 200)
            f = f0[frame(a):frame(b)][voiced[frame(a):frame(b)]]
            heights.append(12 * np.log2(np.median(f)) if len(f) > 2 else np.nan)
        out.append((off_tune(np.array(heights), may), start / 200, end / 200, after / 200))
    return out
