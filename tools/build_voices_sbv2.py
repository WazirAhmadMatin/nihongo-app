"""The most natural spoken words: Style-Bert-VITS2 (JP-Extra), run by .github/workflows/voices-sbv2.yml.

Style-Bert-VITS2 reads the whole sentence with a Japanese BERT model, so stress and melody
follow the meaning of the sentence instead of a rule for each word; it sounds like a person
reading, not a machine. Each clip: the word, a short pause, the example sentence (with the
voice cast from voice_cast.py). Writes backend/data/audio/<word id>.ogg and voices.json.

Usage: python tools/build_voices_sbv2.py --main jvnv-F1-jp --man jvnv-M1-jp --woman2 jvnv-F2-jp
       [--levels N3,N2] [--ids N1-0001,...] [--limit N] [--out DIR]
"""
import argparse, base64, json, os, re, subprocess, sys, urllib.request
import numpy as np

HERE = os.path.dirname(__file__)
sys.path.insert(0, os.path.join(HERE, "..", "backend"))
sys.path.insert(0, HERE)
import channel_posts as cp
import voice_readings
from voice_cast import clean, parts

a = argparse.ArgumentParser()
a.add_argument("--main", default="jvnv-F1-jp")
a.add_argument("--man", default="jvnv-M1-jp")
a.add_argument("--woman2", default="jvnv-F2-jp")
a.add_argument("--levels", default="N5,N4,N3,N2,N1")
a.add_argument("--ids", default="")
a.add_argument("--part", default="0/1", help="k/n: only every n-th clip, starting at the k-th, so n machines share the work")
a.add_argument("--limit", type=int, default=0)
a.add_argument("--out", default=os.path.join(HERE, "..", "backend", "data", "audio"))
a.add_argument("--try-mains", default="", help="comma separated: record the words once per main voice, into out/<voice>")
a.add_argument("--style", default="Neutral", help="style of the main voice; 'all' records every style (to try)")
a.add_argument("--woman2-style", default="Neutral", help="style of the second woman's voice")
a.add_argument("--man-style", default="Neutral", help="style of the man's voice")
a.add_argument("--styles", default="", help="main,woman2,man styles in one argument (the workflow's form)")
a.add_argument("--tune", default="calm", help="delivery preset; comma separated to try several (into out/<voice>-<preset>)")
args = a.parse_args()
if args.styles:
    st = (args.styles.split(",") + ["", ""])[:3]
    args.style, args.woman2_style, args.man_style = (x or "Neutral" for x in st)

import time
from huggingface_hub import hf_hub_download
from style_bert_vits2.constants import Languages
from style_bert_vits2.nlp import bert_models
from style_bert_vits2.nlp.japanese import pyopenjtalk_worker
from style_bert_vits2.nlp.japanese.normalizer import normalize_text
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
# Voices of AivisHub (Aivis Common Model License 1.0): {name: id}. One file holds the weights, the settings and the styles.
AIVIS = {"fumifumi": "71e72188-2726-4739-9aa9-39567396fb2a", "aida": "47e53151-a378-46f3-abee-ce13aa07feb1",
         "nise": "6d11c6c2-f4a4-4435-887e-23dd60f8b8dd"}
CREDIT = {"jvnv-F1-jp": "Voice: JVNV F1", "jvnv-F2-jp": "Voice: JVNV F2", "jvnv-M1-jp": "Voice: JVNV M1",
          "jvnv-M2-jp": "Voice: JVNV M2", "koharune-ami": "Voice: 小春音アミ (あみたろの声素材工房)",
          "amitaro": "Voice: あみたろ (あみたろの声素材工房)", "fumifumi": "Voice: fumifumi (サガワフミヤ)",
          "aida": "Voice: 阿井田 茂 (古山キリヲ)", "nise": "Voice: にせ (魔法プログラム)"}
ASSETS = os.path.join(HERE, "..", ".sbv2_models")


