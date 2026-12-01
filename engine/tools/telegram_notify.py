#!/usr/bin/env python3
"""
Part 6: Telegram Alert Notifier (reads TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID from .env).

- Success alert: title, duration, publish time, and contact sheet image (review/all.jpg)
- Failure alert: failed stage + reason

Usage:
  python engine/tools/telegram_notify.py success --title "..." --duration 67.9 --publish-at "2026-11-30 05:00 PM EST" --image episodes/test-vault-heist-60s/review/all.jpg [--dry-run]
  python engine/tools/telegram_notify.py failure --episode test-vault-heist-60s --stage qa_gate --reason "Shot S12 exceeds 3.0s" [--dry-run]
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ENV_PATH = REPO_ROOT / ".env"


def load_dotenv(env_path: Path = DEFAULT_ENV_PATH) -> dict[str, str]:
    """Lightweight .env reader (never overwrites explicit process env vars)."""
    vals: dict[str, str] = {}
    if not env_path.exists():
        return vals
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k:
            vals[k] = v
    return vals


def get_telegram_config(env_path: Path = DEFAULT_ENV_PATH) -> tuple[str, str]:
    file_vals = load_dotenv(env_path)
    token = os.environ.get("TELEGRAM_BOT_TOKEN") or file_vals.get("TELEGRAM_BOT_TOKEN", "")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID") or file_vals.get("TELEGRAM_CHAT_ID", "")
    return token.strip(), chat_id.strip()


def format_success_caption(
    title: str,
    duration_s: float,
    publish_at: str,
    url: str | None = None,
    dry_run: bool = False,
) -> str:
    badge = " [DRY-RUN]" if dry_run else ""
    lines = [
        f"SHORT READY{badge}",
        f"Title: {title}",
        f"Duration: {duration_s:.1f}s",
        f"Publish time: {publish_at}",
    ]
    if url:
        lines.append(f"URL: {url}")
    return "\n".join(lines)[:1024]


def format_failure_message(episode: str, stage: str, reason: str) -> str:
    return (
        f"PIPELINE FAILED\n"
        f"Episode: {episode}\n"
        f"Stage: {stage}\n"
        f"Reason: {reason}"
    )[:4096]


def _post_json(url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _post_multipart_photo(url: str, fields: dict[str, str], photo_path: Path) -> dict:
    boundary = f"----AntigravityBoundary{uuid.uuid4().hex}"
    body = bytearray()
    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        body.extend(f"{value}\r\n".encode("utf-8"))

    mime = mimetypes.guess_type(photo_path.name)[0] or "image/jpeg"
    body.extend(f"--{boundary}\r\n".encode("utf-8"))
    body.extend(
        f'Content-Disposition: form-data; name="photo"; filename="{photo_path.name}"\r\n'.encode("utf-8")
    )
    body.extend(f"Content-Type: {mime}\r\n\r\n".encode("utf-8"))
    body.extend(photo_path.read_bytes())
    body.extend(f"\r\n--{boundary}--\r\n".encode("utf-8"))

    req = urllib.request.Request(
        url,
        data=bytes(body),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def send_success(
    title: str,
    duration_s: float,
    publish_at: str,
    image_path: Path | None = None,
    url: str | None = None,
    dry_run: bool = False,
    env_path: Path = DEFAULT_ENV_PATH,
) -> dict:
    caption = format_success_caption(title, duration_s, publish_at, url=url, dry_run=dry_run)
    has_image = bool(image_path and image_path.exists())
    method = "sendPhoto" if has_image else "sendMessage"
    payload = {
        "kind": "success",
        "method": method,
        "caption": caption,
        "image": str(image_path) if has_image else None,
        "sent": False,
    }

    token, chat_id = get_telegram_config(env_path)
    if dry_run or not token or not chat_id:
        payload["skippedReason"] = "dry_run" if dry_run else "missing_telegram_env"
        return payload

    api_url = f"https://api.telegram.org/bot{token}/{method}"
    if has_image and image_path is not None:
        resp = _post_multipart_photo(api_url, {"chat_id": chat_id, "caption": caption}, image_path)
    else:
        resp = _post_json(api_url, {"chat_id": chat_id, "text": caption})
    payload["sent"] = bool(resp.get("ok"))
    payload["telegramResponse"] = resp
    return payload


def send_failure(
    episode: str,
    stage: str,
    reason: str,
    dry_run: bool = False,
    env_path: Path = DEFAULT_ENV_PATH,
) -> dict:
    text = format_failure_message(episode, stage, reason)
    payload = {
        "kind": "failure",
        "method": "sendMessage",
        "text": text,
        "stage": stage,
        "reason": reason,
        "sent": False,
    }

    token, chat_id = get_telegram_config(env_path)
    if dry_run or not token or not chat_id:
        payload["skippedReason"] = "dry_run" if dry_run else "missing_telegram_env"
        return payload

    api_url = f"https://api.telegram.org/bot{token}/sendMessage"
    resp = _post_json(api_url, {"chat_id": chat_id, "text": text})
    payload["sent"] = bool(resp.get("ok"))
    payload["telegramResponse"] = resp
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Send Telegram pipeline alerts")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_ok = sub.add_parser("success")
    p_ok.add_argument("--title", required=True)
    p_ok.add_argument("--duration", type=float, required=True)
    p_ok.add_argument("--publish-at", required=True)
    p_ok.add_argument("--image")
    p_ok.add_argument("--url")
    p_ok.add_argument("--dry-run", action="store_true")

    p_fail = sub.add_parser("failure")
    p_fail.add_argument("--episode", required=True)
    p_fail.add_argument("--stage", required=True)
    p_fail.add_argument("--reason", required=True)
    p_fail.add_argument("--dry-run", action="store_true")

    args = parser.parse_args(argv)
    if args.cmd == "success":
        res = send_success(
            title=args.title,
            duration_s=args.duration,
            publish_at=args.publish_at,
            image_path=Path(args.image) if args.image else None,
            url=args.url,
            dry_run=args.dry_run,
        )
    else:
        res = send_failure(
            episode=args.episode,
            stage=args.stage,
            reason=args.reason,
            dry_run=args.dry_run,
        )
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
