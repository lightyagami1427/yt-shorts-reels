#!/usr/bin/env python3
"""
Part 6: Reliable Episode Pipeline Runner (Auto-Retry + QA Gate + Telegram Alerts).

Runs every episode stage in order:
  1. story_critic      - validate 60-90s 9-beat script & critic scores
  2. validate_shotlist - validate shotlist schema, word sync, <= 3s/shot
  3. audio_mix         - compose FluidSynth MIDI + SFX + -14 LUFS master
  4. visual_check      - headless Chrome full-timeline check (zero JS errors)
  5. contact_sheet     - generate review/all.jpg contact sheet
  6. render_video      - render 1080x1920 30fps MP4 (optional --skip-render if fresh)
  7. qa_gate           - verify outputs & QA bounds; blocks upload on failure
  8. youtube_upload    - direct YouTube Data API v3 scheduled upload (PRIVATE + publishAt)

Guarantees:
- Retries any failed stage ONCE automatically (max 2 attempts per stage).
- NEVER uploads a video that failed QA or any prior stage.
- Sends a Telegram alert after every run (success with contact sheet, or failure with stage + reason).

Usage:
  python engine/tools/run_pipeline.py episodes/test-vault-heist-60s --dry-run
  python engine/tools/run_pipeline.py episodes/test-vault-heist-60s --slot 17
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Callable

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import telegram_notify as tg  # noqa: E402
import youtube_upload as yt  # noqa: E402


def resolve_ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def run_cmd(cmd: list[str], env: dict[str, str]) -> tuple[bool, str]:
    proc = subprocess.run(
        cmd,
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    out = (proc.stdout or "").strip()
    err = (proc.stderr or "").strip()
    combined = "\n".join(x for x in (out, err) if x)
    if proc.returncode == 0:
        return True, combined
    # Return concise reason (last non-empty lines)
    tail = "\n".join(combined.splitlines()[-6:]) if combined else f"exit code {proc.returncode}"
    return False, tail


def get_episode_duration(ep_dir: Path) -> float:
    audio_rep = ep_dir / "data" / "audio-report.json"
    if audio_rep.exists():
        rep = json.loads(audio_rep.read_text(encoding="utf-8"))
        for k in ("duration", "durationSec", "duration_s"):
            if isinstance(rep.get(k), (int, float)):
                return float(rep[k])
    lines_path = ep_dir / "data" / "lines.json"
    script_path = ep_dir / "script.json"
    if lines_path.exists():
        raw = json.loads(lines_path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            if isinstance(raw.get("duration"), (int, float)):
                return float(raw["duration"])
            lines = raw.get("lines") or []
        else:
            lines = raw
        outro = 0.9
        if script_path.exists():
            outro = float(json.loads(script_path.read_text(encoding="utf-8")).get("outro", 0.9))
        if lines:
            return float(lines[-1]["e"]) + outro
    return 0.0


def basic_qa_check(ep_dir: Path) -> tuple[bool, str]:
    """
    Baseline QA gate (expanded further in Part 7).
    Blocks upload if any core artifact is missing, duration is out of range,
    or explicit qa-report.json failed.
    """
    errors: list[str] = []
    mp4 = ep_dir / "renders" / f"{ep_dir.name}.mp4"
    sheet = ep_dir / "review" / "all.jpg"
    audio_rep = ep_dir / "data" / "audio-report.json"
    qa_rep = ep_dir / "data" / "qa-report.json"

    if not mp4.exists() or mp4.stat().st_size < 100_000:
        errors.append(f"Rendered MP4 missing or too small: {mp4.name}")
    if not sheet.exists() or sheet.stat().st_size < 10_000:
        errors.append("Contact sheet review/all.jpg missing or invalid")
    if audio_rep.exists():
        rep = json.loads(audio_rep.read_text(encoding="utf-8"))
        lufs = rep.get("lufs")
        peak = rep.get("peakDb")
        if lufs is not None and not (-16.0 <= lufs <= -12.5):
            errors.append(f"Audio loudness out of range ({lufs:.2f} LUFS)")
        if peak is not None and peak > -0.9:
            errors.append(f"Audio true peak too hot ({peak:.2f} dBTP)")
    if qa_rep.exists():
        qa = json.loads(qa_rep.read_text(encoding="utf-8"))
        if qa.get("passed") is False:
            errors.append("External qa-report.json marked passed=false")

    align_rep = ep_dir / "data" / "alignment-report.json"
    if align_rep.exists():
        ar = json.loads(align_rep.read_text(encoding="utf-8"))
        if ar.get("passed") is False or float(ar.get("passRate", 0)) < 0.95:
            errors.append(f"Narration-visual alignment below 95% ({ar.get('passRate', 0)*100:.1f}%)")

    dur = get_episode_duration(ep_dir)
    if not (60.0 <= dur <= 90.0):
        errors.append(f"Duration {dur:.2f}s outside 60-90s target")
    sl_path = ep_dir / "shotlist.json"
    if sl_path.exists():
        sl = json.loads(sl_path.read_text(encoding="utf-8"))
        shots = sl.get("shots") or []
        if not (30 <= len(shots) <= 45):
            errors.append(f"Shot count {len(shots)} outside 30-45 target")

    if errors:
        return False, "; ".join(errors)
    return True, "QA GATE OK"


def execute_stages_with_retry(
    stages: list[tuple[str, Callable[[], tuple[bool, str]]]],
    max_retries: int = 1,
) -> dict:
    """
    Execute ordered (stage_name, fn) tuples.
    Retries any failed stage up to `max_retries` times (default: 1 retry = 2 attempts).
    Stops immediately on the first stage that still fails after retry.
    """
    history: list[dict] = []
    for name, fn in stages:
        attempts = 0
        ok = False
        detail = ""
        while attempts <= max_retries:
            attempts += 1
            try:
                ok, detail = fn()
            except Exception as exc:
                ok, detail = False, f"{type(exc).__name__}: {exc}"
            if ok:
                break
        history.append({"stage": name, "ok": ok, "attempts": attempts, "detail": detail[:400]})
        if not ok:
            return {
                "status": "failed",
                "failedStage": name,
                "reason": detail[:400],
                "stages": history,
            }
    return {"status": "ok", "failedStage": None, "reason": None, "stages": history}


def run_episode_pipeline(
    ep_dir: Path,
    dry_run: bool = False,
    skip_render: bool = False,
    slot: int | None = None,
) -> dict:
    ep_dir = ep_dir.resolve()
    rel_ep = str(ep_dir)
    env = os.environ.copy()
    env["FFMPEG"] = resolve_ffmpeg()

    mp4_rel = f"renders/{ep_dir.name}.mp4"
    upload_cmd = [sys.executable, "engine/tools/youtube_upload.py", rel_ep]
    if dry_run:
        upload_cmd.append("--dry-run")
    if slot in (17, 20):
        upload_cmd.extend(["--slot", str(slot)])

    stages: list[tuple[str, Callable[[], tuple[bool, str]]]] = [
        ("story_critic", lambda: run_cmd(["node", "engine/tools/story-critic.mjs", rel_ep], env)),
        ("validate_shotlist", lambda: run_cmd(["node", "engine/tools/validate.mjs", rel_ep], env)),
        ("export_cues", lambda: run_cmd(["node", "engine/tools/capture.mjs", rel_ep, "cues"], env)),
        ("audio_mix", lambda: run_cmd([sys.executable, "engine/tools/mix.py", rel_ep], env)),
        ("visual_check", lambda: run_cmd(["node", "engine/tools/capture.mjs", rel_ep, "check"], env)),
        ("contact_sheet", lambda: run_cmd(["node", "engine/tools/capture.mjs", rel_ep, "sheet", "review/all.jpg", "1.0", "8"], env)),
    ]
    if (ep_dir / "visual-beats.json").exists():
        stages.append(("shot_keyframes", lambda: run_cmd(["node", "engine/tools/capture.mjs", rel_ep, "keyframes", "review/keyframes.jpg", "6"], env)))
        stages.append(("alignment_qa", lambda: run_cmd(["node", "engine/tools/alignment-qa.mjs", rel_ep], env)))
    if not skip_render:
        stages.append(
            ("render_video", lambda: run_cmd(["node", "engine/tools/capture.mjs", rel_ep, "video", mp4_rel], env))
        )
    stages.extend([
        ("qa_gate", lambda: run_cmd([sys.executable, "engine/tools/quality_gate.py", rel_ep], env)),
        ("youtube_upload", lambda: run_cmd(upload_cmd, env)),
    ])

    result = execute_stages_with_retry(stages, max_retries=1)

    # Extract episode metadata for report + Telegram alert
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8")) if (ep_dir / "script.json").exists() else {}
    dur = get_episode_duration(ep_dir)
    title = script.get("title", ep_dir.name)

    pub_file = ep_dir / "data" / ("publish-dryrun.json" if dry_run else "publish.json")
    publish_at = "scheduled"
    url = None
    if pub_file.exists():
        pub = json.loads(pub_file.read_text(encoding="utf-8"))
        publish_at = pub.get("publishAtET") or pub.get("requestBody", {}).get("status", {}).get("publishAt", "scheduled")
        title = pub.get("requestBody", {}).get("snippet", {}).get("title", title)
        url = pub.get("url")

    if result["status"] == "ok":
        alert = tg.send_success(
            title=title,
            duration_s=dur,
            publish_at=publish_at,
            image_path=ep_dir / "review" / "all.jpg",
            url=url,
            dry_run=dry_run,
        )
    else:
        alert = tg.send_failure(
            episode=ep_dir.name,
            stage=result["failedStage"] or "unknown",
            reason=result["reason"] or "Unknown error",
            dry_run=dry_run,
        )

    report = {
        "episode": ep_dir.name,
        "title": title,
        "duration": dur,
        "publishAt": publish_at,
        "dryRun": dry_run,
        "timestampUtc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        **result,
        "telegramAlert": alert,
    }
    rep_path = ep_dir / "data" / "pipeline-report.json"
    rep_path.parent.mkdir(parents=True, exist_ok=True)
    rep_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run full episode pipeline with auto-retry, QA gate, and Telegram alerts")
    parser.add_argument("episode_dir", help="Episode folder (e.g. episodes/test-vault-heist-60s)")
    parser.add_argument("--mode", choices=["auto", "local-ai", "canvas"], default="auto", help="Execution engine mode")
    parser.add_argument("--seed", help="Optional story premise seed (local-ai mode)")
    parser.add_argument("--genre", default="thriller", help="Story genre (local-ai mode)")
    parser.add_argument("--dry-run", action="store_true", help="Dry-run YouTube upload and Telegram alert")
    parser.add_argument("--skip-render", action="store_true", help="Skip MP4 re-render if renders/<slug>.mp4 is already up to date")
    parser.add_argument("--slot", type=int, choices=[17, 20], help="Target US Eastern slot (17 or 20)")
    args = parser.parse_args(argv)

    ep_path = Path(args.episode_dir)
    use_local_ai = args.mode == "local-ai"
    if args.mode == "auto":
        if (ep_path / "storyboard.json").exists() or not (ep_path / "shotlist.json").exists():
            use_local_ai = True

    if use_local_ai:
        if str(REPO_ROOT) not in sys.path:
            sys.path.insert(0, str(REPO_ROOT))
        from engine.local_ai.pipeline import run_full_local_ai_pipeline
        report = run_full_local_ai_pipeline(ep_path)
        print(json.dumps(report, indent=2))
        return 0 if report.get("status") == "ok" else 1

    report = run_episode_pipeline(
        ep_path,
        dry_run=args.dry_run,
        skip_render=args.skip_render,
        slot=args.slot,
    )
    print(json.dumps(report, indent=2))
    return 0 if report["status"] == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