def aivis(name) -> tuple:
    """A voice of AivisHub: its file, with the settings and styles taken out of the file's header"""
    os.makedirs(ASSETS, exist_ok=True)
    w = os.path.join(ASSETS, name + ".safetensors")
    retry(urllib.request.urlretrieve, f"https://api.aivis-project.com/v1/aivm-models/{AIVIS[name]}/download?model_type=AIVM", w)
    with open(w, "rb") as f:
        about = json.loads(f.read(int.from_bytes(f.read(8), "little")))["__metadata__"]
    paths = {"config.json": about["aivm_hyper_parameters"].encode(), "style_vectors.npy": base64.b64decode(about["aivm_style_vectors"])}
    for k, data in paths.items():
        paths[k] = os.path.join(ASSETS, f"{name}-{k}")
        with open(paths[k], "wb") as f:
            f.write(data)
    return w, paths


def load(name):
    if name in AIVIS:
        w, paths = aivis(name)
    else:
        repo, weights = VOICES[name]
        folder = os.path.dirname(weights)
        paths = {k: retry(hf_hub_download, repo, f"{folder}/{k}", local_dir=ASSETS) for k in ("config.json", "style_vectors.npy")}
        w = retry(hf_hub_download, repo, weights, local_dir=ASSETS)
    print("voice", name, "->", w, flush=True)
    m = TTSModel(model_path=w, config_path=paths["config.json"], style_vec_path=paths["style_vectors.npy"], device="cpu")
    m.load()
    m._TTSModel__net_g = m._TTSModel__net_g.float()     # the library keeps the network private
    return m


MAINS = [m for m in args.try_mains.split(",") if m] or [args.main]
ROLES = {"main": MAINS[0], "man": args.man, "woman2": args.woman2}
MODELS = {v: load(v) for v in set(MAINS) | {args.man, args.woman2}}
SR = 44100


# How the voices deliver the lines. "calm" and "calmer" take the tension out of the JVNV voices:
# less of the recorded emotion, steadier rhythm, a little slower, a softer melody, and a hint
# sentence that asks the language model for a relaxed, gentle reading.
CALM_HINT = "落ち着いた、やさしい声で、ゆっくり丁寧に話します。"
TUNES = {
    "plain":  dict(style_weight=1.0, sdp_ratio=0.25, noise=0.6, noise_w=0.8, length=1.0, intonation_scale=1.0, hint=0),
    # no change to the melody: intonation_scale other than 1 sends the voice through a vocoder, which makes it sound robotic
    "clear":  dict(style_weight=0.5, sdp_ratio=0.2, noise=0.5, noise_w=0.7, length=1.05, intonation_scale=1.0, hint=0.5),
    "lively": dict(style_weight=1.0, sdp_ratio=0.4, noise=0.6, noise_w=0.8, length=0.97, intonation_scale=1.0, hint=0),
    "calm":   dict(style_weight=0.5, sdp_ratio=0.2, noise=0.5, noise_w=0.7, length=1.05, intonation_scale=0.9, hint=0.5),
    "calmer": dict(style_weight=0.3, sdp_ratio=0.1, noise=0.4, noise_w=0.6, length=1.08, intonation_scale=0.85, hint=0.7),
}
TUNE = TUNES["calm"]


READ = {}                                          # {the sentence as Open JTalk gets it: its segments with furigana}
_frontend = pyopenjtalk_worker.run_frontend


def _read_as_shown(text):
    """Open JTalk's words, with our furigana where it reads a kanji differently"""
    nodes = _frontend(text)
    return voice_readings.corrected(nodes, READ[text], _frontend) if text in READ else nodes


pyopenjtalk_worker.run_frontend = _read_as_shown


