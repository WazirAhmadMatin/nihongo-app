"""Draw the app's own animated cat GIFs (original artwork, no licence issues).

    python3 tools/make_cat_gifs.py          # needs: pip install cairosvg, and ffmpeg

Writes frontend/src/assets/cats/{win,lose}/*.gif, 320x320, about 1-2 s loops.
Each animation is a function that returns the SVG for frame i of n."""
import math, os, subprocess, tempfile
import cairosvg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "frontend", "src", "assets", "cats")
INK, PINK, TEAR = "#3b2a1e", "#f29aa4", "#6fb7f2"
COATS = {
    "tabby": dict(fur="#f2b36b", belly="#fbe3c4", mark="#d68f43"),
    "snow":  dict(fur="#f6f3ee", belly="#ffffff", mark="#a7adb5"),   # white kitten, grey cap
    "smoke": dict(fur="#b9bec6", belly="#e9ebee", mark="#8a909a"),
}
S = 'stroke="%s" stroke-linejoin="round" stroke-linecap="round"' % INK
TAU = 2 * math.pi


def eyes(kind, t, hx, hy):
    L, R = hx - 21, hx + 21
    y = hy + 4
    if kind == "happy":
        return f'<g fill="none" {S} stroke-width="4"><path d="M{L-9} {y} q9 -9 18 0"/><path d="M{R-9} {y} q9 -9 18 0"/></g>'
    if kind == "wide":
        return "".join(f'<circle cx="{x}" cy="{y}" r="10" fill="{INK}"/><circle cx="{x-4}" cy="{y-4}" r="4" fill="#fff"/>'
                       f'<circle cx="{x+3}" cy="{y+4}" r="2" fill="#fff"/>' for x in (L, R))
    if kind == "cry":
        out = f'<path d="M{L-10} {y-15} q10 -7 20 -1 M{R+10} {y-15} q-10 -7 -20 -1" fill="none" {S} stroke-width="3.5"/>'
        out += "".join(f'<circle cx="{x}" cy="{y}" r="11" fill="{INK}"/><circle cx="{x-4}" cy="{y-4}" r="4.5" fill="#fff"/>'
                       f'<circle cx="{x+4}" cy="{y+5}" r="2.2" fill="#fff"/>' for x in (L, R))
        for x, ph in ((L - 4, 0), (R + 4, .5)):            # two streams of falling drops
            for k in range(3):
                p = (t + ph + k / 3) % 1
                out += f'<ellipse cx="{x + (-1 if x < hx else 1) * p * 6}" cy="{y + 12 + p * 46}" rx="3.2" ry="4.6" fill="{TEAR}" opacity="{1 - p * .6:.2f}"/>'
        return out
    if kind == "side":
        dx = 4 * math.sin(t * TAU)
        return "".join(f'<ellipse cx="{x}" cy="{y}" rx="11" ry="8.5" fill="#fff" {S} stroke-width="3"/>'
                       f'<circle cx="{x+5+dx}" cy="{y+2}" r="4.5" fill="{INK}"/>'
                       f'<path d="M{x-12} {y-4} h24" {S} stroke-width="4"/>' for x in (L, R))
    if kind == "angry":
        return (f'<path d="M{L-12} {y-14} L{L+9} {y-6} M{R+12} {y-14} L{R-9} {y-6}" {S} stroke-width="4.5"/>'
                + "".join(f'<ellipse cx="{x}" cy="{y+2}" rx="6" ry="5" fill="{INK}"/>' for x in (L, R)))
    if kind == "sad":
        return (f'<path d="M{L-10} {y-12} q10 -6 18 2 M{R+10} {y-12} q-10 -6 -18 2" fill="none" {S} stroke-width="3.5"/>'
                + "".join(f'<ellipse cx="{x}" cy="{y+3}" rx="6" ry="7" fill="{INK}"/><circle cx="{x-2}" cy="{y}" r="2" fill="#fff"/>' for x in (L, R)))
    raise ValueError(kind)


