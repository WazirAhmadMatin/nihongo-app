"""How long this server took to wake up: a free server sleeps after a quiet period, and the next visitor waits
while it starts. GET /health shows the steps, in ms since the process began. Imported first, so it uses little."""
import os
import sys
import time

marks: dict[str, int] = {}


def _began() -> float:
    """When the process began (Linux), else now"""
    try:
        with open("/proc/self/stat") as f:
            ticks = int(f.read().rsplit(")", 1)[1].split()[19])
        with open("/proc/uptime") as f:
            up = float(f.read().split()[0])
        return time.time() - (up - ticks / os.sysconf("SC_CLK_TCK"))
    except (OSError, ValueError, IndexError):
        return time.time()


BEGAN = _began()


def mark(step: str) -> None:
    marks.setdefault(step, round(1000 * (time.time() - BEGAN)))


def report() -> dict:
    # packages_added: Vercel installs the packages at every start when the app is too big (225 MB), which takes seconds
    return {**marks, "packages_added": any("_vc_deps" in p for p in sys.path)}


mark("our_code")
