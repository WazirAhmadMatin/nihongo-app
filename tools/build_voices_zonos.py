"""The clips of the grammar lessons and of the IT course in ZONOS3-Mini (owner's choice, Dec 23 2026), run by the "Grammar and IT voices (ZONOS3)" workflow.

ZONOS3 has no switch for the reading of a kanji (金 as かね or きん). So every take is listened to (voice_ear.py) and compared with
our furigana. A word that sounds different is written in kana for the next take, a sentence with words of its own is said again; the best
take is kept.
  python tools/build_voices_zonos.py --server http://127.0.0.1:1919 --part 0/18 [--what it]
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

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "backend")]
import grammar                                                          # noqa: E402
from voice_cast import it_lines                                         # noqa: E402
from voice_ear import judge                                             # noqa: E402
from voice_readings import kata                                         # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("--server", default="http://127.0.0.1:1919")
p.add_argument("--what", default="grammar", choices=("grammar", "it"))
p.add_argument("--out", default="", help="empty: the folder the app plays from")
p.add_argument("--part", default="0/1")
p.add_argument("--ids", default="", help="a file with clip ids (empty = all)")
args = p.parse_args()
args.out = args.out or os.path.join(HERE, "..", "frontend", "public", args.what + "_audio")

SR = 44100
VOICES = {"man": "zonos_man.npy", "woman": "zonos_woman.npy", "woman2": "zonos_woman2.npy"}    # tools/voices: fumifumi (ACML 1.0), ZONOS3's own Sakura and Ginevra
CREDIT = {"man": "ZONOS3-Mini: fumifumi", "woman": "ZONOS3-Mini: Sakura", "woman2": "ZONOS3-Mini: Ginevra"}
VOICE = {r: base64.b64encode(open(os.path.join(HERE, "voices", f), "rb").read()).decode() for r, f in VOICES.items()}
AGAIN = 100 * int(os.getenv("GITHUB_RUN_NUMBER", 1)) if args.ids else 0  # a clip asked for by name gets other takes than the last time
hira = lambda s: "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in s)


# ---- speaking ----
def speak(text: str, role: str, seed: int) -> np.ndarray:
    """One take. """
    body = {"text": text, "language": "ja", "text_normalization": False, "stream": False, "format": "wav", "seed": seed + AGAIN,
            "speaker_embedding_base64": VOICE[role], "speaker_embedding_name": VOICES[role], "speaker_mode": "embedding", "decoder": "full_mr"}
    q = urllib.request.Request(args.server + "/v2/generate", json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        wav = urllib.request.urlopen(q, timeout=300).read()
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{e.code} {e.read()[:500]} for {text}")
    x = np.frombuffer(wav[wav.index(b"data") + 8:], np.int16).astype(np.float32) / 32768
    loud = np.flatnonzero(np.abs(x) > 0.01)                             # the silence around the sentence goes
    return x[max(0, loud[0] - SR // 12):loud[-1] + SR // 5] if len(loud) else x


# ---- a sentence, as often as it takes ----
def written(segs: list, kana=(), how=hira) -> str:
    """The text for the voice. Numbers and the words in doubt are written as they are read."""
    return "".join(how(kata(r)) if r and (n in kana or re.search("[0-9０-９]", t)) else t for n, (t, r, *_) in enumerate(segs))


def cut(x: np.ndarray, end: float) -> np.ndarray:
    """Without what the voice made up after the sentence: up to the first pause after its last sound"""
    step = SR // 100
    loud = np.array([np.sqrt(np.mean(x[i:i + step] ** 2)) for i in range(0, len(x) - step, step)])
    quiet = loud < max(0.004, 0.04 * loud.max())
    for i in range(int(end * 100) + 3, len(quiet) - 6):
        if quiet[i:i + 6].all():
            return x[:(i + 6) * step]
    return x


def halves(segs: list) -> list:
    """Two sentences as two, a long one too: at the end of a sentence, or else the comma, nearest to the middle"""
    size = len(grammar.text_of(segs))
    ends = [i for i, s in enumerate(segs[:-1], 1) if s[0][-1:] in "。！？"]
    commas = [i for i, s in enumerate(segs[:-1], 1) if s[0].endswith("、")]
    if not ends and (size < 35 or not commas):
        return [segs]
    i = min(ends or commas, key=lambda i: abs(len(grammar.text_of(segs[:i])) - size / 2))
    return [segs[:i], segs[i:]]


def sentence(segs: list, role: str, other: str = "", tries: int = 24):
    """The best take. other: the voice that takes over when this one can't say it"""
    takes, kana = [], set()
    for n in range(1, tries + 1):
        if n == 13 and other:
            role, kana = other, set()
        text = written(segs, kana, kata if n % 3 == 0 else hira)
        if n % 12 in (0, 7, 8, 9, 10, 11) and len(halves(segs)) > 1:                             # still not right: in two breaths
            first, second = halves(segs)
            texts = written(first, kana), written(second, {i - len(first) for i in kana})
            x = np.concatenate([speak(texts[0], role, n), np.zeros(SR // 10, np.float32), speak(texts[1], role, n)])
        else:
            x = speak(text, role, n)
        j = judge(segs, x, SR)
        if j["extra"]:
            shorter = cut(x, j["end"])
            if len(shorter) < len(x):
                x, j = shorter, {**judge(segs, shorter, SR), "cut": True}
        doubt = j.pop("doubt")
        takes.append((sum(min(20, d[3]) for d in doubt.values()) + 5 * j["extra"] + 60 * max(0, j["off"] - 0.03), x,
                      {"text": text, **j, "doubt": list(doubt.values()), "role": role}))
        if not doubt and not j["extra"] and j["off"] <= 0.06:
            break
        kana |= set(doubt)
    best = min(range(len(takes)), key=lambda i: takes[i][0])
    return takes[best][1], {"kept": best, "score": round(takes[best][0], 1), "takes": [t[2] for t in takes]}


def save(pcm: np.ndarray, clip: str):
    pcm = (pcm.clip(-1, 1) * 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5", "-ar", "44100", "-c:a", "aac", "-b:a", "48k",
                    "-movflags", "+faststart", os.path.join(args.out, f"{clip}.m4a")], input=pcm.tobytes(), check=True)


def wanted() -> dict:
    """{clip: (voice, the voice that takes over when this one can't say it, its sentences)}"""
    turns = (("woman", "man"), ("man", "woman"))
    if args.what == "it":                                               # a word and its example in one voice; in a dialogue everyone keeps their own
        cast, n, out, lines = {"main": "woman", "man": "man", "woman2": "woman2"}, 0, {}, it_lines()
        for i, (who, segs) in lines.items():
            n += not who and not i.endswith("-x")
            alone = who == "main" and i.startswith("IT-E") and "woman2" not in {lines.get(f"{i[:9]}-{k}", ("",))[0] for k in range(4)}
            out[i] = (cast[who], "woman2" if alone else "", [segs]) if who else (*turns[n % 2], [segs])         # two lines that stand alone: either woman
        return out
    out = {i: (*turns[n % 2], [segs]) for n, (i, segs) in enumerate(grammar.spoken().items())}
    return out | {i: ("woman", "", part) for i, part in grammar.told().items()}         # letters and cases: one narrator


def main():
    want = wanted()
    if args.ids:                                                        # what didn't come out well in one go is said sentence by sentence
        want = {i: (*want[i][:2], [s for segs in want[i][2] for s in grammar._sentences(segs)]) for i in open(args.ids).read().split() if i in want}
    k, n = map(int, args.part.split("/"))
    todo = list(want.items())[k::n]
    os.makedirs(args.out, exist_ok=True)
    report, voices, start = {}, {}, time.time()
    for m, (clip, (role, other, part)) in enumerate(todo, 1):
        done = [sentence(segs, role, other) for segs in part]
        if len({r["takes"][r["kept"]]["role"] for _, r in done}) > 1:   # the other voice took over halfway: it says all of it
            done = [sentence(segs, other) for segs in part]
        gap = np.zeros(int(SR * 0.35), np.float32)
        save(np.concatenate([x for i, (sound_, _) in enumerate(done) for x in ((gap, sound_) if i else (sound_,))]), clip)
        report[clip], voices[clip] = [r for _, r in done], sorted({CREDIT[r["takes"][r["kept"]]["role"]] for _, r in done})
        if m % 20 == 0 or m == len(todo):
            print(m, "of", len(todo), f"{(time.time() - start) / m:.1f} s each", flush=True)
    for name, data in (("report", report), ("voices", voices)):
        json.dump(data, open(os.path.join(args.out, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    main()