def mouth(kind, hx, hy, t=0):
    y = hy + 22
    f = f'fill="none" {S} stroke-width="3.5"'
    if kind == "w":     return f'<path {f} d="M{hx-12} {y} q6 7 12 0 q6 7 12 0"/>'
    if kind == "open":  return f'<path d="M{hx-12} {y-1} q12 20 24 0 z" fill="#c4505c" {S} stroke-width="3.5"/>'
    if kind == "frown": return f'<path {f} d="M{hx-11} {y+6} q11 -11 22 0"/>'
    if kind == "wobble":
        a = 2 * math.sin(t * TAU * 2)
        return f'<path {f} d="M{hx-13} {y+4} q4 {-4+a} 8 0 t9 0 t9 0"/>'
    if kind == "teeth":
        return (f'<rect x="{hx-12}" y="{y-3}" width="24" height="10" rx="3" fill="#fff" {S} stroke-width="3"/>'
                f'<path d="M{hx-4} {y-3} v10 M{hx+4} {y-3} v10" {S} stroke-width="2"/>')
    if kind == "flat":  return f'<path {f} d="M{hx-9} {y+3} h18"/>'
    raise ValueError(kind)


def head(coat, hx, hy, face, mouth_kind, t, ears="up", blush=True, tint=None):
    c = COATS[coat]
    fur = tint or c["fur"]
    if ears == "up":
        ear = (f'<path d="M{hx-46} {hy-14} L{hx-40} {hy-58} L{hx-12} {hy-36} Z" fill="{fur}" {S} stroke-width="3.5"/>'
               f'<path d="M{hx+46} {hy-14} L{hx+40} {hy-58} L{hx+12} {hy-36} Z" fill="{fur}" {S} stroke-width="3.5"/>'
               f'<path d="M{hx-38} {hy-24} L{hx-36} {hy-46} L{hx-21} {hy-34} Z M{hx+38} {hy-24} L{hx+36} {hy-46} L{hx+21} {hy-34} Z" fill="{PINK}"/>')
    else:  # drooped sideways
        ear = (f'<path d="M{hx-40} {hy-22} L{hx-66} {hy-12} L{hx-30} {hy-38} Z" fill="{fur}" {S} stroke-width="3.5"/>'
               f'<path d="M{hx+40} {hy-22} L{hx+66} {hy-12} L{hx+30} {hy-38} Z" fill="{fur}" {S} stroke-width="3.5"/>')
    out = ear + f'<ellipse cx="{hx}" cy="{hy}" rx="52" ry="42" fill="{fur}" {S} stroke-width="3.5"/>'
    if coat == "snow":   # grey cap like a white kitten with a dark head patch
        out += f'<path d="M{hx-34} {hy-30} q34 -18 68 0 q-10 16 -34 14 q-24 2 -34 -14z" fill="{c["mark"]}" opacity=".8"/>'
    else:
        out += f'<path d="M{hx-8} {hy-40} l2 10 M{hx} {hy-42} v12 M{hx+8} {hy-40} l-2 10" stroke="{c["mark"]}" stroke-width="3.5" stroke-linecap="round"/>'
    if blush:
        out += f'<g fill="{PINK}" opacity=".55"><ellipse cx="{hx-34}" cy="{hy+16}" rx="8" ry="4.5"/><ellipse cx="{hx+34}" cy="{hy+16}" rx="8" ry="4.5"/></g>'
    out += eyes(face, t, hx, hy)
    out += f'<path d="M{hx-5} {hy+11} h10 l-5 5z" fill="{PINK}" {S} stroke-width="2"/>'
    out += (f'<path d="M{hx-30} {hy+12} L{hx-56} {hy+7} M{hx-30} {hy+18} L{hx-56} {hy+20} '
            f'M{hx+30} {hy+12} L{hx+56} {hy+7} M{hx+30} {hy+18} L{hx+56} {hy+20}" {S} stroke-width="2"/>')
    return out + mouth(mouth_kind, hx, hy, t)


def limb(x1, y1, ang, length, fur, width=15):
    """A rounded arm/leg from (x1,y1); ang in degrees, 0 = straight down, positive = toward +x."""
    a = math.radians(ang)
    x2, y2 = x1 + length * math.sin(a), y1 + length * math.cos(a)
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{INK}" stroke-width="{width+7}" stroke-linecap="round"/>'
            f'<line x1="{x1}" y1="{y1}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{fur}" stroke-width="{width}" stroke-linecap="round"/>')


