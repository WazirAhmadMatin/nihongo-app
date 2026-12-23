"""The grammar clips in ZONOS3-Mini (owner's choice, Dec 23 2026), run by the "Grammar voices (ZONOS3)" workflow.

ZONOS3 has no switch for the reading of a kanji (金 as かね or きん). So every take is listened to by a small recognizer that writes
kana, and compared with our furigana. A word that sounds different is written in kana for the next take; the best take is kept.
  python tools/build_voices_zonos.py --server http://127.0.0.1:1919 --part 0/18
report.json: per clip the take that was kept, what was heard, and the words still in doubt.
"""
import argparse
import base64
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from difflib import SequenceMatcher

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "backend")]
import grammar                                                          # noqa: E402
from voice_readings import KANJI, flat, kata, sound                     # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("--server", default="http://127.0.0.1:1919")
p.add_argument("--out", default=os.path.join(HERE, "..", "frontend", "public", "grammar_audio"))
p.add_argument("--part", default="0/1")
p.add_argument("--ids", default="", help="a file with clip ids (empty = all)")
p.add_argument("--compare", default="", help="a folder of clips of another voice that are read right: the recognizer is tried on them too")
args = p.parse_args()

SR = 44100
VOICES = {"man": "zonos_man.npy", "woman": "zonos_woman.npy"}           # tools/voices: fumifumi (ACML 1.0) and ZONOS3's own Sakura
CREDIT = {"man": "ZONOS3-Mini: fumifumi", "woman": "ZONOS3-Mini: Sakura"}
VOICE = {r: base64.b64encode(open(os.path.join(HERE, "voices", f), "rb").read()).decode() for r, f in VOICES.items()}
hira = lambda s: "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in s)
DOUBT = 4.0                                                             # how much better (log) the heard word must fit than ours


