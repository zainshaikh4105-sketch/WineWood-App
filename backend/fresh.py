"""Notice when the files of this API change, for example after git pull, so an old version never keeps running."""
import asyncio
from pathlib import Path

ROOT = Path(__file__).parent
# Raise this together with API in src/lib/setup.ts whenever the interface needs something new from the API.
VERSION = 7
AGAIN = 75  # start.cmd starts the API again when it ends with this code.
busy = 0


def stamp():
    return {f.name: (f.stat().st_mtime_ns, f.stat().st_size)
            for f in [*ROOT.glob("*.py"), ROOT / "requirements.txt", ROOT / "requirements.lock"] if f.is_file() and f.name != "test_api.py"}


STARTED = stamp()


async def watch(end, pause=1.5):
    """End once the new files have settled and nothing is being made."""
    seen = STARTED
    while True:
        await asyncio.sleep(pause)
        try:
            now = stamp()
        except OSError:
            continue  # A file is being replaced right now.
        if now != STARTED and now == seen and not busy:
            print("WineWood was updated. Starting the API again.", flush=True)
            return end(AGAIN)
        seen = now