def kitten(coat, t, *, face, mouth_kind, arm_l, arm_r, tail=0.0, ears="up", tint=None,
           crossed=False, head_dy=0, head_rot=0):
    """A standing kitten, feet at y=214, centred on x=160 in a 320 box."""
    c = COATS[coat]
    fur = tint or c["fur"]
    cx = 160
    tw = 18 * math.sin(tail)
    out = (f'<path d="M{cx+30} 200 q40 -6 {44+tw:.1f} -44 q{4+tw/3:.1f} -10 -6 -8" fill="none" stroke="{INK}" stroke-width="17" stroke-linecap="round"/>'
           f'<path d="M{cx+30} 200 q40 -6 {44+tw:.1f} -44 q{4+tw/3:.1f} -10 -6 -8" fill="none" stroke="{fur}" stroke-width="10" stroke-linecap="round"/>')
    out += f'<ellipse cx="{cx-16}" cy="210" rx="15" ry="9" fill="{fur}" {S} stroke-width="3.5"/><ellipse cx="{cx+16}" cy="210" rx="15" ry="9" fill="{fur}" {S} stroke-width="3.5"/>'
    out += f'<ellipse cx="{cx}" cy="168" rx="36" ry="42" fill="{fur}" {S} stroke-width="3.5"/>'
    out += f'<ellipse cx="{cx}" cy="176" rx="22" ry="28" fill="{c["belly"]}"/>'
    if crossed:
        out += (f'<path d="M{cx-34} 156 q34 22 66 0" fill="none" stroke="{INK}" stroke-width="22" stroke-linecap="round"/>'
                f'<path d="M{cx-34} 156 q34 22 66 0" fill="none" stroke="{fur}" stroke-width="15" stroke-linecap="round"/>')
    else:
        out += limb(cx - 30, 146, -arm_l, 34, fur) + limb(cx + 30, 146, arm_r, 34, fur)
    hy = 104 + head_dy
    out += f'<g transform="rotate({head_rot:.1f} {cx} {hy+40})">' + head(coat, cx, hy, face, mouth_kind, t, ears, tint=tint) + '</g>'
    return out


def frame(body, bg, extra_back="", extra_front="", move=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">'
            f'<rect width="320" height="320" fill="{bg}"/><g transform="translate(160 300) scale(1.2) translate(-160 -300)">{extra_back}'
            f'<ellipse cx="160" cy="292" rx="70" ry="8" fill="#000" opacity=".08"/>'
            f'<g transform="translate(0 70) {move}">{body}</g>{extra_front}</g></svg>')


WIN_BG, LOSE_BG = "#fff4d6", "#e3edf7"


def sparkle(x, y, s, o):
    return (f'<path transform="translate({x} {y}) scale({s:.2f})" d="M0 -10 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" '
            f'fill="#f5c84c" opacity="{o:.2f}"/>')


# ---------- WIN ----------
def dance_01(i, n):   # the classic: kitten on its hind legs swaying, paws out
    t = i / n
    sw = 10 * math.sin(t * TAU)
    body = kitten("snow", t, face="wide", mouth_kind="w", arm_l=95 + 25 * math.sin(t * TAU), arm_r=95 - 25 * math.sin(t * TAU), tail=t * TAU)
    return frame(body, WIN_BG, move=f"rotate({sw:.1f} 160 284) translate({6*math.sin(t*TAU):.1f} 0)")


def dance_02(i, n):   # side-step shuffle
    t = i / n
    x = 22 * math.sin(t * TAU)
    hop = -8 * abs(math.sin(t * TAU * 2))
    body = kitten("tabby", t, face="happy", mouth_kind="open", arm_l=140 if i % 4 < 2 else 60, arm_r=60 if i % 4 < 2 else 140, tail=t * TAU * 2)
    return frame(body, WIN_BG, move=f"translate({x:.1f} {hop:.1f})")


