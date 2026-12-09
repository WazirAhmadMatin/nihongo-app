"""Cut the cat drawings (art/cat/*.jpg, made with Nano Banana) out of their white
background, one transparent WebP per pose/view/face, into frontend/src/badges/cat/.
Run: python3 tools/cut_cat.py"""
import json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

SHEETS = {
    "model-sheet": ["front", "side", "back", "q3"],
    "poses": ["walk", "sit", "loaf", "wave", "jump", "sleep"],
    "faces": ["happy", "smile", "surprised", "proud", "sleepy", "purr", "sad"],
}
OUT, H = "frontend/src/badges/cat", 520
meta = {}
for sheet, names in SHEETS.items():
    img = Image.open(f"art/cat/{sheet}.jpg").convert("RGB")
    a = np.asarray(img).astype(int)
    white = a.min(axis=2) > 232
    lab, _ = ndimage.label(white)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = ~np.isin(lab, list(edge))                      # everything not connected to the border
    groups, _ = ndimage.label(ndimage.binary_dilation(fg, iterations=12))
    boxes = [b for b in ndimage.find_objects(groups) if (b[0].stop - b[0].start) * (b[1].stop - b[1].start) > 20000]
    boxes.sort(key=lambda b: (round(b[0].start / 300), b[1].start))
    assert len(boxes) == len(names), (sheet, len(boxes))
    # soft edge: the mask, grown by one pixel and blurred
    alpha = Image.fromarray((ndimage.binary_dilation(fg, iterations=1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    rgba = img.copy(); rgba.putalpha(alpha)
    for name, b in zip(names, boxes):
        box = (b[1].start - 4, b[0].start - 4, b[1].stop + 4, b[0].stop + 4)
        part = rgba.crop(box)
        scale = H / part.height
        part = part.resize((round(part.width * scale), H), Image.LANCZOS)
        part.save(f"{OUT}/{name}.webp", "WEBP", quality=88, method=6)
        meta[name] = {"w": part.width, "h": part.height, "orig": box[3] - box[1]}   # orig: height on its sheet
json.dump(meta, open(f"{OUT}/sizes.json", "w"), indent=1)
print(meta)

# ── where each face drawing sits on the poses' heads (so expressions can be swapped) ──
def mask(name, k=4):
    im = Image.open(f"{OUT}/{name}.webp")
    small = im.resize((im.width // k, im.height // k))
    return (np.asarray(small)[:, :, 3] > 128)

def fit_head(pose, face, k=4):
    P, F0 = mask(pose, k), Image.open(f"{OUT}/{face}.webp")
    best = (-1, None)
    for s in np.arange(0.5, 1.05, 0.02):
        fw, fh = round(F0.width * s / k), round(F0.height * s / k)
        F = np.asarray(F0.resize((fw, fh)))[:, :, 3] > 128
        # the face drawings include the collar; compare only the head part above it
        F = F[: int(fh * 0.8)]
        for y in range(0, P.shape[0] - F.shape[0], 2):
            for x in range(0, P.shape[1] - F.shape[1], 2):
                win = P[y:y + F.shape[0], x:x + F.shape[1]]
                inter = (win & F).sum(); union = (win | F).sum()
                iou = inter / union if union else 0
                if iou > best[0]:
                    best = (iou, (s, x * k, y * k))
    iou, (s, x, y) = best
    # refine at full resolution around the best guess
    P1, F1 = mask(pose, 1), Image.open(f"{OUT}/{face}.webp")
    best2 = best
    for s2 in np.arange(s - 0.02, s + 0.021, 0.005):
        fw, fh = round(F1.width * s2), round(F1.height * s2)
        F = (np.asarray(F1.resize((fw, fh)))[:, :, 3] > 128)[: int(fh * 0.8)]
        for y2 in range(y - 8, y + 9, 2):
            for x2 in range(x - 8, x + 9, 2):
                if y2 < 0 or x2 < 0 or y2 + F.shape[0] > P1.shape[0] or x2 + F.shape[1] > P1.shape[1]: continue
                win = P1[y2:y2 + F.shape[0], x2:x2 + F.shape[1]]
                iou2 = (win & F).sum() / (win | F).sum()
                if iou2 > best2[0]: best2 = (iou2, (float(s2), x2, y2))
    return best2

FITS = {"sit": (0.984, (0.735, 2, 2)), "loaf": (0.934, (0.86, 2, 2)), "wave": (0.887, (0.7, 16, 16))}   # from fit_head(pose, "smile")
for pose in ("sit", "loaf", "wave"):
    iou, (s, x, y) = FITS.get(pose) or fit_head(pose, "smile")
    meta[pose]["head"] = {"s": round(s, 4), "x": int(x), "y": int(y), "fit": round(float(iou), 3)}
    print(pose, meta[pose]["head"])
json.dump(meta, open(f"{OUT}/sizes.json", "w"), indent=1)

# ── split sit / loaf / wave into body + head, so the head can tilt and change face ──
def split(pose, grow=4):
    h = meta[pose]["head"]
    P = Image.open(f"{OUT}/{pose}.webp").convert("RGBA")
    F = Image.open(f"{OUT}/smile.webp")
    fw, fh = round(F.width * h["s"]), round(F.height * h["s"])
    M = np.zeros((P.height, P.width), bool)
    fm = np.asarray(F.resize((fw, fh)))[:, :, 3] > 60
    y0, x0 = h["y"], h["x"]
    M[y0:y0 + fh, x0:x0 + fw] = fm[: P.height - y0, : P.width - x0]
    M = ndimage.binary_dilation(M, iterations=grow)
    M[y0 + int(fh * 0.84):] = False             # keep the collar line and below on the body
    pa = np.asarray(P).copy()
    head = pa.copy(); head[~M, 3] = 0
    body = pa.copy(); body[M, 3] = 0
    # drop leftover scraps of the old head outline: keep only big connected pieces
    lab, n = ndimage.label(body[:, :, 3] > 40)
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v > sizes.max() * 0.03])
        body[~keep, 3] = 0
    Image.fromarray(body).save(f"{OUT}/{pose}-body.webp", "WEBP", quality=88, method=6)
    Image.fromarray(head).crop((x0, y0, x0 + fw, y0 + fh)).save(f"{OUT}/{pose}-head.webp", "WEBP", quality=88, method=6)
    h.update({"w": fw, "h": fh})

for pose, grow in (("sit", 4), ("loaf", 4), ("wave", 11)):
    split(pose, grow)

# where the gold medal is in the loaf drawing (the badge coin lands there), measured on a grid
meta["loaf"]["medal"] = {"x": 240, "y": 442, "r": 56}
json.dump(meta, open(f"{OUT}/sizes.json", "w"), indent=1)
print({k: meta[k] for k in ("sit", "loaf", "wave")})
