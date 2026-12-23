"""Natural spoken words for the channel, from a VOICEVOX engine (run by .github/workflows/voices.yml).

Each clip: the word (a little slower), a short pause, then its example sentence.
Writes backend/data/audio/<word id>.ogg (Opus, for Telegram voice messages).
Usage: python tools/build_voices.py --engine http://localhost:50021 [--limit N] [--ids N5-0001,...]
Credit the voices wherever they're heard: "VOICEVOX:<speaker>" (voices.json says who speaks in each clip).
"""
import argparse, io, json, os, re, subprocess, sys, urllib.parse, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import channel_posts as cp
sys.path.insert(0, os.path.dirname(__file__))
import voice_cast

OUT = os.path.join(os.path.dirname(__file__), "..", "backend", "data", "audio")
SR = 48000
a = argparse.ArgumentParser()
a.add_argument("--engine", default="http://localhost:50021")
a.add_argument("--limit", type=int, default=0)
a.add_argument("--levels", default="N5,N4,N3,N2,N1")
a.add_argument("--ids", default="", help="only these word ids, comma separated (for a sample)")
args = a.parse_args()

# The cast: Himari reads everything; in a conversation the second speaker is Ryusei (a man) and a third
# is No.7; quoted words said by a man or a woman go to Ryusei or No.7.
CAST = {"himari": ("冥鳴ひまり", "ノーマル"), "ryusei": ("青山龍星", "ノーマル"), "no7": ("No.7", "ノーマル")}
# Natural delivery: a little more melody than the default, the word slightly slower than the sentence
STYLE = dict(intonationScale=1.15, pitchScale=0.0, volumeScale=1.0, prePhonemeLength=0.08, postPhonemeLength=0.12)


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
SID = {k: next(s["id"] for sp in speakers if sp["name"] == name for s in sp["styles"] if s["name"] == style)
       for k, (name, style) in CAST.items()}


def say(text, voice, speed):
    q = json.loads(call("/audio_query", post=True, text=text, speaker=SID[voice]))
    q.update(speedScale=speed, outputSamplingRate=SR, outputStereo=False, **STYLE)
    with wave.open(io.BytesIO(call("/synthesis", body=q, speaker=SID[voice]))) as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16)


ROLE_VOICE = {"main": "himari", "man": "ryusei", "woman2": "no7"}


def parts(sentence):
    pieces, gap = voice_cast.parts(sentence)
    return [(t, ROLE_VOICE[r]) for t, r in pieces], gap


clean = voice_cast.clean


USED = {}


def build(w):
    path = os.path.join(OUT, f"{w['id']}.ogg")
    word = clean(w.get("reading")) or clean(w["kanji"])
    pieces, gap = parts(w["example_jp"])
    x = [say(word, "himari", 0.9), np.zeros(int(SR * .6), np.int16)]
    for i, (text, voice) in enumerate(pieces):
        if i:
            x.append(np.zeros(int(SR * gap), np.int16))
        x.append(say(text, voice, 1.0))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "loudnorm=I=-18:TP=-1.5", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", path],
                   input=np.concatenate(x).tobytes(), check=True)
    USED[w["id"]] = sorted({CAST[v][0] for _, v in pieces} | {CAST["himari"][0]})
    return w["id"]


words = [w for lv in args.levels.split(",") if lv for w in cp._pool(lv.strip())]
if args.ids:
    keep = set(args.ids.split(","))
    words = [w for w in words if w["id"] in keep]
if args.limit:
    words = words[:args.limit]
os.makedirs(OUT, exist_ok=True)
done = 0
with ThreadPoolExecutor(3) as ex:
    for _ in ex.map(build, words):
        done += 1
        if done % 100 == 0:
            print(done, "of", len(words), flush=True)
path = os.path.join(OUT, "voices.json")              # who speaks in each clip, for the credit
old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
json.dump({**old, **USED}, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
with open(os.path.join(OUT, "README.txt"), "w", encoding="utf-8") as f:
    f.write("Spoken clips made with VOICEVOX (tools/build_voices.py): VOICEVOX:冥鳴ひまり, VOICEVOX:青山龍星, "
            "VOICEVOX:No.7.\nEach clip: the word, then its example sentence. voices.json lists who speaks in each.\n")
print("done", done, "clips")
