import runpy, sys, json, os, subprocess
sys.argv = ["x", "--what", "words", *sys.argv[1:]]
G = runpy.run_path(os.path.join(os.path.dirname(__file__), "build_voices_zonos.py"), run_name="lib")
import numpy as np
a = G["args"]; k, n = map(int, a.part.split("/")); os.makedirs(a.out, exist_ok=True)
W = G["word_lines"](); ids = open(a.ids).read().split()[k::n]; rep = {}
old = os.path.join("backend", "data", "audio"); split = json.load(open(old + "/split.json"))
for i in ids:
    segs = W[i][0][0][1]
    if i in split:
        b = subprocess.run(["ffmpeg", "-v", "error", "-i", f"{old}/{i}.ogg", "-t", str(split[i]), "-f", "s16le", "-ar", "44100", "-ac", "1", "-"], capture_output=True).stdout
        x = np.frombuffer(b, np.int16).astype(np.float32) / 32768
        rep[i + "_old"] = G["judge"](segs, x, 44100); G["save"](x, i + "_old")
    said = segs[:-1]; example = [x for r, l in W[i][0][1:] for x in l]
    lines = {"example": said + [["。", ""]] + example, "three": (said + [["。", ""]]) * 3, "carrier": [["次", "つぎ"], ["の", ""], ["言葉", "ことば"], ["は、", ""]] + said + [["。", ""]]}
    for role in ("man", "woman"):
        for v, l in lines.items():
            for s in (1, 2):
                x = G["speak"](G["written"](l), role, s); name = f"{i}_{role}_{v}_{s}"
                rep[name] = G["judge"](l, x, 44100); G["save"](x, name)
    print(i, flush=True)
json.dump({"voices": 1}, open(a.out + "/voices.json", "w"))
json.dump(rep, open(a.out + "/report.json", "w"), ensure_ascii=False)