def jump_01(i, n):    # jumping for joy with squash and stretch
    t = i / n
    h = abs(math.sin(t * math.pi))
    up = -48 * h
    sq = 1 + (0.12 if h < .12 else -0.0)
    st = 1 - (0.1 if h < .12 else 0) + 0.06 * h
    body = kitten("tabby", t, face="happy" if h > .3 else "wide", mouth_kind="open", arm_l=160 * h + 30, arm_r=160 * h + 30, tail=h * 3)
    sh = f'<ellipse cx="160" cy="292" rx="{70 - 30*h:.0f}" ry="8" fill="#000" opacity=".08"/>'
    return frame(body, WIN_BG, extra_back=sh, move=f"translate(0 {up:.1f}) translate(160 284) scale({sq:.2f} {st:.2f}) translate(-160 -284)")


def party_01(i, n):   # party hat, confetti, waving
    t = i / n
    conf = ""
    cols = ["#e35d6a", "#3f7fe8", "#f5c84c", "#3fbf7f", "#a66cf0"]
    for k in range(18):
        x = (k * 53 + 17) % 300 + 10
        y = ((k * 37 + t * 320 * (1 + k % 3) / 2) % 340) - 20
        r = (t * 360 * (1 + k % 2) + k * 40) % 360
        conf += f'<rect x="{x}" y="{y:.0f}" width="9" height="5" fill="{cols[k%5]}" transform="rotate({r:.0f} {x+4} {y+2:.0f})"/>'
    hat = (f'<g transform="translate(0 70)"><path d="M140 64 L160 8 L180 64 Z" fill="#3f7fe8" {S} stroke-width="3.5"/>'
           f'<path d="M146 48 L174 48 M152 30 L168 30" stroke="#f5c84c" stroke-width="5"/>'
           f'<circle cx="160" cy="8" r="7" fill="#e35d6a" {S} stroke-width="3"/></g>')
    wave = 30 * math.sin(t * TAU * 2)
    body = kitten("tabby", t, face="happy", mouth_kind="open", arm_l=150 + wave, arm_r=150 - wave, tail=t * TAU)
    return frame(body, WIN_BG, extra_back=conf, extra_front=hat, move="")


def happy_01(i, n):   # head bob, sparkles twinkling
    t = i / n
    sp = "".join(sparkle(x, y, .9 + .5 * abs(math.sin((t + ph) * TAU)), .4 + .6 * abs(math.sin((t + ph) * TAU)))
                 for x, y, ph in ((60, 70, 0), (262, 96, .33), (240, 40, .66), (84, 150, .5)))
    body = kitten("smoke", t, face="happy", mouth_kind="w", arm_l=20, arm_r=20, tail=t * TAU * 2,
                  head_rot=8 * math.sin(t * TAU))
    return frame(body, WIN_BG, extra_back=sp)


def celebration_01(i, n):   # both paws up, bouncing, "yay" stars
    t = i / n
    b = -10 * abs(math.sin(t * TAU))
    sp = "".join(sparkle(160 + 110 * math.cos(a + t * TAU / 2), 120 + 70 * math.sin(a + t * TAU / 2), 1.1, .9)
                 for a in (0, TAU / 5, 2 * TAU / 5, 3 * TAU / 5, 4 * TAU / 5))
    body = kitten("snow", t, face="happy", mouth_kind="open", arm_l=165, arm_r=165, tail=t * TAU * 2)
    return frame(body, WIN_BG, extra_back=sp, move=f"translate(0 {b:.1f})")


# ---------- LOSE ----------
def crying_01(i, n):
    t = i / n
    shake = 1.5 * math.sin(t * TAU * 4)
    body = kitten("snow", t, face="cry", mouth_kind="wobble", arm_l=10, arm_r=10, tail=0.3)
    return frame(body, LOSE_BG, move=f"translate({shake:.1f} 0)")


def crying_02(i, n):  # wailing, paws up to the face
    t = i / n
    body = kitten("tabby", t, face="cry", mouth_kind="open", arm_l=150, arm_r=150, tail=0.2, head_dy=2 * math.sin(t * TAU * 2))
    return frame(body, LOSE_BG)


