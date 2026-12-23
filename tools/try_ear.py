import hashlib, json, os, subprocess, sys
sys.path[:0] = ["tools", "backend"]
import numpy as np, grammar, time
from voice_ear import judge
S = grammar.spoken(); bad = json.load(open("tools/try_bad.json")); out = {}
def load(f):
    return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32)
t = time.time()
for k in open("tools/try_ids.txt").read().split():
    if k not in S: continue
    old = "g" + hashlib.sha1(grammar.text_of(S[k]).encode()).hexdigest()[:10]
    r = {"text": grammar.text_of(S[k]), "bad": k in bad}
    for name, f in (("old", f"frontend/public/grammar_audio/{old}.m4a"), ("new", f"/tmp/new/frontend/public/grammar_audio/{k}.m4a"), ("zonos", f"/tmp/zz/frontend/public/grammar_audio/{k}.m4a")):
        if os.path.exists(f): r[name] = judge(S[k], load(f), 16000, 0.0)
        if os.path.exists(f) and name == 'new': r['p02'], r['p10'] = (judge(S[k], load(f), 16000, 0.0, p) for p in (0.2, 1.0))
    out[k] = r
print(time.time() - t, len(out))
json.dump(out, open("/tmp/ear.json", "w"), ensure_ascii=False)
# again
