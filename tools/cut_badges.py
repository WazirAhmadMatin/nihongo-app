"""
Cut the badge pictures out of the Nano Banana sheets in art/badges (batch-01 … batch-13.jpg):
each sheet is 4 × 2 round pictures (batch-13 is one, the Legend), in the order of BATCHES below.
Each circle is found, cut to a round picture with a transparent outside, and saved as
frontend/src/badges/art/<badge id>.webp. Run after changing a sheet:  python tools/cut_badges.py
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, "art", "badges"), os.path.join(ROOT, "frontend", "src", "badges", "art")
PX = 320

BATCHES = [
    "warm_paws one_week monthly_master hundred_days year_cat first_step night_owl early_bird",
    "iron_paws phoenix_cat dragon_cat never_give_up sharp_whiskers perfect_pounce clean_paws unbroken_thread",
    "comeback_cat quick_kitten cheetah_cub cheetah lightning_cheetah inbox_zero clean_week long_memory",
    "elephant_cat old_friend grad_n5 grad_n4 grad_n3 grad_n2 grad_n1 calm_under_fire",
    "four_seasons kanji_hunter topic_explorer topic_master foodie_cat traveller_cat curious_cat goal_setter",
    "countdown_cat exam_ready word_collector ninja_cat samurai_cat scholar_cat phoenix_master shadow_cat",
    "sensei_cat festival_cat trickster_cat night_king lucky_charm new_year_cat sakura_season summer_festival",
    "tsukimi_cat weekend_warrior jlpt_day butterfingers lucky_cat dj_cat night_marathon comeback_kid",
    "midnight_cat lunch_break friday_13 cat_day birthday_cat lucky_seven same_again zero_hero",
    "phoenix_quiz photo_finish lightning_paws overthinker hat_trick marathon_cat cat_lover crazy_cat_lover",
    "silent_study panic_lover pet_the_cat annoyed_cat detective night_mode explorer analyst",
    "rewind same_mistake nemesis quitter_not sleepy_brain regular habit_cat first_anniversary",
    "maneki_legend",
]


def circles(img: Image.Image, n: int):
    """The n round pictures on a white sheet: (cx, cy, r), top row first, left to right."""
    a = np.asarray(img.convert("RGB")).astype(int)
    ink = (255 * 3 - a.sum(2)) > 30                       # not (nearly) white
    ink = ndimage.binary_closing(ink, iterations=6)
    ink = ndimage.binary_fill_holes(ink)
    lab, k = ndimage.label(ink)
    sizes = ndimage.sum(ink, lab, range(1, k + 1))
    keep = np.argsort(sizes)[::-1][:n] + 1
    out = []
    for i in keep:
        ys, xs = np.nonzero(lab == i)
        area = len(xs)
        cx, cy = xs.mean(), ys.mean()
        r = np.sqrt(area / np.pi)                         # radius from the area: robust to bits sticking out
        out.append((cx, cy, r))
    rows = sorted(out, key=lambda c: c[1])
    if n == 8:
        rows = sorted(rows[:4], key=lambda c: c[0]) + sorted(rows[4:], key=lambda c: c[0])
    return rows


def main():
    os.makedirs(OUT, exist_ok=True)
    seen = set()
    for b, line in enumerate(BATCHES, 1):
        ids = line.split()
        img = Image.open(os.path.join(SRC, f"batch-{b:02d}.jpg")).convert("RGB")
        found = circles(img, len(ids))
        rs = [c[2] for c in found]
        assert len(found) == len(ids) and max(rs) / min(rs) < 1.08, (b, rs)
        for bid, (cx, cy, r) in zip(ids, found):
            assert bid not in seen, bid
            seen.add(bid)
            r *= 0.985                                    # trim the soft (jpeg) edge
            box = (int(cx - r), int(cy - r), int(cx + r), int(cy + r))
            crop = img.crop(box).resize((PX, PX), Image.LANCZOS).convert("RGBA")
            m = Image.new("L", (PX * 4, PX * 4), 0)
            ImageDraw.Draw(m).ellipse((0, 0, PX * 4 - 1, PX * 4 - 1), fill=255)
            crop.putalpha(m.resize((PX, PX), Image.LANCZOS))
            crop.save(os.path.join(OUT, f"{bid}.webp"), quality=82, method=6)
    print(len(seen), "badges")


if __name__ == "__main__":
    main()
