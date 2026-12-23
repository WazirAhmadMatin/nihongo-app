"""Spoken words for the channel: backend/data/audio/<word id>.ogg (Opus, for Telegram voice messages).
Each clip says the word, then its example sentence. Made offline with Open JTalk (pip install pyopenjtalk).
Usage: python tools/build_audio.py [--force]
"""
import os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pyopenjtalk

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
import channel_posts as cp

OUT = os.path.join(os.path.dirname(__file__), "..", "backend", "data", "audio")
SR = 48000


def say(text: str) -> np.ndarray:
    x, sr = pyopenjtalk.tts(text)
    assert sr == SR
    return x


def clean(s: str) -> str:
    s = s.split("／")[0]
    return re.sub(r"[()（）〜~…]", "", s).strip()


def build(w):
    path = os.path.join(OUT, f"{w['id']}.ogg")
    if os.path.exists(path) and "--force" not in sys.argv:
        return
    word = clean(w.get("reading") or w["kanji"]) or clean(w["kanji"])
    parts = [say(word + "。"), np.zeros(int(SR * .6)), say(w["example_jp"])]
    x = np.concatenate(parts)
    x = (x / max(1.0, np.abs(x).max()) * 30000).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-c:a", "libopus", "-b:a", "20k", "-application", "voip", path], input=x.tobytes(), check=True)


words = cp._pool("N5") + cp._pool("N4")
with ThreadPoolExecutor(2) as ex:
    list(ex.map(build, words))
print(len(os.listdir(OUT)), "clips", sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, "KB")
