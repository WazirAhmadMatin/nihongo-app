"""The clips of the grammar lessons, the IT course, the words and the channel's phrases in ZONOS3-Mini (owner's choice, Dec 23 2026), run by the "Voices (ZONOS3)" workflow.

ZONOS3 has no switch for the reading of a kanji (金 as かね or きん). So every take is listened to (voice_ear.py) and compared with
our furigana. A word that sounds different is written in kana for the next take, a sentence with words of its own is said again; the best
take is kept.
  python tools/build_voices_zonos.py --server http://127.0.0.1:1919 --part 0/18 [--what it|words|phrases]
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
from voice_ear import judge, phones                                             # noqa: E402
from voice_readings import kata                                         # noqa: E402
if "words" in sys.argv or "phrases" in sys.argv:                        # needs fugashi, unidic-lite
    import torch
    import torchaudio.functional as F
    from voice_tune import accents, cuts
    from word_lines import phrase_lines, word_lines

p = argparse.ArgumentParser()
p.add_argument("--server", default="http://127.0.0.1:1919")
p.add_argument("--what", default="grammar", choices=("grammar", "it", "words", "phrases"))
p.add_argument("--out", default="", help="empty: the folder the app plays from")
p.add_argument("--part", default="0/1")
p.add_argument("--ids", default="", help="a file with clip ids (empty = all)")
args = p.parse_args()
TOLD = args.what in ("words", "phrases")                                # Ogg Opus, which Telegram takes as a voice message; the others are for the app alone
args.out = args.out or os.path.join(HERE, "..", *(("backend", "data", {"words": "audio", "phrases": "phrase_audio"}[args.what]) if TOLD else ("frontend", "public", args.what + "_audio")))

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
    if TOLD:                                                            # it can go on talking for half a minute: 15 frames a second, twice what the text needs
        body["max_tokens"] = int(15 * (3 + sum(0.5 if c in "。、！？" else 0.5 if "一" <= c <= "鿿" else 0.25 for c in text)))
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


def clean_(j: dict) -> bool:
    return j["off"] <= 0.06 or j["wrong"] == 1 and j["off"] <= 0.08     # one sound in a short sentence is the ear's own mistake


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
        doubt, _ = j.pop("doubt"), j.pop("at")
        takes.append((sum(min(20, d[3]) for d in doubt.values()) + 5 * j["extra"] + 60 * max(0, j["off"] - 0.03), x,
                      {"text": text, **j, "doubt": list(doubt.values()), "role": role}))
        if not doubt and not j["extra"] and clean_(j):
            break
        kana |= set(doubt)
    best = min(range(len(takes)), key=lambda i: takes[i][0])
    return takes[best][1], {"kept": best, "score": round(takes[best][0], 1), "takes": [t[2] for t in takes]}


def alone(segs: list, role: str, example: list = (), tries: int = 14):
    """A word or phrase on its own, and the sentence that follows it. ZONOS3 goes on talking after one word, so it is said before the sentence, or
    three times in a row, and cut out at the pause. (the word's take, the sentence's take or None): (sound, report) each"""
    kana = "".join(r or t for t, r, *_ in segs)
    kana = re.sub("は([。、！？]*)$", r"わ\1", kana.replace("いう", "ゆう").replace("へも", "えも")) if re.search("いう|言う|へも|.は[。、！？]?$", "".join(t for t, *_ in segs)) else kana     # as it sounds
    tries = 40 if args.ids else tries                                   # these were hard the last time
    may = accents("".join(t for t, *_ in segs).strip("。、！？"), kana)
    words, after, spelled = [], None, set()
    for n in range(1, tries + 1):
        line = [*segs, *example] if example and (after is None and n <= 3 or n > 6 and n % 2) else segs * 3
        text = written(line, spelled if line[len(segs):] == list(example) else {i for i in range(len(line)) if spelled or n % 4 == 0}, kata if n % 3 == 0 else hira)
        x = speak(text, role, n)
        j = judge(line, x, SR)
        y = F.resample(torch.from_numpy(np.array(x, np.float32)), SR, 16000).numpy()
        found = cuts(y, kana, may, j["heard"].split(), j["at"])
        if not found:                                                   # read differently, perhaps: in kana the next time
            spelled = set() if spelled else {i for i, s in enumerate(segs) if s[1]}
        for tune, a, b, nxt in found:
            z = x[max(0, int((a - 0.05) * SR)):int(min(b + 0.12, (b + nxt) / 2 + 0.02) * SR)].copy()
            fade = min(len(z), SR // 50)
            z[-fade:] *= np.linspace(1, 0, fade)
            z = np.concatenate([z, np.zeros(max(0, int(SR * (0.2 - min(0.12, (nxt - b) / 2)))), np.float32)])
            words.append((tune, z, {"text": text, "heard": " ".join(phones(kana)), "tune": round(tune, 2), "off": 0, "extra": 0, "doubt": [], "role": role}))
        if after is None and line[len(segs):] == list(example) and found:
            rest = x[int((found[0][2] + found[0][3]) / 2 * SR):]
            k = judge(example, rest, SR)
            doubt, _ = k.pop("doubt"), k.pop("at")
            if not doubt and not k["extra"] and clean_(k):
                after = rest, {"kept": 0, "score": 0, "takes": [{"text": text, **k, "doubt": [], "role": role}]}
        if words and min(w[0] for w in words) < 0.4 and (after or not example or n >= 3):
            break
    if not words:
        return None, after
    best = min(range(len(words)), key=lambda i: words[i][0])
    return (words[best][1], {"kept": best, "score": 0, "tune": round(words[best][0], 2), "tries": n, "takes": [w[2] for w in words]}), after


def said_before(part: list, role: str, other: str) -> list:
    """The takes of a word or phrase clip"""
    first, second = part[0][1], part[1] if len(part) > 1 and not part[1][0] else None
    if len(grammar.text_of(first)) > 12:                                # a whole sentence stands on its own
        return [sentence(segs, who or role, "" if who else other) for who, segs, _ in part]
    word, after = alone(first, role, second[1] if second else ())
    out = [word or sentence(first, role)]
    for i, (who, segs, _) in enumerate(part[1:]):
        out.append(after if i == 0 and after else sentence(segs, who or role, "" if who else other))
    return out


def save(pcm: np.ndarray, clip: str):
    pcm = (pcm.clip(-1, 1) * 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5",
                    *(("-ar", "48000", "-c:a", "libopus", "-b:a", "32k") if TOLD else ("-ar", "44100", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart")),
                    os.path.join(args.out, clip + (".ogg" if TOLD else ".m4a"))], input=pcm.tobytes(), check=True)


def level(x: np.ndarray) -> np.ndarray:
    """A word alone comes out louder or softer than a sentence: both as loud"""
    step = SR // 50
    loud = np.array([np.sqrt(np.mean(x[i:i + step] ** 2)) for i in range(0, len(x) - step, step)])
    loud = loud[loud > 0.1 * loud.max()]
    gain = 0.1 / max(0.01, np.sqrt(np.mean(loud ** 2)))
    return x * min(gain, 0.95 / max(0.01, np.abs(x).max()))


def wanted() -> dict:
    """{clip: (voice, the voice that takes over when this one can't say it, its sentences: (another speaker or "", segments, the pause before it))}"""
    turns = (("woman", "man"), ("man", "woman"))
    if args.what == "words":                                            # the word, then its example; people quoted in it have their own voice
        out = {}
        for n, (i, (lines, gap)) in enumerate(word_lines().items()):
            others = {role for role, _ in lines if role}
            voice = ("man", "") if "woman2" in others or (others and not any(not role for role, _ in lines[1:])) else ("woman", "") if others else turns[n % 2]
            out[i] = *voice, [(role, segs, (0, 0.6)[k] if k < 2 else gap) for k, (role, segs) in enumerate(lines)]
        return out
    if args.what == "phrases":
        return {i: ("woman", "", [("" if role == "main" else role, segs, (0, 0.6)[k] if k < 2 else gap) for k, (role, segs) in enumerate(lines)])
                for i, (lines, gap) in phrase_lines().items()}
    lines_ = lambda part: [("", segs, 0.35 if k else 0) for k, segs in enumerate(part)]
    if args.what == "it":                                               # a word and its example in one voice; in a dialogue everyone keeps their own
        cast, n, out, lines = {"main": "woman", "man": "man", "woman2": "woman2"}, 0, {}, it_lines()
        for i, (who, segs) in lines.items():
            n += not who and not i.endswith("-x")
            either = who == "main" and i.startswith("IT-E") and "woman2" not in {lines.get(f"{i[:9]}-{k}", ("",))[0] for k in range(4)}
            out[i] = (cast[who], "woman2" if either else "", lines_([segs])) if who else (*turns[n % 2], lines_([segs]))         # two lines that stand alone: either woman
        return out
    out = {i: (*turns[n % 2], lines_([segs])) for n, (i, segs) in enumerate(grammar.spoken().items())}
    return out | {i: ("woman", "", lines_(part)) for i, part in grammar.told().items()}         # letters and cases: one narrator


def main():
    want = wanted()
    if args.ids:                                                        # what didn't come out well in one go is said sentence by sentence
        want = {i: want[i] if TOLD else (*want[i][:2], [(who, s, 0.35 if k else gap) for who, segs, gap in want[i][2] for k, s in enumerate(grammar._sentences(segs))]) for i in open(args.ids).read().split() if i in want}
    k, n = map(int, args.part.split("/"))
    todo = list(want.items())[k::n]
    os.makedirs(args.out, exist_ok=True)
    report, voices, split, start = {}, {}, {}, time.time()
    for m, (clip, (role, other, part)) in enumerate(todo, 1):
        done = said_before(part, role, other) if TOLD else [sentence(segs, who or role, "" if who else other) for who, segs, _ in part]
        said = lambda: {r["takes"][r["kept"]]["role"] for (who, *_), (_, r) in zip(part, done) if not who}
        if len(said()) > 1:                                             # the other voice took over halfway: it says all of it
            done = said_before(part, other, "") if TOLD else [sentence(segs, other) for _, segs, _ in part]
        sound = [x for (_, _, gap), (x, _) in zip(part, done) for x in (np.zeros(int(SR * gap), np.float32), level(x) if TOLD else x)]
        save(np.concatenate(sound), clip)
        report[clip], voices[clip] = [r for _, r in done], sorted({CREDIT[r["takes"][r["kept"]]["role"]] for _, r in done})
        if args.what == "words":                                        # the middle of the pause after the word: the app plays either side alone
            split[clip] = round((len(sound[1]) + len(sound[2]) / 2) / SR - 0.06, 2)
        if m % 20 == 0 or m == len(todo):
            print(m, "of", len(todo), f"{(time.time() - start) / m:.1f} s each", flush=True)
    for name, data in (("report", report), ("voices", voices), *([("split", split)] if split else ())):
        json.dump(data, open(os.path.join(args.out, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    main()
