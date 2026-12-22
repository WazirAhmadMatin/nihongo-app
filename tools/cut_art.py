"""
Cut the app's Nano Banana art (art/ui/*.jpg) into pictures the app uses.
  • round sheets (pictures in circles): a round picture with a transparent outside
  • loose sheets (figures on white): each grid cell's figure on a transparent background
  • the app icon: the rounded square, as PNGs for the browser and Telegram
  • the loading cat: an 8-frame strip (already transparent) as one sprite for CSS steps()
  • the moment cats (wave, jump, oops, dance, …, the Home scenes, door, cable, search): 8-frame strips for CatSprite
  • the manga backgrounds: black-and-white crops of the kanji town, for the grammar lessons
  • the kanji town (art/ui/kanji-town.jpg): the kanji map's background, cut into tiles
Badge-like pictures go to frontend/src/badges/art/ (BadgeArt finds them by id); the rest to
frontend/src/art/. Run after changing a sheet:  python tools/cut_art.py
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art", "ui")
BADGE_OUT = os.path.join(ROOT, "frontend", "src", "badges", "art")
UI_OUT = os.path.join(ROOT, "frontend", "src", "art")
PUBLIC = os.path.join(ROOT, "frontend", "public")
sys.path.insert(0, os.path.join(ROOT, "tools"))
from cut_badges import circles  # noqa: E402

B = "badge:"        # goes with the badge pictures
ROUND = {           # sheet: (rows, cols, names)
    "quiz-modes": (3, 3, ["quiz_meaning", "quiz_reverse", "quiz_reading", "quiz_cloze",
                          B + "mode_nap", B + "mode_stroll", B + "mode_chase", B + "mode_speed", B + "mode_flash"]),
    "podium": (1, 3, ["podium_1", "podium_2", "podium_3"]),
    "ranks": (2, 3, ["rank_kitten", "rank_street_cat", "rank_house_cat", "rank_ninja", "rank_shogun", "rank_legend"]),
    "levels-1": (2, 4, [B + x for x in "n5_words n5_ace n5_allround n4_words n4_ace n4_allround n3_words n3_ace".split()]),
    "levels-2": (2, 4, [B + x for x in "n3_allround n2_words n2_ace n2_allround n1_words n1_ace n1_allround levels_open".split()]),
}
LOOSE = {           # sheet: (rows, cols, names, size)
    # None: not cut (replaced by moving CatSprite strips: done, notfound, offline, the Home scenes; old loader)
    "moments": (2, 4, [None, None, "notebook", None, None, "noheart", "locked", "opened"], 360),
    "scenes": (2, 4, [B + "nap_day", B + "nap_used", B + "rescued", None, None, None, None, None], 360),
    "seasons": (1, 4, ["season_spring", "season_summer", "season_autumn", "season_winter"], 360),
    "icons": (2, 4, ["icon_heart", "icon_heart_empty", "icon_paw", "icon_flame", "icon_pillow", "icon_lock",
                     "icon_sakura", "icon_bell"], 128),
}


def out_path(name):
    if name.startswith(B):
        return os.path.join(BADGE_OUT, name[len(B):] + ".webp")
    return os.path.join(UI_OUT, name + ".webp")


def save(img, name, q=82):
    img.save(out_path(name), quality=q, method=6)


def round_sheet(sheet, rows, cols, names, px=320):
    img = Image.open(os.path.join(SRC, sheet + ".jpg")).convert("RGB")
    found = circles(img, len(names))
    found.sort(key=lambda c: c[1])
    ordered = []
    for r in range(rows):                                  # rows top to bottom, each left to right
        ordered += sorted(found[r * cols:(r + 1) * cols], key=lambda c: c[0])
    rs = [c[2] for c in ordered]
    assert max(rs) / min(rs) < 1.08, (sheet, rs)
    for name, (cx, cy, r) in zip(names, ordered):
        r *= 0.985
        crop = img.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r))).resize((px, px), Image.LANCZOS).convert("RGBA")
        m = Image.new("L", (px * 4, px * 4), 0)
        ImageDraw.Draw(m).ellipse((0, 0, px * 4 - 1, px * 4 - 1), fill=255)
        crop.putalpha(m.resize((px, px), Image.LANCZOS))
        save(crop, name)


def transparent(img, holes=False):
    """The white background (connected to the edge) becomes transparent, with a soft edge.
    holes: big white areas inside a shape too (the inside of the padlock's shackle)."""
    a = np.asarray(img).astype(int)
    white = a.min(axis=2) > 236
    lab, n = ndimage.label(white)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    if holes:
        sizes = ndimage.sum(white, lab, range(1, n + 1))
        edge |= {k + 1 for k, sz in enumerate(sizes) if sz > 2500}
    fg = ~np.isin(lab, list(edge))
    alpha = Image.fromarray((ndimage.binary_dilation(fg, iterations=1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA"); out.putalpha(alpha)
    return out, fg


def loose_sheet(sheet, rows, cols, names, size):
    img = Image.open(os.path.join(SRC, sheet + ".jpg")).convert("RGB")
    rgba, fg = transparent(img, holes=sheet == "icons")
    H, W = fg.shape
    for i, name in enumerate(names):
        if name is None:
            continue
        r, c = divmod(i, cols)
        y0, y1, x0, x1 = r * H // rows, (r + 1) * H // rows, c * W // cols, (c + 1) * W // cols
        cell = fg[y0:y1, x0:x1]
        lab, n = ndimage.label(ndimage.binary_dilation(cell, iterations=3))
        sizes = ndimage.sum(cell, lab, range(1, n + 1))
        keep = np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s > 150])       # drop specks
        ys, xs = np.nonzero(keep)
        pad = 8
        box = (x0 + max(0, xs.min() - pad), y0 + max(0, ys.min() - pad),
               x0 + min(x1 - x0, xs.max() + pad), y0 + min(y1 - y0, ys.max() + pad))
        piece = rgba.crop(box)
        w, h = piece.size
        s = size / max(w, h)
        piece = piece.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
        square = Image.new("RGBA", (size, size), (0, 0, 0, 0))           # centred on a square
        square.paste(piece, ((size - piece.width) // 2, (size - piece.height) // 2))
        save(square, name, q=86)


STICKERS = ["hello", "study", "correct", "zannen", "streak", "oyasumi", "yatta", "arigatou"]
STICKER_DIR = os.path.join(ROOT, "backend", "data", "stickers")


def stickers():
    """Telegram stickers (512 px PNG): each die-cut figure with a clean white border rebuilt around it
    (on the white sheet the drawn border can't be told from the background)."""
    img = Image.open(os.path.join(SRC, "stickers.jpg")).convert("RGB")
    a = np.asarray(img).astype(int)
    ink = a.min(axis=2) < 236                                   # everything that isn't white or near white
    H, W = ink.shape
    os.makedirs(STICKER_DIR, exist_ok=True)
    for i, name in enumerate(STICKERS):
        r, c = divmod(i, 4)
        y0, y1, x0, x1 = r * H // 2, (r + 1) * H // 2, c * W // 4, (c + 1) * W // 4
        cell = ndimage.binary_fill_holes(ndimage.binary_closing(ink[y0:y1, x0:x1], iterations=4))
        lab, n = ndimage.label(cell)
        sizes = ndimage.sum(cell, lab, range(1, n + 1))
        cell = np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s > 120])
        border = ndimage.binary_fill_holes(ndimage.binary_dilation(cell, iterations=14))   # one sticker shape
        lab, n = ndimage.label(border)                          # only the biggest shape: no bits of a neighbour
        if n > 1:
            border = lab == (np.argmax(ndimage.sum(border, lab, range(1, n + 1))) + 1)
            cell &= border
        rgb = np.asarray(img)[y0:y1, x0:x1].copy()
        rgb[border & ~cell] = 255                               # the white border
        alpha = Image.fromarray((border * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.2))
        piece = Image.fromarray(rgb).convert("RGBA"); piece.putalpha(alpha)
        ys, xs = np.nonzero(border)
        piece = piece.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        s = 500 / max(piece.size)
        piece = piece.resize((round(piece.width * s), round(piece.height * s)), Image.LANCZOS)
        out = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
        out.paste(piece, ((512 - piece.width) // 2, (512 - piece.height) // 2))
        out.save(os.path.join(STICKER_DIR, f"{name}.png"), optimize=True)
        out.resize((160, 160), Image.LANCZOS).save(os.path.join(UI_OUT, f"sticker_{name}.webp"), quality=86, method=6)


def share_card():
    """The link preview (1200 × 630) and the bot's welcome picture (640 × 360)."""
    img = Image.open(os.path.join(SRC, "share-card.jpg")).convert("RGB")
    def fit(w, h):
        r = max(w / img.width, h / img.height)
        im = img.resize((round(img.width * r), round(img.height * r)), Image.LANCZOS)
        return im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))
    fit(1200, 630).save(os.path.join(PUBLIC, "share.jpg"), quality=86)
    fit(640, 360).save(os.path.join(ROOT, "art", "ui", "bot-description.jpg"), quality=90)


def app_icon():
    img = Image.open(os.path.join(SRC, "app-icon.jpg")).convert("RGB")
    rgba, fg = transparent(img)
    ys, xs = np.nonzero(fg)
    piece = rgba.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    os.makedirs(PUBLIC, exist_ok=True)
    side = max(piece.size)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0)); sq.paste(piece, ((side - piece.width) // 2, (side - piece.height) // 2))
    for px, name in ((512, "icon-512.png"), (192, "icon-192.png"), (180, "apple-touch-icon.png"), (48, "favicon.png")):
        sq.resize((px, px), Image.LANCZOS).save(os.path.join(PUBLIC, name), optimize=True)
    # Telegram bot photo: a full square (no transparent corners), 640 px
    bg = Image.new("RGB", (side, side), tuple(int(v) for v in np.asarray(img)[ys.min() + side // 2, xs.min() + side // 12]))
    bg.paste(sq, (0, 0), sq)
    bg.resize((640, 640), Image.LANCZOS).save(os.path.join(ROOT, "art", "ui", "bot-photo.png"), optimize=True)


def loader_strip(frames=8, crop=(60, 60, 660, 660), px=240):
    """art/ui/cat-loading.webp: 8 frames on an even grid, the cat on the same ground line in each.
    Same square cut from every cell, side by side in public/cat-loading.webp (index.html shows it
    before the app starts, so it lives in public/ with a fixed name)."""
    img = Image.open(os.path.join(SRC, "cat-loading.webp")).convert("RGBA")
    cell = img.width // frames
    strip = Image.new("RGBA", (px * frames, px), (0, 0, 0, 0))
    for i in range(frames):
        x0, y0, x1, y1 = crop
        strip.paste(img.crop((i * cell + x0, y0, i * cell + x1, y1)).resize((px, px), Image.LANCZOS), (i * px, 0))
    strip.save(os.path.join(PUBLIC, "cat-loading.webp"), quality=75, alpha_quality=90, method=6)


SPRITES = ("wave", "jump", "oops", "dance", "lantern", "nap", "lazy",
           "books", "desk", "stretch", "tea", "sleep", "door", "cable", "search")
SPRITE_OUT = os.path.join(ROOT, "frontend", "src", "assets", "sprites")


# Sheets that are a grid instead of one row: name -> (rows, cols), read left to right, top to bottom.
# 16 frames move twice as smoothly as 8 (the listening cat in "See it in anime").
GRIDS = {"listen": (4, 4)}


def _cells(img, name, frames):
    rows, cols = GRIDS.get(name, (1, frames))
    cw, ch = img.width // cols, img.height // rows
    return [(c * cw, r * ch, (c + 1) * cw, (r + 1) * ch) for r in range(rows) for c in range(cols)], cw, ch


def sprite_strips(frames=8, px=200, pad=0.04):
    """art/ui/cat-<name>.webp (Nano Banana sheets: 8 frames side by side, or a grid listed in GRIDS;
    already transparent) -> frontend/src/assets/sprites/<name>.webp, one row, for CatSprite
    (src/CatSprite.jsx). One square is cut at the same place from every frame: the smallest that
    holds everything any frame draws, so the cat keeps its ground line and nothing jumps."""
    os.makedirs(SPRITE_OUT, exist_ok=True)
    names = list(SPRITES) + [n for n in GRIDS if n not in SPRITES
                             and os.path.exists(os.path.join(SRC, f"cat-{n}.webp"))]
    for name in names:
        img = Image.open(os.path.join(SRC, f"cat-{name}.webp")).convert("RGBA")
        boxes, cw, h = _cells(img, name, frames)
        a = np.asarray(img)[:, :, 3] > 8
        cells = [a[y0:y1, x0:x1] for x0, y0, x1, y1 in boxes]
        ys = np.where(np.any([c.any(axis=1) for c in cells], axis=0))[0]
        xs = np.where(np.any([c.any(axis=0) for c in cells], axis=0))[0]
        side = int(max(ys[-1] - ys[0], xs[-1] - xs[0]) * (1 + 2 * pad))
        cx, cy = (xs[0] + xs[-1]) // 2, (ys[0] + ys[-1]) // 2
        x0, y0 = cx - side // 2, min(max(cy - side // 2, 0), h - side) if side <= h else cy - side // 2
        n = len(boxes)
        strip = Image.new("RGBA", (px * n, px), (0, 0, 0, 0))
        for i, box in enumerate(boxes):
            f = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            f.paste(img.crop(box), (-x0, -y0))
            strip.paste(f.resize((px, px), Image.LANCZOS), (i * px, 0))
        out = os.path.join(SPRITE_OUT, f"{name}.webp")
        strip.save(out, quality=72, alpha_quality=85, method=6)
        print(name, f"{n} frames", f"{os.path.getsize(out) // 1024}KB")


TOWN_OUT = os.path.join(ROOT, "frontend", "src", "assets", "town")
TOWN_CUT = 992        # the sky with Fuji is above this line; one street section is the picture below it
TOWN_TILES = 4        # a section in 4 tiles: the browser fetches each only when it nears the screen


def town_tiles(q=68):
    """art/ui/kanji-town.jpg (Matin's Nano Banana town, 1024x4096) -> frontend/src/assets/town/:
    street-1..4.webp (the section below TOWN_CUT, top to bottom; the kanji map repeats it, the stone
    path meets itself at the seams) and sky.webp (Fuji, once, at the end of the road). The path the
    kanji stand on is traced in frontend/src/kanji/TownMap.jsx in this picture's pixels."""
    os.makedirs(TOWN_OUT, exist_ok=True)
    img = Image.open(os.path.join(SRC, "kanji-town.jpg")).convert("RGB")
    w, h = img.size
    step = (h - TOWN_CUT) // TOWN_TILES
    parts = {"sky": (0, TOWN_CUT)}
    for i in range(TOWN_TILES):
        parts[f"street-{i + 1}"] = (TOWN_CUT + i * step, h if i == TOWN_TILES - 1 else TOWN_CUT + (i + 1) * step)
    for name, (y0, y1) in parts.items():
        out = os.path.join(TOWN_OUT, f"{name}.webp")
        img.crop((0, y0, w, y1)).save(out, quality=q, method=6)
        print(name, f"{y1 - y0}px", f"{os.path.getsize(out) // 1024}KB")


# The kanji town's cat (art/ui/cat-lantern-sit.webp: 8 frames, walking away for 4, then sitting and facing
# us). The strip takes 4 frames: name -> (sheet, first frame).
TOWN_CATS = {"sit": ("cat-lantern-sit", 4)}


def town_cats(px=200, pad=0.04):
    """The 4 chosen frames of each sheet in one row (src/assets/sprites/<name>.webp, for CatSprite). The
    square is cut so its bottom edge is the cat's feet (the shadow under them), the same in every frame:
    the map stands the cat by that edge on the road."""
    for name, (sheet, first) in TOWN_CATS.items():
        img = Image.open(os.path.join(SRC, sheet + ".webp")).convert("RGBA")
        boxes, cw, h = _cells(img, sheet, 8)
        boxes = boxes[first:first + 4]
        a = np.asarray(img)[:, :, 3] > 8
        cells = [a[y0:y1, x0:x1] for x0, y0, x1, y1 in boxes]
        ys = np.where(np.any([c.any(axis=1) for c in cells], axis=0))[0]
        xs = np.where(np.any([c.any(axis=0) for c in cells], axis=0))[0]
        side = int(max(ys[-1] - ys[0], xs[-1] - xs[0]) * (1 + pad))
        cx = (xs[0] + xs[-1]) // 2
        x0, y0 = cx - side // 2, ys[-1] + 1 - side        # bottom edge = the lowest pixel (the feet)
        strip = Image.new("RGBA", (px * 4, px), (0, 0, 0, 0))
        for i, box in enumerate(boxes):
            f = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            f.paste(img.crop(box), (-x0, -y0))
            strip.paste(f.resize((px, px), Image.LANCZOS), (i * px, 0))
        out = os.path.join(SPRITE_OUT, f"{name}.webp")
        strip.save(out, quality=72, alpha_quality=85, method=6)
        print(name, f"{os.path.getsize(out) // 1024}KB")


def manga_backgrounds(w=720, q=60):
    """Black-and-white places from the kanji town, for the grammar lessons' manga panels (Manga.jsx)"""
    from PIL import ImageOps
    town = Image.open(os.path.join(SRC, "kanji-town.jpg")).convert("RGB")
    out = os.path.join(ROOT, "frontend", "src", "assets", "manga")
    os.makedirs(out, exist_ok=True)
    places = {"street": (0, 2560, 1024, 3060), "stall": (650, 3230, 1024, 3720), "park": (0, 2330, 600, 2830),
              "station": (300, 1700, 1024, 2220), "bridge": (200, 1290, 924, 1790), "gate": (180, 3640, 860, 4096),
              "temple": (380, 430, 1024, 1000)}
    for name, box in places.items():
        img = ImageOps.autocontrast(ImageOps.grayscale(town.crop(box)), cutoff=1)
        img = img.point([min(255, int((v / 255) ** 0.62 * 255)) for v in range(256)])
        img.thumbnail((w, w))
        img.save(os.path.join(out, f"{name}.webp"), quality=q, method=6)


def main():
    if sys.argv[1:] == ["town"]:            # python tools/cut_art.py town: only the kanji town and its cat
        town_tiles()
        return town_cats()
    os.makedirs(UI_OUT, exist_ok=True)
    for sheet, (r, c, names) in ROUND.items():
        round_sheet(sheet, r, c, names)
    for sheet, (r, c, names, size) in LOOSE.items():
        loose_sheet(sheet, r, c, names, size)
    loader_strip()
    sprite_strips()
    app_icon()
    stickers()
    share_card()
    town_tiles()
    town_cats()
    manga_backgrounds()
    print(sum(len(v[2]) for v in ROUND.values()) + sum(len(v[2]) for v in LOOSE.values()), "pictures + app icon")


if __name__ == "__main__":
    main()
