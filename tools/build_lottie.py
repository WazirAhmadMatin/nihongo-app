"""Build the app's small Lottie animations (frontend/src/lottie/*.json).

They are drawn here from simple shapes, so they are our own work (no licence to track) and
use the app's colours. Change a colour or a timing below and run:

    python tools/build_lottie.py

burst    one-shot celebration: a ring and stars flying out (finished reviews, great quiz scores)
heart    one-shot: a heart pops in and small hearts float up (a heart earned back)
twinkle  looping: small stars twinkling (the quiet "nothing due" screen)
"""
import json
import math
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "frontend" / "src" / "lottie"
FPS = 30

# Tokyo Night colours (index.css): lantern yellow, coral, teal, sky, red. No purple.
SUN, SAKURA, MINT, SKY, RED = "#ffd23f", "#ff7a6b", "#2dd4bf", "#5aaaff", "#ff5a5f"


def rgb(hex_):
    h = hex_.lstrip("#")
    return [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)] + [1]


def still(v):
    return {"a": 0, "k": v}


EASE_OUT = ({"x": [0.16], "y": [1]}, {"x": [0.3], "y": [1]})
EASE_IN_OUT = ({"x": [0.45], "y": [0]}, {"x": [0.55], "y": [1]})
LINEAR = ({"x": [0], "y": [0]}, {"x": [1], "y": [1]})


def anim(keys, ease=EASE_OUT):
    """keys: [(frame, value), ...]; value a number or a list."""
    out = []
    for n, (t, v) in enumerate(keys):
        k = {"t": t, "s": v if isinstance(v, list) else [v]}
        if n < len(keys) - 1:
            k["o"], k["i"] = ease
        out.append(k)
    return {"a": 1, "k": out}


def group(*items):
    tr = {"ty": "tr", "p": still([0, 0]), "a": still([0, 0]), "s": still([100, 100]),
          "r": still(0), "o": still(100), "sk": still(0), "sa": still(0)}
    return {"ty": "gr", "nm": "g", "it": list(items) + [tr]}


def fill(color):
    return {"ty": "fl", "c": still(rgb(color)), "o": still(100), "r": 1}


def stroke(color, width):
    return {"ty": "st", "c": still(rgb(color)), "o": still(100), "w": width, "lc": 2, "lj": 2}


def ellipse(d):
    return {"ty": "el", "d": 1, "p": still([0, 0]), "s": still([d, d])}


def star(r, points=5, inner=0.45):
    return {"ty": "sr", "sy": 1, "d": 1, "pt": still(points), "p": still([0, 0]), "r": still(0),
            "ir": still(r * inner), "is": still(0), "or": still(r), "os": still(0)}


def heart(size):
    """A heart path about `size` wide, centred on 0,0."""
    s = size / 100
    # the classic heart (M50,88 C20,65 2,48 2,28 C2,14 13,4 27,4 C37,4 45,10 50,18 …) moved to 0,0
    v = [[0, 42], [-48, -18], [-23, -42], [0, -28], [23, -42], [48, -18]]
    i = [[30, -23], [0, 20], [-14, 0], [-5, -8], [-10, 0], [0, -14]]
    o = [[-30, -23], [0, -14], [10, 0], [5, -8], [14, 0], [0, 20]]
    sc = lambda pts: [[round(x * s, 2), round(y * s, 2)] for x, y in pts]
    return {"ty": "sh", "ks": still({"i": sc(i), "o": sc(o), "v": sc(v), "c": True})}


def layer(ind, name, shapes, *, op, p, s=None, r=None, o=None):
    return {"ddd": 0, "ind": ind, "ty": 4, "nm": name, "sr": 1, "ao": 0, "ip": 0, "op": op, "st": 0, "bm": 0,
            "ks": {"o": o or still(100), "r": r or still(0), "p": p if isinstance(p, dict) else still(p + [0]),
                   "a": still([0, 0, 0]), "s": s or still([100, 100, 100])},
            "shapes": shapes}


def comp(name, w, h, op, layers):
    # Lottie draws the first layer on top
    return {"v": "5.7.4", "fr": FPS, "ip": 0, "op": op, "w": w, "h": h, "nm": name, "ddd": 0,
            "assets": [], "layers": [dict(l, ind=n + 1) for n, l in enumerate(layers)]}


