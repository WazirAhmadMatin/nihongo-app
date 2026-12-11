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
args = a.parse_args()

from huggingface_hub import hf_hub_download, list_repo_files
from style_bert_vits2.constants import Languages
from style_bert_vits2.nlp import bert_models
from style_bert_vits2.tts_model import TTSModel

bert_models.load_model(Languages.JP, "ku-nlp/deberta-v2-large-japanese-char-wwm")
bert_models.load_tokenizer(Languages.JP, "ku-nlp/deberta-v2-large-japanese-char-wwm")

# Voices: the JVNV voices (CC BY-SA 4.0) and others published for Style-Bert-VITS2
REPOS = {"jvnv-F1-jp": "litagin/style_bert_vits2_jvnv", "jvnv-F2-jp": "litagin/style_bert_vits2_jvnv",
         "jvnv-M1-jp": "litagin/style_bert_vits2_jvnv", "jvnv-M2-jp": "litagin/style_bert_vits2_jvnv",
         "koharune-ami": "litagin/sbv2_koharune_ami", "amitaro": "litagin/sbv2_amitaro"}
CREDIT = {"jvnv-F1-jp": "JVNV F1", "jvnv-F2-jp": "JVNV F2", "jvnv-M1-jp": "JVNV M1", "jvnv-M2-jp": "JVNV M2",
          "koharune-ami": "小春音アミ", "amitaro": "あみたろ"}
ASSETS = os.path.join(HERE, "..", ".sbv2_models")


def load(name):
    repo = REPOS[name]
    files = [f for f in list_repo_files(repo) if f.startswith(name + "/") or (repo != REPOS["jvnv-F1-jp"])]
    weights = sorted(f for f in files if f.endswith(".safetensors"))[-1]
    folder = os.path.dirname(weights)
    paths = {k: hf_hub_download(repo, f"{folder}/{k}" if folder else k, local_dir=ASSETS)
             for k in ("config.json", "style_vectors.npy")}
    w = hf_hub_download(repo, weights, local_dir=ASSETS)
    print("voice", name, "->", repo, weights, flush=True)
    return TTSModel(model_path=w, config_path=paths["config.json"], style_vec_path=paths["style_vectors.npy"], device="cpu")


ROLES = {"main": args.main, "man": args.man, "woman2": args.woman2}
MODELS = {v: load(v) for v in set(ROLES.values())}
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
                    os.path.join(args.out, f"{w['id']}.ogg")], input=pcm.tobytes(), check=True)
    return sorted({CREDIT[ROLES[r]] for _, r in pieces} | {CREDIT[ROLES["main"]]})


words = [w for lv in args.levels.split(",") if lv for w in cp._pool(lv.strip())]
if args.ids:
    keep = args.ids.split(",")
    words = sorted((w for w in words if w["id"] in keep), key=lambda w: keep.index(w["id"]))
if args.limit:
    words = words[:args.limit]
os.makedirs(args.out, exist_ok=True)
path = os.path.join(args.out, "voices.json")
used = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
for n, w in enumerate(words, 1):
    used[w["id"]] = build(w)
    if n % 100 == 0:
        print(n, "of", len(words), flush=True)
        json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
print("done", len(words), "clips")
