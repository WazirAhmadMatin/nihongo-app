"""Find the middle of the kanji town's stone path in the picture itself (art/ui/kanji-town.jpg).

The road is the bright, grey-beige band; grass, roofs and water are darker or greener. For points along the
hand-drawn guide (the RUNS of frontend/src/kanji/TownMap.jsx), this looks across the road (at right angles to
it), finds the road's two edges and takes the point halfway between them. It prints new RUNS to paste into
TownMap.jsx, and with --overlay writes a picture of the road edges and the middle line to check by eye.

    python tools/trace_road.py [--overlay out.png]
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
PIC = ROOT / "art/ui/kanji-town.jpg"
TOWN = ROOT / "frontend/src/kanji/TownMap.jsx"
REACH = 120          # how far to look each side of the guide, in picture px
STEP = 14            # spacing of the cross-sections along the guide
KEEP = 70            # spacing of the points written back


def road_mask(im):
    """Bright, not green: the stone path (a few roofs and trees match too, the cross-sections skip them)."""
    sm = np.stack([nd.gaussian_filter(im[..., c], 5) for c in range(3)], -1)
    m = (sm.mean(2) > 118) & (sm[..., 1] - sm[..., 0] < 3)
    return nd.binary_opening(m, iterations=4)


def runs_from_source():
    src = TOWN.read_text()
    block = re.search(r"const RUNS = \[(.*?)\n\]", src, re.S).group(1)
    return json.loads("[" + re.sub(r",\s*$", "", block.strip().replace("\n", " ")) + "]")


def catmull(P, per=10):
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for n in range(per):
            t = n / per
            out.append([0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                               + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3) for k in (0, 1)])
    out.append(list(P[-1]))
    return np.array(out, float)


def even(pts, step):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    s = np.arange(0, d[-1] + 1e-6, step)
    return np.c_[np.interp(s, d, pts[:, 0]), np.interp(s, d, pts[:, 1])]


def cross(mask, p, n):
    """The road's edges across p along normal n: the bright stretch that holds (or is nearest to) p."""
    ts = np.arange(-REACH, REACH + 1)
    xs, ys = (p[0] + ts * n[0]).round().astype(int), (p[1] + ts * n[1]).round().astype(int)
    ok = (xs >= 0) & (xs < mask.shape[1]) & (ys >= 0) & (ys < mask.shape[0])
    on = np.zeros(len(ts), bool)
    on[ok] = mask[ys[ok], xs[ok]]
    lab, k = nd.label(on)
    best = None
    for i in range(1, k + 1):
        idx = np.where(lab == i)[0]
        a, b = ts[idx[0]], ts[idx[-1]]
        if a == -REACH or b == REACH or not 60 <= b - a <= 190:   # cut off, a tree, or a roof
            continue
        gap = 0 if a <= 0 <= b else min(abs(a), abs(b))
        if gap <= 45 and (best is None or gap < best[0]):
            best = (gap, a, b)
    return None if best is None else (best[1], best[2])


def trace(mask, P):
    g = even(catmull(P), STEP)
    tang = np.gradient(g, axis=0)
    tang /= np.hypot(*tang.T)[:, None]
    norm = np.c_[-tang[:, 1], tang[:, 0]]
    mids, edges = [], []
    for p, n in zip(g, norm):
        c = cross(mask, p, n)
        if c is None:
            mids.append([np.nan, np.nan]); continue
        a, b = c
        mids.append(p + n * (a + b) / 2)
        edges.append((p + n * a, p + n * b))
    mids = np.array(mids)
    good = ~np.isnan(mids[:, 0])
    i = np.arange(len(g))
    for k in (0, 1):   # fill gaps from the neighbours, then smooth so the line runs like a path
        mids[:, k] = np.interp(i, i[good], mids[good, k])
        mids[:, k] = nd.gaussian_filter1d(mids[:, k], 1.5, mode="nearest")
    return mids, edges, good.mean()


def main():
    im = np.asarray(Image.open(PIC).convert("RGB")).astype(np.float32)
    mask = road_mask(im)
    out, draw_edges, draw_mids = [], [], []
    for P in runs_from_source():
        mids, edges, cover = trace(mask, P)
        kept = even(mids, KEEP)
        kept = np.vstack([kept, mids[-1:]]) if np.hypot(*(kept[-1] - mids[-1])) > KEEP / 3 else kept
        out.append([[int(round(x)), int(round(y))] for x, y in kept])
        draw_edges += edges
        draw_mids.append(mids)
        print(f"# run of {len(P)} guide points: road found on {cover:.0%} of the cross-sections", file=sys.stderr)
    print("const RUNS = [")
    for r in out:
        print("  [" + ", ".join(f"[{x}, {y}]" for x, y in r) + "],")
    print("]")
    if "--overlay" in sys.argv:
        pic = Image.open(PIC).convert("RGB")
        d = ImageDraw.Draw(pic)
        for a, b in draw_edges:
            for q in (a, b):
                d.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], fill=(255, 60, 60))
        for m in draw_mids:
            d.line([tuple(q) for q in m], fill=(40, 255, 220), width=4)
        pic.save(sys.argv[sys.argv.index("--overlay") + 1])


if __name__ == "__main__":
    main()