def angry_01(i, n):   # red, shaking, steam puffs
    t = i / n
    shake = 4 * math.sin(t * TAU * 6)
    steam = ""
    for k, x in enumerate((96, 224)):
        p = (t + k * .5) % 1
        steam += f'<circle cx="{x + (-1 if k == 0 else 1) * p * 20:.0f}" cy="{120 - p * 60:.0f}" r="{8 + p * 10:.0f}" fill="#fff" opacity="{.9 - p * .9:.2f}"/>'
    body = kitten("tabby", t, face="angry", mouth_kind="teeth", arm_l=35, arm_r=35, tail=t * TAU * 3, tint="#f08a5d")
    return frame(body, LOSE_BG, extra_front=steam, move=f"translate({shake:.1f} 0)")


def angry_02(i, n):   # stomping
    t = i / n
    stomp = -8 * abs(math.sin(t * TAU * 2))
    body = kitten("smoke", t, face="angry", mouth_kind="frown", arm_l=60, arm_r=60, tail=t * TAU * 4)
    vein = f'<path d="M206 92 l8 -8 m-8 0 l8 8" stroke="#e35d6a" stroke-width="4" stroke-linecap="round" transform="translate(0 70)"/>'
    return frame(body, LOSE_BG, extra_front=vein, move=f"translate(0 {stomp:.1f})")


def grumpy_01(i, n):  # arms crossed, side-eye, tail flicking
    t = i / n
    body = kitten("smoke", t, face="side", mouth_kind="frown", arm_l=0, arm_r=0, crossed=True, tail=t * TAU * 2)
    return frame(body, LOSE_BG)


def sad_01(i, n):     # droopy ears under its own rain cloud
    t = i / n
    drops = "".join(f'<path d="M{x} {(y + t * 60) % 60 + 60:.0f} q-3 7 0 9 q3 -2 0 -9z" fill="{TEAR}"/>'
                    for x, y in ((128, 0), (150, 30), (172, 12), (194, 44)))
    cloud = f'<path d="M110 54 q0 -24 26 -22 q10 -20 34 -10 q24 -6 30 18 q18 4 10 20 z" fill="#aab4c0"/>'
    body = kitten("tabby", t, face="sad", mouth_kind="frown", arm_l=4, arm_r=4, ears="down", tail=0.1,
                  head_dy=6 + 2 * math.sin(t * TAU))
    return frame(body, LOSE_BG, extra_back=cloud + drops)


def disappointed_01(i, n):  # slow head shake
    t = i / n
    body = kitten("snow", t, face="sad", mouth_kind="flat", arm_l=6, arm_r=6, ears="down", tail=0.1,
                  head_rot=10 * math.sin(t * TAU), head_dy=4)
    sigh = f'<path d="M236 {140 - 10*t:.0f} q12 -6 6 -14 q-8 -6 4 -12" fill="none" stroke="#8a95a3" stroke-width="3" stroke-linecap="round" opacity="{1-t:.2f}"/>'
    return frame(body, LOSE_BG, extra_front=sigh)


ANIMS = {
    "win": {"dance-01": (dance_01, 16), "dance-02": (dance_02, 16), "jump-01": (jump_01, 14),
            "party-01": (party_01, 20), "happy-01": (happy_01, 20), "celebration-01": (celebration_01, 18)},
    "lose": {"crying-01": (crying_01, 20), "crying-02": (crying_02, 16), "angry-01": (angry_01, 16),
             "angry-02": (angry_02, 16), "grumpy-01": (grumpy_01, 20), "sad-01": (sad_01, 20),
             "disappointed-01": (disappointed_01, 24)},
}

if __name__ == "__main__":
    for kind, anims in ANIMS.items():
        os.makedirs(os.path.join(OUT, kind), exist_ok=True)
        for name, (fn, n) in anims.items():
            with tempfile.TemporaryDirectory() as d:
                for i in range(n):
                    cairosvg.svg2png(bytestring=fn(i, n).encode(), write_to=os.path.join(d, f"{i:03d}.png"))
                out = os.path.join(OUT, kind, f"{name}.gif")
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", "12", "-i", os.path.join(d, "%03d.png"),
                                "-vf", "split[a][b];[a]palettegen=max_colors=64:stats_mode=full[p];[b][p]paletteuse=dither=none",
                                "-loop", "0", out], check=True)
                print(f"{kind}/{name}.gif  {os.path.getsize(out)//1024} KB")
