"""Natural spoken words for the channel, from a VOICEVOX engine (run by .github/workflows/voices.yml).

Each clip: the word (a little slower), a short pause, then its example sentence.
Writes backend/data/audio/<word id>.ogg (Opus, for Telegram voice messages).
Usage: python tools/build_voices.py --engine http://localhost:50021 --speaker 冥鳴ひまり [--style ノーマル] [--limit N]
Credit the voice wherever it's heard: "VOICEVOX:<speaker>".
"""
import argparse, io, json, os, re, subprocess, sys, urllib.parse, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import channel_posts as cp

OUT = os.path.join(os.path.dirname(__file__), "..", "backend", "data", "audio")
SR = 48000
a = argparse.ArgumentParser()
a.add_argument("--engine", default="http://localhost:50021")
a.add_argument("--speaker", default="冥鳴ひまり")
a.add_argument("--style", default="ノーマル")
a.add_argument("--limit", type=int, default=0)
args = a.parse_args()


def call(path, body=None, post=False, **q):
    url = f"{args.engine}{path}?{urllib.parse.urlencode(q)}"
    if body is None and not post:
        req = urllib.request.Request(url)
    else:
        req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else b"", method="POST",
                                     headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


speakers = json.loads(call("/speakers"))
print("voices:", ", ".join(f"{sp['name']}/{s['name']}" for sp in speakers for s in sp["styles"]), flush=True)
sid = next(s["id"] for sp in speakers if sp["name"] == args.speaker for s in sp["styles"] if s["name"] == args.style)


def say(text, speed):
    q = json.loads(call("/audio_query", post=True, text=text, speaker=sid))
    q.update(speedScale=speed, outputSamplingRate=SR, outputStereo=False, prePhonemeLength=0.1, postPhonemeLength=0.15)
    with wave.open(io.BytesIO(call("/synthesis", body=q, speaker=sid))) as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16)


def clean(s):
    return re.sub(r"[()（）〜~…]", "", (s or "").split("／")[0]).strip()


def build(w):
    path = os.path.join(OUT, f"{w['id']}.ogg")
    word = clean(w.get("reading")) or clean(w["kanji"])
    x = np.concatenate([say(word, 0.85), np.zeros(int(SR * .55), np.int16), say(w["example_jp"], 0.95)])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "loudnorm=I=-18:TP=-1.5", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", path],
                   input=x.tobytes(), check=True)
    return w["id"]


words = cp._pool("N5") + cp._pool("N4")
if args.limit:
    words = words[:args.limit]
os.makedirs(OUT, exist_ok=True)
done = 0
with ThreadPoolExecutor(3) as ex:
    for _ in ex.map(build, words):
        done += 1
        if done % 100 == 0:
            print(done, "of", len(words), flush=True)
with open(os.path.join(OUT, "README.txt"), "w", encoding="utf-8") as f:
    f.write(f"Spoken clips: VOICEVOX:{args.speaker} ({args.style}), made by tools/build_voices.py.\n"
            "Each clip: the word, then its example sentence.\n")
print("done", done, "clips")
