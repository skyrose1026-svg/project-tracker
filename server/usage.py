import os
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, time
from pathlib import Path
from zoneinfo import ZoneInfo

DB = Path.home() / ".project-tracker" / "usage.sqlite3"
# Conservative allowance for one bounded UTF-8 prompt, framing and output.
BUDGET = 8192


def settings():
    env = os.environ
    limit = int(env.get("AI_DAILY_LIMIT", "10"))
    thresholds = sorted(set(map(int, env.get("AI_REMINDERS", "75,90").split(","))) | {100})
    if not 1 <= limit <= 10 or thresholds[0] < 1 or thresholds[-1] > 100:
        raise ValueError()
    if env.get("AI_ENABLED") != "1":
        return limit, thresholds, "AI is turned off on this server."
    if not env.get("GEMINI_API_KEY", "").strip():
        return limit, thresholds, "The server has no Gemini key configured."
    verified = env.get("AI_FREE_TIER_CONFIRMED") == "1"
    daily, rpm, tpm = (int(env.get("AI_FREE_" + k, "0")) for k in ("RPD","RPM","TPM"))
    tokens = int(env.get("AI_FREE_TPD", str(BUDGET * limit)))
    if not verified or min(daily, rpm) < 1 or min(tpm, tokens) < BUDGET:
        return limit, thresholds, "Free plan and sufficient quotas must be verified on the server."
    return min(limit, daily, tokens // BUDGET), thresholds, ""


def usage(operation="status", now=None, period=None):
    limit, thresholds, disabled = settings()
    zone = ZoneInfo("America/Los_Angeles")
    DB.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS quota (
            id INTEGER PRIMARY KEY CHECK(id=1), reset INTEGER, used INTEGER,
            last REAL, blocked TEXT, reminded INTEGER)""")
        current = datetime.now(zone) if now is None else now.astimezone(zone)
        stamp = current.timestamp()
        reset = int(datetime.combine(current.date()+timedelta(days=1), time.min, zone).timestamp())
        row = db.execute("SELECT reset,used,last,blocked,reminded FROM quota").fetchone()
        old, used, last, blocked, reminded = row or (reset, 0, 0, "", 0)
        if reset < old or stamp < last:
            raise ValueError()
        if reset > old:
            used, reminded = 0, 0
            if blocked == "daily":
                blocked = ""
        if operation == "unknown" or (operation == "daily" and period == reset and blocked != "unknown"):
            blocked = operation
        if (operation == "verified-reset" and blocked == "unknown" and not disabled
                and datetime.fromtimestamp(last, zone).date() < current.date()):
            blocked = ""
        accepted = False
        if (operation == "reserve" and period == reset and not disabled and not blocked
                and used < limit and stamp >= last + 60):
            used += 1
            last = stamp
            accepted = True

        message = disabled
        if blocked == "unknown":
            message = "Provider quota or access is uncertain. Verify the free allowance and reset on the server."
        elif blocked or used >= limit:
            message = ("Provider quota exhausted." if blocked else "Daily limit reached.") + " Wait for the daily reset."
        elif not message and stamp < last + 60:
            message = "One request per minute. Available again at the time below."
        reminders = []
        if operation == "reminders":
            reminders = [t for t in thresholds if reminded < t and used*100 >= t*limit]
            if reminders:
                reminded = max(reminders)
        db.execute("INSERT OR REPLACE INTO quota VALUES(1,?,?,?,?,?)",
                   (reset,used,last,blocked,reminded))
        return dict(used=used, limit=limit, reset=reset, message=message, accepted=accepted,
                    reminders=reminders, available=last+60 if not blocked and used<limit and not disabled else 0,
                    state="Limit reached" if blocked or used>=limit else
                          "Unavailable" if message else "Ready")


if __name__ == "__main__":
    # Local maintenance only. No HTTP route exposes this operation.
    if input("Verified a new provider period, free access and current quotas? Type VERIFIED: ") == "VERIFIED":
        status = usage("verified-reset")
        print(status["state"], status["message"])
