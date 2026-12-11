"""The most natural spoken words: Style-Bert-VITS2 (JP-Extra), run by .github/workflows/voices-sbv2.yml.

Style-Bert-VITS2 reads the whole sentence with a Japanese BERT model, so stress and melody
follow the meaning of the sentence instead of a rule for each word; it sounds like a person
reading, not a machine. Each clip: the word, a short pause, the example sentence (with the
voice cast from voice_cast.py). Writes backend/data/audio/<word id>.ogg and voices.json.

Usage: python tools/build_voices_sbv2.py --main jvnv-F1-jp --man jvnv-M1-jp --woman2 jvnv-F2-jp
       [--levels N3,N2] [--ids N1-0001,...] [--limit N] [--out DIR]
"""
import argparse, json, os, re, subprocess, sys
import numpy as np

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "backend"))
sys.path.insert(0, HERE)
import channel_posts as cp
from voice_cast import clean, parts

a = argparse.ArgumentParser()
a.add_argument("--main", default="jvnv-F1-jp")
a.add_argument("--man", default="jvnv-M1-jp")
a.add_argument("--woman2", default="jvnv-F2-jp")
a.add_argument("--levels", default="N5,N4,N3,N2,N1")
a.add_argument("--ids", default="")
a.add_argument("--limit", type=int, default=0)
a.add_argument("--out", default=os.path.join(HERE, "..", "backend", "data", "audio"))
a.add_argument("--try-mains", default="", help="comma separated: record the words once per main voice, into out/<voice>")
args = a.parse_args()

import time
from huggingface_hub import hf_hub_download
from style_bert_vits2.constants import Languages
from style_bert_vits2.nlp import bert_models
from style_bert_vits2.tts_model import TTSModel

def retry(fn, *a, **k):
    """Hugging Face sometimes answers 429 to shared runners: wait and try again."""
    for i in range(8):
        try:
            return fn(*a, **k)
        except Exception as e:
            if i == 7:
                raise
            print("retry after", e.__class__.__name__, flush=True)
            time.sleep(20 * (i + 1))


import torch
# newer transformers keep the BERT weights in half precision; on a CPU everything must be float32
retry(bert_models.load_model, Languages.JP, "ku-nlp/deberta-v2-large-japanese-char-wwm").float()
retry(bert_models.load_tokenizer, Languages.JP, "ku-nlp/deberta-v2-large-japanese-char-wwm")

# Voices: the JVNV voices (CC BY-SA 4.0) and others published for Style-Bert-VITS2
JVNV = "litagin/style_bert_vits2_jvnv"
VOICES = {                                  # name: (repo, weights file) as published for Style-Bert-VITS2
    "jvnv-F1-jp": (JVNV, "jvnv-F1-jp/jvnv-F1-jp_e160_s14000.safetensors"),
    "jvnv-F2-jp": (JVNV, "jvnv-F2-jp/jvnv-F2_e166_s20000.safetensors"),
    "jvnv-M1-jp": (JVNV, "jvnv-M1-jp/jvnv-M1-jp_e158_s14000.safetensors"),
    "jvnv-M2-jp": (JVNV, "jvnv-M2-jp/jvnv-M2-jp_e159_s17000.safetensors"),
    "koharune-ami": ("litagin/sbv2_koharune_ami", "koharune-ami/koharune-ami.safetensors"),
    "amitaro": ("litagin/sbv2_amitaro", "amitaro/amitaro.safetensors"),
}
CREDIT = {"jvnv-F1-jp": "JVNV F1", "jvnv-F2-jp": "JVNV F2", "jvnv-M1-jp": "JVNV M1", "jvnv-M2-jp": "JVNV M2",
          "koharune-ami": "小春音アミ", "amitaro": "あみたろ"}
ASSETS = os.path.join(HERE, "..", ".sbv2_models")


def load(name):
    repo, weights = VOICES[name]
    folder = os.path.dirname(weights)
    paths = {k: retry(hf_hub_download, repo, f"{folder}/{k}", local_dir=ASSETS) for k in ("config.json", "style_vectors.npy")}
    w = retry(hf_hub_download, repo, weights, local_dir=ASSETS)
    print("voice", name, "->", repo, weights, flush=True)
    m = TTSModel(model_path=w, config_path=paths["config.json"], style_vec_path=paths["style_vectors.npy"], device="cpu")
    m.load()
    m._TTSModel__net_g = m._TTSModel__net_g.float()     # the library keeps the network private
    return m


MAINS = [m for m in args.try_mains.split(",") if m] or [args.main]
ROLES = {"main": MAINS[0], "man": args.man, "woman2": args.woman2}
MODELS = {v: load(v) for v in set(MAINS) | {args.man, args.woman2}}
SR = 44100


def say(text, role, speed=1.0):
    m = MODELS[ROLES[role]]
    sr, audio = m.infer(text=text, language=Languages.JP, length=1 / speed, sdp_ratio=0.25, noise=0.6, noise_w=0.8,
                        style="Neutral", style_weight=1.0, line_split=False)
    audio = audio.astype(np.float32)
    if sr != SR:
        audio = np.interp(np.linspace(0, len(audio), int(len(audio) * SR / sr), endpoint=False),
                          np.arange(len(audio)), audio)
    return audio / max(1.0, np.abs(audio).max() / 30000)


def silence(sec):
    return np.zeros(int(SR * sec), np.float32)


def build(w):
    word = clean(w.get("reading")) or clean(w["kanji"])
    pieces, gap = parts(w["example_jp"])
    x = [say(word + "。", "main", 0.92), silence(0.6)]
    for i, (text, role) in enumerate(pieces):
        if i:
            x.append(silence(gap))
        x.append(say(text, role))
    pcm = np.concatenate(x).clip(-32767, 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k",
                    os.path.join(OUT, f"{w['id']}.ogg")], input=pcm.tobytes(), check=True)
    return sorted({CREDIT[ROLES[r]] for _, r in pieces} | {CREDIT[ROLES["main"]]})


words = [w for lv in args.levels.split(",") if lv for w in cp._pool(lv.strip())]
if args.ids:
    keep = args.ids.split(",")
    words = sorted((w for w in words if w["id"] in keep), key=lambda w: keep.index(w["id"]))
if args.limit:
    words = words[:args.limit]
for main in MAINS:
    ROLES["main"] = main
    OUT = os.path.join(args.out, main) if args.try_mains else args.out
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "voices.json")
    used = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    for n, w in enumerate(words, 1):
        used[w["id"]] = build(w)
        if n % 100 == 0:
            print(main, n, "of", len(words), flush=True)
            json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    print("done", main, len(words), "clips", flush=True)