def burst():
    W = H = 300
    cx, cy = W / 2, H / 2
    op = 40
    layers = []
    colours = [SUN, SAKURA, MINT, SKY]
    for n in range(10):                                     # stars flying out
        a = math.radians(n * 36 - 90)
        dist = 118 if n % 2 == 0 else 96
        end = [round(cx + math.cos(a) * dist, 1), round(cy + math.sin(a) * dist, 1), 0]
        start = [round(cx + math.cos(a) * 18, 1), round(cy + math.sin(a) * 18, 1), 0]
        t0 = 2 + (n % 3)
        layers.append(layer(0, f"star{n}", [group(star(13 if n % 2 == 0 else 10), fill(colours[n % 4]))], op=op,
                            p=anim([(t0, start), (t0 + 22, end)]),
                            s=anim([(t0, [0, 0, 100]), (t0 + 7, [120, 120, 100]), (t0 + 26, [45, 45, 100])]),
                            r=anim([(t0, 0), (t0 + 26, 160 if n % 2 else -160)]),
                            o=anim([(t0 + 14, 100), (t0 + 28, 0)], EASE_IN_OUT)))
    for n in range(10):                                     # small dots between the stars
        a = math.radians(n * 36 - 72)
        end = [round(cx + math.cos(a) * 80, 1), round(cy + math.sin(a) * 80, 1), 0]
        layers.append(layer(0, f"dot{n}", [group(ellipse(9), fill(colours[(n + 2) % 4]))], op=op,
                            p=anim([(4, [cx, cy, 0]), (22, end)]),
                            s=anim([(4, [0, 0, 100]), (10, [100, 100, 100]), (26, [30, 30, 100])]),
                            o=anim([(14, 100), (26, 0)], EASE_IN_OUT)))
    layers.append(layer(0, "ring", [group(ellipse(200), stroke(SUN, anim([(0, 16), (20, 2)])))], op=op,
                        p=[cx, cy], s=anim([(0, [15, 15, 100]), (20, [110, 110, 100])]),
                        o=anim([(8, 100), (22, 0)], EASE_IN_OUT)))
    return comp("burst", W, H, op, layers)


def heart_pop():
    W = H = 200
    cx, cy = W / 2, H / 2 + 10
    op = 48
    layers = []
    for n, (dx, colour, t0) in enumerate([(-46, SAKURA, 8), (0, RED, 13), (46, SAKURA, 10)]):  # little hearts rising
        layers.append(layer(0, f"float{n}", [group(heart(26), fill(colour))], op=op,
                            p=anim([(t0, [cx + dx * 0.3, cy - 10, 0]), (t0 + 30, [cx + dx, cy - 82, 0])]),
                            s=anim([(t0, [0, 0, 100]), (t0 + 8, [100, 100, 100]), (t0 + 30, [70, 70, 100])]),
                            r=anim([(t0, 0), (t0 + 30, -16 if dx < 0 else 16 if dx > 0 else 0)]),
                            o=anim([(t0 + 16, 100), (t0 + 30, 0)], EASE_IN_OUT)))
    for n in range(6):                                      # sparkles around it
        a = math.radians(n * 60 - 60)
        end = [round(cx + math.cos(a) * 66, 1), round(cy + math.sin(a) * 60, 1), 0]
        layers.append(layer(0, f"spark{n}", [group(star(7, 4, 0.3), fill(SUN))], op=op,
                            p=anim([(5, [cx, cy, 0]), (20, end)]),
                            s=anim([(5, [0, 0, 100]), (11, [110, 110, 100]), (24, [0, 0, 100])])))
    layers.append(layer(0, "heart", [group(heart(96), fill(RED))], op=op, p=[cx, cy],
                        s=anim([(0, [0, 0, 100]), (8, [122, 122, 100]), (13, [92, 92, 100]), (18, [104, 104, 100]),
                                (22, [100, 100, 100])], EASE_IN_OUT),
                        o=anim([(36, 100), (47, 0)], EASE_IN_OUT)))
    return comp("heart", W, H, op, layers)


def twinkle():
    W, H = 300, 200
    op = 90                                                 # 3 seconds, loops
    spots = [(40, 50, 15, SUN, 0), (262, 38, 13, SKY, 22), (78, 156, 11, SAKURA, 48), (226, 150, 16, SUN, 66),
             (150, 22, 10, MINT, 34), (18, 118, 9, SKY, 78), (284, 104, 10, SAKURA, 12)]

    def wave(t, low_at, lo, hi):                            # triangle wave: lo at low_at, hi half a loop later
        d = (t - low_at) % op
        f = d / (op / 2) if d <= op / 2 else (op - d) / (op / 2)
        return lo + (hi - lo) * f

    layers = []
    for n, (x, y, r, colour, low_at) in enumerate(spots):
        times = sorted({0, low_at, (low_at + op // 2) % op, op})
        sc = [(t, [round(wave(t, low_at, 35, 100), 1)] * 2 + [100]) for t in times]
        opac = [(t, round(wave(t, low_at, 25, 100), 1)) for t in times]
        rot = [(0, 0), (op, 90 if n % 2 else -90)]
        layers.append(layer(0, f"twinkle{n}", [group(star(r, 4, 0.32), fill(colour))], op=op, p=[x, y],
                            s=anim(sc, EASE_IN_OUT), o=anim(opac, EASE_IN_OUT), r=anim(rot, LINEAR)))
    return comp("twinkle", W, H, op, layers)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, build in [("burst", burst), ("heart", heart_pop), ("twinkle", twinkle)]:
        path = OUT / f"{name}.json"
        path.write_text(json.dumps(build(), separators=(",", ":")) + "\n")
        print(f"{path.relative_to(OUT.parent.parent.parent)}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
