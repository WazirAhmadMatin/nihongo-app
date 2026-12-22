"""Find where the word ends and the example sentence starts in each word clip.

Each clip in backend/data/audio is: the word, a pause (about a second), the example sentence.
This finds that pause with ffmpeg's silencedetect and writes backend/data/audio/split.json:
{"N5-0001": 1.42, ...}, the middle of the pause in seconds. The app plays 0 → split for the
word alone and split → end for the sentence alone. Clips with no clear pause are left out
(the app then plays the whole clip for the word and shows no sentence button).

The phrase clips (backend/data/phrase_audio: the phrase, a pause, its dialogue) work the same way.

Run from the repo root after making or changing clips:  python3 tools/split_voices.py [--phrases] [ids...]
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHRASES = "--phrases" in sys.argv
AUDIO = os.path.join(ROOT, "backend", "data", "phrase_audio" if PHRASES else "audio")
CLIP = r"P-\d+\.ogg$" if PHRASES else r"N[1-5]-\d+\.ogg$"
OUT = os.path.join(AUDIO, "split.json")
LEAD = 0.15        # a silence that starts before this is the clip's lead-in, not the pause


def split_at(path):
    log = subprocess.run(["ffmpeg", "-v", "info", "-nostats", "-i", path, "-af", "silencedetect=noise=-40dB:d=0.4",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", log)]
    for s, e in zip(starts, ends):
        if s > LEAD:
            return round((s + e) / 2, 2)
    return None


def main():
    only = set(sys.argv[1:]) - {"--phrases"}
    split = {}
    if only and os.path.exists(OUT):
        split = json.load(open(OUT, encoding="utf-8"))
    ids = sorted(f[:-4] for f in os.listdir(AUDIO) if re.match(CLIP, f))
    if only:
        ids = [i for i in ids if i in only]
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
        for i, at in zip(ids, ex.map(lambda i: split_at(os.path.join(AUDIO, i + ".ogg")), ids)):
            if at:
                split[i] = at
            else:
                split.pop(i, None)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(dict(sorted(split.items())), f, separators=(",", ":"))
    print(len(split), "clips split")


if __name__ == "__main__":
    main()
