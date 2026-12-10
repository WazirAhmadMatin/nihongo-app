"""Green-screen cat clips (Flow) -> frontend/public/cats: <name>.webm (VP9 + alpha), <name>.webp (animated, for Apple), <name>_end.webp (last frame).
Usage: python tools/cut_clips.py frontend/public/cats   (clips in /mnt/user-data/uploads, picked by name prefix)"""
import os, shutil, subprocess, sys, tempfile, numpy as np
from PIL import Image

OUT = sys.argv[1]
CLIPS = {   # name: (source prefix, loop)
    "cat_wave": ("f1614c99", False), "cat_desk": ("0bd4cd3f", True), "cat_hop": ("f91bcf80", False),
    "cat_sad": ("5d51649e", False), "cat_dance": ("759270d7", False), "cat_shake": ("1adf5b75", False),
    "cat_heart": ("64bbe5c6", True), "cat_door": ("403b7dc6", False),
}
W, H, FPS = 1920, 1080, 12
up = "/mnt/user-data/uploads"
for name, (pre, loop) in CLIPS.items():
    src = os.path.join(up, next(f for f in os.listdir(up) if f.startswith(pre)))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-r", str(FPS), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32)
    border = np.concatenate([frames[:, :6].reshape(-1, 3), frames[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    full = bg[1] - max(bg[0], bg[2])                 # how green the screen is
    outs, boxes = [], []
    for f in frames:
        r, g, b = f[..., 0], f[..., 1], f[..., 2]
        excess = g - np.maximum(r, b)
        a = np.clip(1 - (excess - 12) / (full * 0.8 - 12), 0, 1)
        # un-mix the screen from see-through pixels (glow, fur edges), then drop leftover green
        rgb = (f - (1 - a)[..., None] * bg) / np.maximum(a, 0.05)[..., None]
        rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) + 12)
        outs.append(np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8))
        ys, xs = np.where(a > 0.15)
        if len(xs): boxes.append((xs.min(), ys.min(), xs.max(), ys.max()))
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    side = int(max(x1 - x0, y1 - y0) * 1.04); cx, cy = (x0 + x1) // 2, (y1 + y0) // 2
    ims = []
    for o in outs:
        c = Image.new("RGBA", (W + 2 * side, H + 2 * side)); c.paste(Image.fromarray(o, "RGBA"), (side, side))
        ims.append(c.crop((cx - side // 2 + side, cy - side // 2 + side, cx + side // 2 + side, cy + side // 2 + side)))
    tmp = tempfile.mkdtemp()
    for i, im in enumerate(ims):
        im.resize((256, 256), Image.LANCZOS).save(f"{tmp}/{i:03d}.png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", f"{tmp}/%03d.png", "-c:v", "libvpx-vp9",
                    "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "36", "-row-mt", "1", "-an", f"{OUT}/{name}.webm"], check=True)
    small = [im.resize((192, 192), Image.LANCZOS) for im in ims]
    small[0].save(f"{OUT}/{name}.webp", save_all=True, append_images=small[1:], duration=int(1000 / FPS),
                  loop=0 if loop else 1, quality=45, method=6, allow_mixed=True, minimize_size=True)
    ims[-1].resize((256, 256), Image.LANCZOS).save(f"{OUT}/{name}_end.webp", quality=82)
    shutil.rmtree(tmp)
    print(name, *(f"{os.path.getsize(f'{OUT}/{name}{s}')//1024}KB" for s in (".webm", ".webp", "_end.webp")))
