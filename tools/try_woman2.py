"""Trial, not kept: which second woman speaks Japanese most clearly? One voice per machine."""
import base64, glob, json, os, sys
sys.argv = [sys.argv[0], "--what", "it", "--out", "/tmp/clips", "--part", sys.argv[1]]
import numpy as np
import torch, torchaudio.functional as F
import build_voices_zonos as b
names = ["Sakura", "Savannah", "Imogen", "Meilin", "Seoyeon", "Leonor", "Ximena", "Liesel", "Ginevra"]
name = names[int(b.args.part.split("/")[0])]
e = np.load(glob.glob(f"z/assets/default_voices/*/{name}_*.embedding.npy")[0]).astype(np.float32).ravel()
b.VOICE["woman2"] = base64.b64encode(e.tobytes() if name != "Sakura" else base64.b64decode(b.VOICE["woman"])).decode()
b.VOICES["woman2"] = name + ".npy"
os.makedirs("/tmp/clips", exist_ok=True)
b.CREDIT["woman2"] = name
rep = {}
for clip, (who, segs) in b.it_lines().items():
    if who != "woman2":
        continue
    x, r = b.sentence(segs, "woman2", tries=6)
    f0 = F.detect_pitch_frequency(torch.from_numpy(x.copy()), b.SR, freq_low=80, freq_high=500)
    b.save(x, f"{name}-{clip}")
    rep[f"{name}/{clip}"] = {"first": r["takes"][0]["off"], "fit": r["takes"][0]["fit"], "takes": len(r["takes"]), "score": r["score"], "sec": round(len(x) / b.SR, 2),
                             "moras": sum(len(s[1] or s[0]) for s in segs), "f0": round(float(f0.median()), 0)}
print(name, "off", np.mean([v["first"] for v in rep.values()]).round(3), "fit", np.mean([v["fit"] for v in rep.values()]).round(3), "takes", np.mean([v["takes"] for v in rep.values()]).round(2),
      "score", np.mean([v["score"] for v in rep.values()]).round(2), "f0", np.median([v["f0"] for v in rep.values()]), "mora/s", round(sum(v["moras"] for v in rep.values()) / sum(v["sec"] for v in rep.values()), 2), flush=True)
json.dump(rep, open("/tmp/clips/report.json", "w"))
