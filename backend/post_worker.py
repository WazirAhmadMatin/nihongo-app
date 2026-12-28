"""The channel's posts at the exact minute.

Vercel's free plan runs a cron at any minute of its hour, so a cron can't post on time by itself.
Instead a cron in the hour before a slot (/channel-posts/run) leaves a message in a Vercel Queue that
is delivered when the slot begins, and Vercel then calls post_due() here, in a private function of its
own (pyproject.toml). The later crons and the reminder run stay as the safety net: channel_posts.run
posts a slot only once, whoever comes first.
"""
import asyncio
import datetime as dt
import logging
import os
from typing import Any

from vercel.queue import DuplicateIdempotencyKeyError, QueueClient, subscribe

logging.getLogger("httpx").setLevel(logging.WARNING)     # its INFO lines hold the bot's token (bot.py does the same)

# Vercel imports this file while it builds, to find post_due: the app's own modules, which open the
# database, are imported only when they are needed.
TOPIC = "channel-post"
KEEP = 3 * 3600                     # seconds a message lives after its slot: longer than channel_posts.LATE


async def book(token: str | None, now: dt.datetime | None = None) -> str | None:
    """Leave a message for the next slot if it begins within the hour; returns the slot's key."""
    import channel_posts
    now = now or dt.datetime.now(dt.timezone.utc)
    slot = channel_posts.next_slot(now)
    if not channel_posts.target() or not slot or channel_posts.paused(slot[1]):
        return None
    key, at = slot
    wait = (at - now).total_seconds()
    try:
        await QueueClient(token=token).send(TOPIC, {"slot": key, "at": at.timestamp()}, delay=int(wait) + 1,
                                            retention=int(wait) + KEEP, idempotency_key=f"chanpost-{at:%Y%m%d%H}")
    except DuplicateIdempotencyKeyError:
        pass                                         # an earlier run booked it
    return key


@subscribe(topic=TOPIC, retry_after=60, max_attempts=5)
async def post_due(message: dict[str, Any]) -> None:
    early = message["at"] - dt.datetime.now(dt.timezone.utc).timestamp()
    if early > 0:                                    # delivered a moment before the slot
        await asyncio.sleep(min(early + 0.5, 60))
    from telegram import Bot
    import alerts
    import channel_posts
    try:
        async with Bot(os.environ["BOT_TOKEN"]) as bot:
            await channel_posts.run(bot)
    except Exception as e:
        alerts.report("channel post", e, detail="is the bot an admin of the channel, allowed to post?")
        raise                                        # the queue tries again in a minute