def say(text, role, speed=1.0, segs=None):
    text = text.replace("Wi-Fi", "ワイファイ")      # the voices spell Latin letters out
    if segs:
        READ[normalize_text(text)] = segs
    m, t = MODELS[ROLES[role]], TUNE
    want = STYLE if role == "main" else args.woman2_style if role == "woman2" else args.man_style
    style = want if want in m.style2id else ("Neutral" if "Neutral" in m.style2id else next(iter(m.style2id)))
    sr, audio = m.infer(text=text, language=Languages.JP, length=t["length"] / speed, sdp_ratio=t["sdp_ratio"],
                        noise=t["noise"], noise_w=t["noise_w"], style=style, style_weight=t["style_weight"],
                        intonation_scale=t["intonation_scale"], line_split=False,
                        use_assist_text=t["hint"] > 0, assist_text=CALM_HINT if t["hint"] > 0 else None,
                        assist_text_weight=t["hint"] or 0.5)
    audio = audio.astype(np.float32)
    if sr != SR:
        audio = np.interp(np.linspace(0, len(audio), int(len(audio) * SR / sr), endpoint=False),
                          np.arange(len(audio)), audio)
    return audio / max(1.0, np.abs(audio).max() / 30000)


def silence(sec):
    return np.zeros(int(SR * sec), np.float32)


def build_phrase(p):
    """A phrase clip: the phrase, slowly, then its dialogue, each line in its speaker's voice."""
    x = [say(p["phrase"].strip("〜") + "。", "main", 0.9), silence(0.6)]
    for i, ln in enumerate(p["dialogue"]):
        if i:
            x.append(silence(0.35))
        x.append(say(ln["jp"], ln["who"]))
    pcm = np.concatenate(x).clip(-32767, 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k",
                    os.path.join(OUT, f"{p['id']}.ogg")], input=pcm.tobytes(), check=True)
    return sorted({CREDIT[ROLES[ln["who"]]] for ln in p["dialogue"]} | {CREDIT[ROLES["main"]]})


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


def it_clips():
    """--levels it: one short clip per line of the IT course, for the app (AAC .m4a plays everywhere)."""
    d = json.load(open(os.path.join(HERE, "..", "backend", "data", "it_japanese.json"), encoding="utf-8"))
    out = []
    speak = lambda t: re.sub(r"[〇○]+", "なになに", t)
    for v in d["vocab"]:
        out.append((v["id"], [(clean(v["reading"]) + "。", "main", 0.92)]))
        out.append((v["id"] + "-x", [(v["example"], "main", 1.0)]))
    for e in d["expressions"]:
        if "〜" not in e["phrase"].strip("〜"):
            out.append((e["id"], [(e["phrase"].strip("〜") + "。", "main", 0.9)]))
        for i, ln in enumerate(e["dialogue"]):
            out.append((f"{e['id']}-{i}", [(speak(ln["jp"]), ln["who"], 1.0)]))
    for m in d["missions"]:
        for i, ln in enumerate(m["dialogue"]):
            out.append((f"{m['id']}-{i}", [(speak(ln["jp"]), ln["who"], 1.0)]))
    return out


def kana_clips():
    """--levels kana: the kana course (data/kana.json): each sound once, and each example word."""
    d = json.load(open(os.path.join(HERE, "..", "backend", "data", "kana.json"), encoding="utf-8"))
    out, seen = [], set()
    for L in d["lessons"]:
        for it in L["items"]:
            if it.get("snd") and it["snd"] not in seen:
                seen.add(it["snd"])
                out.append((it["snd"], [(it["k"] + "。", "main", 0.85)]))
            if it.get("wsnd"):
                out.append((it["wsnd"], [(it["word"]["w"] + "。", "main", 0.9)]))
    return out


def grammar_clips():
    """--levels grammar: the sentences of the grammar lessons, two voices in turn; the letters and cases by the narrator.
    Only the ones without a clip yet, or the ones asked for by --ids; clips of sentences that are gone are deleted."""
    import grammar
    want = {i: [(grammar.text_of(segs), "man" if n % 2 else "main", 0.92, segs)] for n, (i, segs) in enumerate(grammar.spoken().items())}
    want.update({i: [(grammar.text_of(segs), "main", 0.92, segs) for segs in part] for i, part in grammar.told().items()})
    folder = os.path.join(HERE, "..", "frontend", "public", "grammar_audio")
    os.makedirs(folder, exist_ok=True)
    have = {f[:-4] for f in os.listdir(folder) if f.endswith(".m4a")}
    for gone in have - set(want):
        os.remove(os.path.join(folder, gone + ".m4a"))
    return [(i, lines) for i, lines in want.items() if i not in have or args.ids]


