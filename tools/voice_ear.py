"""Listens to a recorded sentence and says which kanji were not read as our furigana shows.

The recognizer writes phonemes (japanese-hubert-base-phoneme-ctc, Apache 2.0; its training chose between the possible readings of a word by
ear, so it doesn't guess from the text). A word is in doubt when what was heard in its place fits the sound clearly better than our reading.
"""
import re
from difflib import SequenceMatcher

import numpy as np
import torch
import torchaudio.functional as F
from transformers import AutoModelForCTC, AutoTokenizer

from voice_readings import KANJI, flat, kata

EAR = "prj-beatrice/japanese-hubert-base-phoneme-ctc-v4"
ROWS = {"": "アイウエオ", "k": "カキクケコ", "s": "サ_スセソ", "t": "タ__テト", "n": "ナニヌネノ", "h": "ハヒ_ヘホ", "m": "マミムメモ", "y": "ヤ_ユ_ヨ",
        "r": "ラリルレロ", "w": "ワ____", "g": "ガギグゲゴ", "z": "ザ_ズゼゾ", "d": "ダ__デド", "b": "バビブベボ", "p": "パピプペポ"}
KANA = {c: [x for x in (row, v) if x] for row, line in ROWS.items() for c, v in zip(line, "aiueo") if c != "_"}
KANA |= {"シ": ["sh", "i"], "チ": ["ch", "i"], "ツ": ["ts", "u"], "フ": ["f", "u"], "ジ": ["j", "i"], "ヂ": ["j", "i"], "ヅ": ["z", "u"], "ヲ": ["o"],
         "ヴ": ["b", "u"], "ン": ["N"], "ッ": ["cl"]}
SMALL = dict(zip("ャュョァィゥェォヮ", "auoaiueoa"))


def phones(kana: str) -> list:
    """The phonemes of a piece of kana; long vowels as they sound (とう = t o o, せい = s e e)"""
    out = []
    for c in kata(kana):
        if c in SMALL and out:
            out.pop()
            if c in "ャュョ" and out and len(out[-1]) == 1 and out[-1] not in "jy":
                out[-1] += "y"
            out.append(SMALL[c])
        elif c == "ー" and out and out[-1] in "aiueo":
            out.append(out[-1])
        elif c == "ウ" and out and out[-1] == "o":
            out.append("o")
        elif c == "イ" and out and out[-1] == "e":
            out.append("e")
        else:
            out += KANA.get(c, [])
    return out


_tok, _ear = AutoTokenizer.from_pretrained(EAR), AutoModelForCTC.from_pretrained(EAR).eval()
VOCAB = _tok.get_vocab()
NAMES, BLANK = {v: k for k, v in VOCAB.items()}, 0
same = {"I": "i", "U": "u", "dy": "j"}
alike = lambda ph: [{"h": "w", "z": "dz", "j": "dz"}.get(p, p) for p in ph]          # the particle は; ず and づ


def fit(lp, ph: list) -> float:
    """How badly a line of phonemes fits the sound (minus log probability)"""
    t = torch.tensor([VOCAB[p] for p in ph])
    return float(torch.nn.functional.ctc_loss(lp[:, None], t[None], [len(lp)], [len(t)], blank=BLANK, reduction="sum", zero_infinity=True))


def judge(segs: list, x: np.ndarray, rate: int, doubt_at: float = 3.0, pad: float = 0.5) -> dict:
    """{heard, at: when each phoneme starts (seconds), extra: phonemes after the end, end: when the last of our phonemes starts (seconds), off: how far from our reading (0 = the same), wrong: the same in phonemes, doubt: {segment: [text, our phonemes, heard, how much better]}}"""
    y = F.resample(torch.from_numpy(np.array(x, np.float32)), rate, 16000)
    y = torch.nn.functional.pad(y, (int(16000 * pad), int(16000 * pad)))            # without silence before it, the first word gets lost
    with torch.inference_mode():
        lp = _ear(y[None]).logits[0]
    lp = lp.clone()                                                     # an inference tensor can't be changed
    lp[:, [VOCAB["i"], VOCAB["u"]]] = torch.logaddexp(lp[:, [VOCAB["i"], VOCAB["u"]]], lp[:, [VOCAB["I"], VOCAB["U"]]])      # voiceless i, u
    lp = lp.log_softmax(-1)
    best = lp.argmax(-1).tolist()
    said = [(same.get(NAMES[i], NAMES[i]), at) for at, (i, before) in enumerate(zip(best, [-1, *best])) if i != before and i not in (0, 1, 2, 3)]
    said, when = [p for p, _ in said if p not in ("pau", "sil")], [at for p, at in said if p not in ("pau", "sil")]
    ours, owner = [], []
    after = [flat(s[0]) for s in segs[1:]] + [""]
    before = [""] + [flat(s[0]) for s in segs]
    for n, (t, r, *_) in enumerate(segs):
        ph = ["y", "u"] if (t, r) == ("言", "い") and after[n].startswith("う") else phones(flat(r or t))          # 言う sounds like ゆう
        ours += ph
        owner += [n] * len(ph)
    ops = [op for op in SequenceMatcher(None, alike(ours), alike(said), autojunk=False).get_opcodes() if op[0] != "equal"]
    base, doubt = fit(lp, ours), {}
    for n, (t, r, *_) in enumerate(segs):
        if not (r and KANJI.search(t)) or n not in owner or before[n][-1:].isdigit():       # a bare number before it is heard as part of it
            continue
        i, j = owner.index(n), len(owner) - owner[::-1].index(n)
        there = [(a, b, c, d) for _, a, b, c, d in ops if (a < j and b > i) or i <= a == b <= j]
        if there:                                                       # our line with this word as it was heard
            a, b = min(i, there[0][0]), max(j, there[-1][1])
            c, d = there[0][2] - max(0, there[0][0] - a), there[-1][3] + max(0, b - there[-1][1])
            gain = base - fit(lp, ours[:a] + said[max(0, c):d] + ours[b:])
            if gain > doubt_at:
                doubt[n] = [t, " ".join(ours[a:b]), " ".join(said[max(0, c):d]), round(gain, 1)]
    wrong = sum(max(b - a, d - c) for _, a, b, c, d in ops)
    extra = max([d - c for op, a, b, c, d in ops if a == b == len(ours)] or [0])         # words the voice made up after the end
    end = when[len(said) - extra - 1] * len(y) / len(lp) / 16000 - pad if len(said) > extra else 0                    # where our sentence is over
    return {"heard": " ".join(said), "at": [round(i * len(y) / len(lp) / 16000 - pad, 2) for i in when], "extra": extra, "end": round(end, 2), "off": round(wrong / max(1, len(ours)), 3), "wrong": wrong, "fit": round(base / max(1, len(ours)), 2), "doubt": doubt}
