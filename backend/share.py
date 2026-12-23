"""Share card: a picture of your progress that the bot sends to your own chat, ready to forward.

render_progress()  1080×1350: words you know, your streak, and the cat (the channel's sticker look).
send_progress()    the bot sends it to the user's chat with a caption and the bot's link.
The picture has numbers, Japanese and short English only (no Persian shaping needed);
the caption is in the user's language.
"""
import io
import json
import os
import urllib.request
import uuid

from PIL import Image

import postcard as pc

CAPTION = {
    "en": "I'm learning Japanese with @{bot}: {words} words so far, {days}-day streak. Learn with me: https://t.me/{bot}",
    "fa": "دارم با @{bot} ژاپنی یاد می‌گیرم: تا حالا {words} کلمه یاد گرفته‌ام و {days} روز پشت سر هم تمرین کرده‌ام. تو هم با من یاد بگیر: https://t.me/{bot}",
}


def render_progress(words: int, days: int, theme: str = "day") -> bytes:
    t = pc.THEMES[theme]
    img = Image.new("RGB", (pc.W, pc.H), t["bg"])
    d = pc.ImageDraw.Draw(img)
    for (cx, cy, r), c in zip(((120, 140, 210), (980, 260, 170), (960, 1240, 240), (90, 1200, 150)), t["blobs"]):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=c)
    ink = pc.INK if theme == "day" else "#eef2f5"
    d.text((pc.W // 2, 150), "にほんご", font=pc._jp(64), fill=t["head"], anchor="mm")
    box = (110, 240, pc.W - 110, 860)
    pc._sticker_box(d, box, 56, "#ffffff" if theme == "day" else "#1d2229")
    d.text((pc.W // 2, 470), f"{words}", font=pc._en(260, "SemiBold"), fill=pc.ACCENT, anchor="mm")
    d.text((pc.W // 2, 660), "ことばをおぼえた！", font=pc._jp(72), fill=ink, anchor="mm")
    d.text((pc.W // 2, 765), "Japanese words learned", font=pc._en(48), fill=pc.HINT, anchor="mm")
    chip = f"{days} 日れんぞく · {days}-day streak" if days else "1日目 · day one"
    f = pc._jp(44)
    tw = pc._w(d, chip, f)
    d.rounded_rectangle(((pc.W - tw) // 2 - 30, 905, (pc.W + tw) // 2 + 30, 985), 40, fill=pc.SUN_SOFT, outline=pc.INK, width=4)
    d.text((pc.W // 2, 945), chip, font=f, fill=pc.INK, anchor="mm")
    try:
        cat = Image.open(os.path.join(pc.STICKERS, "yatta.png")).convert("RGBA")
        cat.thumbnail((300, 300))
        img.paste(cat, ((pc.W - cat.width) // 2, 1010), cat)
    except OSError:
        pass
    out = io.BytesIO()
    img.save(out, "PNG")
    return out.getvalue()


def caption(lang: str, bot: str, words: int, days: int) -> str:
    return CAPTION.get(lang, CAPTION["en"]).format(bot=bot, words=words, days=max(days, 1))


def send_photo(chat_id: int, png: bytes, text: str) -> bool:
    return _send("sendPhoto", "photo", chat_id, png, text, "progress.png", "image/png")


def send_file(chat_id: int, data: bytes, text: str, name: str, mime: str = "application/pdf") -> bool:
    return _send("sendDocument", "document", chat_id, data, text, name, mime)


def _send(method: str, field: str, chat_id: int, data: bytes, text: str, name: str, mime: str) -> bool:
    """A Telegram file message with a multipart body (no extra libraries)."""
    token = os.environ.get("BOT_TOKEN")
    if not token:
        return False
    b = uuid.uuid4().hex
    parts = []
    for k, v in (("chat_id", str(chat_id)), ("caption", text)):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{field}"; filename="{name}"\r\n'
                 f'Content-Type: {mime}\r\n\r\n'.encode() + data + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/{method}", data=b"".join(parts),
                                 headers={"Content-Type": f"multipart/form-data; boundary={b}"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return bool(json.loads(r.read()).get("ok"))