def build_it(clip_id, lines):
    x = []
    for i, (text, role, *how) in enumerate(lines):          # how: speed, and for a grammar sentence its segments
        if i:
            x.append(silence(0.35))
        x.append(say(text, role, *how))
    pcm = np.concatenate(x).clip(-32767, 32767).astype(np.int16)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", "afade=t=in:d=0.02,loudnorm=I=-18:TP=-1.5", "-ar", "44100", "-c:a", "aac", "-b:a", "40k",
                    "-movflags", "+faststart", os.path.join(OUT, f"{clip_id}.m4a")], input=pcm.tobytes(), check=True)
    return sorted({CREDIT[ROLES[r]] for _, r, *_ in lines})


KANA = args.levels == "kana"                        # --levels kana: the kana course clips (data/kana.json)
GRAMMAR = args.levels == "grammar"                  # --levels grammar: sentences of the grammar lessons (data/grammar_examples.json)
IT = args.levels == "it" or KANA or GRAMMAR         # --levels it: the IT course clips (data/it_japanese.json)
PHRASES = args.levels == "phrases"                  # --levels phrases: the phrase clips (data/phrases.json)
if IT:
    words = [{"id": cid, "lines": lines} for cid, lines in (kana_clips() if KANA else grammar_clips() if GRAMMAR else it_clips())]
    if args.out.endswith(os.path.join("data", "audio")):
        args.out = os.path.join(HERE, "..", "frontend", "public", "kana_audio" if KANA else "grammar_audio" if GRAMMAR else "it_audio")
elif PHRASES:
    words = [p for p in json.load(open(os.path.join(HERE, "..", "backend", "data", "phrases.json"), encoding="utf-8"))
             if p.get("status") == "ok"]
    if args.out.endswith(os.path.join("data", "audio")):
        args.out = args.out[: -len("audio")] + "phrase_audio"
else:
    words = [w for lv in args.levels.split(",") if lv for w in cp._pool(lv.strip())]
if args.ids:
    keep = args.ids.split(",")
    words = sorted((w for w in words if w["id"] in keep), key=lambda w: keep.index(w["id"]))
k, n = map(int, args.part.split("/"))
words = words[k::n]
if args.limit:
    words = words[:args.limit]
TUNE_NAMES = [x for x in args.tune.split(",") if x]
STYLE = args.style
runs = []
for m in MAINS:
    styles = list(MODELS[m].style2id) if args.style == "all" else [args.style]
    print("styles of", m, ":", ", ".join(MODELS[m].style2id), flush=True)
    runs += [(m, t, st) for t in TUNE_NAMES for st in styles]
for main, tune, STYLE in runs:
    ROLES["main"], TUNE = main, TUNES[tune]
    trying = args.try_mains or len(TUNE_NAMES) > 1 or args.style == "all"
    name = "-".join([main] + ([tune] if len(TUNE_NAMES) > 1 else []) + ([STYLE] if args.style == "all" else []))
    OUT = os.path.join(args.out, name) if trying else args.out
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "voices.json")
    used = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    for n, w in enumerate(words, 1):
        used[w["id"]] = build_it(w["id"], w["lines"]) if IT else build_phrase(w) if PHRASES else build(w)
        if n % 100 == 0:
            print(main, n, "of", len(words), flush=True)
            json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    json.dump(used, open(path, "w", encoding="utf-8"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    if IT:                                          # the app reads this list to know which lines can play
        if GRAMMAR:
            used = [f[:-4] for f in os.listdir(OUT) if f.endswith(".m4a")]
        json.dump(sorted(used), open(os.path.join(OUT, "clips.json"), "w", encoding="utf-8"), separators=(",", ":"))
    print("done", main, len(words), "clips", flush=True)