# ---- speaking ----
def speak(text: str, role: str, seed: int) -> np.ndarray:
    body = {"text": text, "language": "ja", "text_normalization": False, "stream": False, "format": "wav", "seed": seed,
            "speaker_embedding_base64": VOICE[role], "speaker_embedding_name": VOICES[role], "speaker_mode": "embedding", "decoder": "full_mr"}
    q = urllib.request.Request(args.server + "/v2/generate", json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        wav = urllib.request.urlopen(q, timeout=300).read()
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{e.code} {e.read()[:500]} for {text}")
    x = np.frombuffer(wav[wav.index(b"data") + 8:], np.int16).astype(np.float32) / 32768
    loud = np.flatnonzero(np.abs(x) > 0.01)                             # the silence around the sentence goes
    return x[max(0, loud[0] - SR // 12):loud[-1] + SR // 5] if len(loud) else x


# ---- listening ----
import torch                                                            # noqa: E402
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor              # noqa: E402
EAR = "vumichien/wav2vec2-large-xlsr-japanese-hiragana"
_proc, _ear = Wav2Vec2Processor.from_pretrained(EAR), Wav2Vec2ForCTC.from_pretrained(EAR).eval()
VOCAB, BLANK = _proc.tokenizer.get_vocab(), _proc.tokenizer.pad_token_id


def logprobs(x: np.ndarray) -> torch.Tensor:
    import torchaudio.functional as F
    y = F.resample(torch.from_numpy(x.copy()), SR, 16000).numpy()
    with torch.inference_mode():
        return _ear(_proc(y, sampling_rate=16000, return_tensors="pt").input_values).logits[0].log_softmax(-1)


def fit(lp: torch.Tensor, kana: str) -> float:
    """How well a line of kana fits the sound (minus log probability)"""
    t = torch.tensor([VOCAB[c] for c in kana if c in VOCAB])
    return float(torch.nn.functional.ctc_loss(lp[:, None], t[None], [len(lp)], [len(t)], blank=BLANK, reduction="sum")) if len(t) else 0.0


def heard(lp: torch.Tensor) -> str:
    names = {v: k for k, v in VOCAB.items()}
    ids = [int(i) for i, before in zip(lp.argmax(-1), [-1, *lp.argmax(-1)]) if int(i) != int(before)]
    return "".join(names[i] for i in ids if i != BLANK and len(names[i]) == 1 and names[i] != "|")


def judge(segs: list, x: np.ndarray) -> dict:
    """What was heard, how far it is from our reading (0 = the same), and the words with kanji that sound different"""
    lp = logprobs(x)
    ours, owner = "", []
    for n, (t, r, *_) in enumerate(segs):
        for c in hira(flat(r or t)):
            if c in VOCAB and c != "|":
                ours += c
                owner.append(n)
    said = heard(lp)
    ops = SequenceMatcher(None, sound(ours), sound(said), autojunk=False).get_opcodes()
    base, doubt, wrong = fit(lp, ours), {}, 0
    for op, a, b, c, d in ops:
        if op != "equal":
            wrong += max(b - a, d - c)
    for n, (t, r, *_) in enumerate(segs):
        if not (r and KANJI.search(t)) or n not in owner:
            continue
        i, j = owner.index(n), len(owner) - owner[::-1].index(n)
        there = [(a, b, c, d) for op, a, b, c, d in ops if op != "equal" and a < j and (b > i or a == b >= i)]
        if there:                                                       # our line with this word as it was heard
            a, b = min(i, there[0][0]), max(j, there[-1][1])
            c = there[0][2] - max(0, there[0][0] - a)
            d = there[-1][3] + max(0, b - there[-1][1])
            gain = base - fit(lp, ours[:a] + said[max(0, c):d] + ours[b:])
            if gain > DOUBT:
                doubt[n] = [t, r, said[max(0, c):d], round(gain, 1)]
    return {"heard": said, "off": round(wrong / max(1, len(ours)), 3), "doubt": doubt}


# ---- a sentence, as often as it takes ----
def written(segs: list, kana=(), how=hira) -> str:
    """The text for the voice. Numbers and the words in doubt are written as they are read."""
    return "".join(how(kata(r)) if r and (n in kana or re.search("[0-9０-９]", t)) else t for n, (t, r, *_) in enumerate(segs))


def sentence(segs: list, role: str):
    takes, kana = [], set()
    for seed, how in ((1, hira), (2, hira), (3, kata), (4, hira)):
        text = written(segs, kana, how)
        x = speak(text, role, seed)
        j = judge(segs, x)
        takes.append((sum(min(20, d[3]) for d in j["doubt"].values()) + 40 * max(0, j["off"] - 0.1), x, {"text": text, **j}))
        if not j["doubt"] and j["off"] <= 0.3:
            break
        kana |= set(j["doubt"])
    best = min(range(len(takes)), key=lambda i: takes[i][0])
    return takes[best][1], {"kept": best, "takes": [{**t[2], "doubt": list(t[2]["doubt"].values())} for t in takes]}


def save(pcm: np.ndarray, clip: str):
    pcm = (pcm.clip(-1, 1) * 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5", "-ar", "44100", "-c:a", "aac", "-b:a", "48k",
                    "-movflags", "+faststart", os.path.join(args.out, f"{clip}.m4a")], input=pcm.tobytes(), check=True)


def main():
    want = {i: ("man" if n % 2 else "woman", [segs]) for n, (i, segs) in enumerate(grammar.spoken().items())}
    want.update({i: ("woman", part) for i, part in grammar.told().items()})             # letters and cases: one narrator
    if args.ids:
        want = {i: want[i] for i in open(args.ids).read().split() if i in want}
    k, n = map(int, args.part.split("/"))
    todo = list(want.items())[k::n]
    os.makedirs(args.out, exist_ok=True)
    report, voices, start = {}, {}, time.time()
    for m, (clip, (role, part)) in enumerate(todo, 1):
        done = [sentence(segs, role) for segs in part]
        gap = np.zeros(int(SR * 0.35), np.float32)
        save(np.concatenate([x for i, (sound_, _) in enumerate(done) for x in ((gap, sound_) if i else (sound_,))]), clip)
        report[clip], voices[clip] = [r for _, r in done], [CREDIT[role]]
        other = os.path.join(args.compare, clip + ".m4a")
        if args.compare and os.path.exists(other) and len(part) == 1:
            raw = subprocess.run(["ffmpeg", "-v", "error", "-i", other, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
            report[clip][0]["other"] = judge(part[0], np.frombuffer(raw, np.float32))
        if m % 20 == 0 or m == len(todo):
            print(m, "of", len(todo), f"{(time.time() - start) / m:.1f} s each", flush=True)
    for name, data in (("report", report), ("voices", voices)):
        json.dump(data, open(os.path.join(args.out, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    main()
