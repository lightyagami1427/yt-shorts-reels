#!/usr/bin/env python3
"""
Part 6: Episode Buffer Manager.
Ensures at least 2 finished, QA-passed episodes are always ready/scheduled ahead
of the next 5:00 PM / 8:00 PM US Eastern publish slots.

Usage:
  python engine/tools/buffer.py status
  python engine/tools/buffer.py status --target 2
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
EPISODES_DIR = REPO_ROOT / "episodes"
HISTORY_PATH = EPISODES_DIR / "history.json"
DEFAULT_BUFFER_TARGET = 2

sys.path.insert(0, str(Path(__file__).resolve().parent))
import youtube_upload as yt  # noqa: E402


def parse_utc_iso(ts: str | None) -> dt.datetime | None:
    if not ts:
        return None
    try:
        return dt.datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return None


def is_episode_finished(ep_dir: Path) -> bool:
    """True when an episode has a rendered MP4, contact sheet, and valid script + storyboard/shotlist."""
    if not ep_dir.is_dir():
        return False
    has_plan = (ep_dir / "storyboard.json").exists() or (ep_dir / "shotlist.json").exists()
    if not (ep_dir / "script.json").exists() or not has_plan:
        return False
    if not (ep_dir / "review" / "all.jpg").exists():
        return False
    renders = ep_dir / "renders"
    mp4 = renders / f"{ep_dir.name}.mp4"
    return mp4.exists() and mp4.stat().st_size > 100_000


def get_buffer_status(
    now_utc: dt.datetime | None = None,
    target: int = DEFAULT_BUFFER_TARGET,
    episodes_dir: Path = EPISODES_DIR,
    history_path: Path = HISTORY_PATH,
) -> dict:
    """Compute how many finished episodes are buffered ahead and how many more are needed."""
    if now_utc is None:
        now_utc = dt.datetime.now(dt.timezone.utc)
    elif now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=dt.timezone.utc)

    history = {}
    if history_path.exists():
        try:
            raw = json.loads(history_path.read_text(encoding="utf-8"))
            for ep in raw.get("episodes", []):
                if ep.get("slug"):
                    history[ep["slug"]] = ep
        except Exception:
            pass

    ready_ahead: list[dict] = []
    booked_slots: set[str] = set()

    # 1. Check scheduled episodes in history.json whose publishAt is still in the future
    for slug, meta in history.items():
        pa = meta.get("publishAt")
        pa_dt = parse_utc_iso(pa)
        if pa_dt and pa_dt > now_utc:
            booked_slots.add(pa)
            ready_ahead.append({
                "slug": slug,
                "state": "scheduled",
                "publishAt": pa,
                "title": meta.get("title", slug),
            })

    # 2. Check locally finished episodes marked ready (not yet published or past-scheduled)
    scheduled_slugs = {e["slug"] for e in ready_ahead}
    if episodes_dir.exists():
        for ep_dir in sorted(episodes_dir.iterdir()):
            slug = ep_dir.name
            if slug in scheduled_slugs or not is_episode_finished(ep_dir):
                continue
            hist = history.get(slug, {})
            if hist.get("status") in ("published", "uploaded"):
                continue
            # Check if QA failed explicitly
            qa_path = ep_dir / "data" / "qa-report.json"
            if qa_path.exists():
                try:
                    qa = json.loads(qa_path.read_text(encoding="utf-8"))
                    if qa.get("passed") is False:
                        continue
                except Exception:
                    pass
            # Only count episodes that have a passed pipeline report or ready marker
            rep_path = ep_dir / "data" / "pipeline-report.json"
            if rep_path.exists():
                try:
                    rep = json.loads(rep_path.read_text(encoding="utf-8"))
                    if rep.get("status") == "ok":
                        ready_ahead.append({
                            "slug": slug,
                            "state": "ready_local",
                            "publishAt": None,
                            "title": rep.get("title", slug),
                        })
                except Exception:
                    pass

    ready_count = len(ready_ahead)
    needed = max(0, target - ready_count)

    # Preview next N available US Eastern publish slots
    next_slots = []
    temp_booked = set(booked_slots)
    for _ in range(max(needed, 2)):
        utc_iso, et_label = yt.next_publish_slot(now_utc=now_utc, booked_utc=temp_booked)
        temp_booked.add(utc_iso)
        next_slots.append({"utc": utc_iso, "et": et_label})

    return {
        "target": target,
        "readyCount": ready_count,
        "needed": needed,
        "bufferHealthy": ready_count >= target,
        "readyEpisodes": ready_ahead,
        "nextSlots": next_slots,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check 2-episode publish buffer")
    parser.add_argument("action", choices=["status"], default="status", nargs="?")
    parser.add_argument("--target", type=int, default=DEFAULT_BUFFER_TARGET)
    args = parser.parse_args(argv)

    status = get_buffer_status(target=args.target)
    print(json.dumps(status, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
