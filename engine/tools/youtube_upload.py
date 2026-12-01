#!/usr/bin/env python3
"""
Part 5: Direct YouTube Data API v3 Resumable Uploader (replaces uguu.se + Zapier).

Features:
- Official Google OAuth 2.0 (InstalledAppFlow) with tokens stored OUTSIDE the repo
  at ~/.faceless-shorts/youtube/ (never inside the repository).
- Uploads directly from local MP4 via resumable upload (8 MB chunks + retry).
- Uploads as PRIVATE with status.publishAt set to the next 5:00 PM or 8:00 PM
  US Eastern (America/New_York, DST-aware) slot so YouTube publishes automatically.
- Builds and strictly validates truthful metadata:
  - Curiosity title truthfully matching the story (no misleading clickbait)
  - Description containing #shorts + genre hashtags
  - 10-12 relevant tags
  - categoryId = "1" (Film & Animation)
  - selfDeclaredMadeForKids = False

Usage:
  python engine/tools/youtube_upload.py --auth
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s --dry-run
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s --slot 17
  python engine/tools/youtube_upload.py episodes/test-vault-heist-60s --publish-at 2026-12-01T22:00:00Z
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
from pathlib import Path
from zoneinfo import ZoneInfo

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
CATEGORY_FILM_ANIMATION = "1"
EASTERN_TZ = ZoneInfo("America/New_York")
DEFAULT_SLOTS_ET = (17, 20)  # 5:00 PM and 8:00 PM US Eastern
MIN_LEAD_MINUTES = 15

REPO_ROOT = Path(__file__).resolve().parents[2]
HISTORY_PATH = REPO_ROOT / "episodes" / "history.json"

CLICKBAIT_PATTERNS = [
    r"\b100%\s*real\b",
    r"\bnot\s+clickbait\b",
    r"\byou\s+won'?t\s+believe\b",
    r"\bgone\s+wrong\b",
    r"\bdoctors\s+hate\b",
    r"\bshocking\s+truth\s+they\s+hid\b",
    r"\bwatch\s+till\s+end\s+for\s+free\b",
]

GENRE_TAG_MAP = {
    "heist": ["heist", "heist story", "crime thriller", "bank vault", "con artist"],
    "thriller": ["thriller", "psychological thriller", "suspense", "suspense story", "dark thriller"],
    "mystery": ["mystery", "detective story", "whodunit", "unsolved mystery", "noir mystery"],
    "scifi": ["scifi", "sci fi story", "time loop", "mind bending", "futuristic thriller"],
    "horror": ["horror", "scary story", "creepy animation", "dark story", "horror shorts"],
    "irony": ["dark comedy", "ironic twist", "plot twist", "dark humor", "twist ending"],
    "supernatural": ["supernatural", "paranormal", "ghost story", "eerie story", "occult thriller"],
}

BASE_TAGS = [
    "shorts",
    "animated shorts",
    "2d animation",
    "plot twist",
    "short story",
    "motion comic",
    "noir animation",
    "storytime",
    "twist ending",
    "storyframerz",
]


def get_secrets_dir() -> Path:
    """Return the secure token directory, strictly outside the repository."""
    raw = os.environ.get("YOUTUBE_SECRETS_DIR")
    sec_dir = Path(raw).expanduser().resolve() if raw else (Path.home() / ".faceless-shorts" / "youtube").resolve()
    try:
        sec_dir.relative_to(REPO_ROOT.resolve())
        raise ValueError(
            f"Refusing to store OAuth tokens inside the repository ({sec_dir}). "
            "Use ~/.faceless-shorts/youtube or another path outside the repo."
        )
    except ValueError as exc:
        if "Refusing to store" in str(exc):
            raise
    return sec_dir


def canonical_genre(raw_genre: str) -> str:
    g = (raw_genre or "thriller").lower()
    if "comedy" in g or "irony" in g or "dark_comedy" in g:
        return "irony"
    if "crime" in g or "heist" in g:
        return "heist"
    for key in ("heist", "scifi", "mystery", "horror", "irony", "supernatural", "thriller"):
        if key in g or (key == "scifi" and ("sci-fi" in g or "time" in g)):
            return key
    return "thriller"


def load_booked_slots(history_path: Path = HISTORY_PATH) -> set[str]:
    """Return UTC ISO-8601 publishAt timestamps already booked in episodes/history.json."""
    if not history_path.exists():
        return set()
    try:
        data = json.loads(history_path.read_text(encoding="utf-8"))
    except Exception:
        return set()
    booked = set()
    for ep in data.get("episodes", []):
        pa = ep.get("publishAt")
        if pa:
            booked.add(pa)
    return booked


def next_publish_slot(
    now_utc: dt.datetime | None = None,
    slot_hour_et: int | None = None,
    booked_utc: set[str] | None = None,
) -> tuple[str, str]:
    """
    Compute the next available 5:00 PM or 8:00 PM US Eastern publishAt slot.
    Returns (utc_iso_z, human_et_label).
    """
    if now_utc is None:
        now_utc = dt.datetime.now(dt.timezone.utc)
    elif now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=dt.timezone.utc)

    booked = booked_utc if booked_utc is not None else load_booked_slots()
    slots = (slot_hour_et,) if slot_hour_et in (17, 20) else DEFAULT_SLOTS_ET
    min_utc = now_utc + dt.timedelta(minutes=MIN_LEAD_MINUTES)
    now_et = now_utc.astimezone(EASTERN_TZ)

    for day_offset in range(0, 30):
        day_date = (now_et + dt.timedelta(days=day_offset)).date()
        for hour in sorted(slots):
            cand_et = dt.datetime(day_date.year, day_date.month, day_date.day, hour, 0, 0, tzinfo=EASTERN_TZ)
            cand_utc = cand_et.astimezone(dt.timezone.utc)
            utc_iso = cand_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
            if cand_utc >= min_utc and utc_iso not in booked:
                label = cand_et.strftime("%Y-%m-%d %I:%M %p %Z")
                return utc_iso, label

    raise RuntimeError("Could not find an available publish slot within 30 days.")


def build_metadata(
    script: dict,
    publish_at_utc: str,
    override_title: str | None = None,
) -> dict:
    """Build YouTube Data API v3 insert body from script.json."""
    pub = script.get("publish") or {}
    meta = script.get("storyMeta") or {}
    genre_key = canonical_genre(meta.get("genre") or script.get("genre") or "thriller")
    raw_title = (override_title or pub.get("title") or script.get("title") or "Untitled Story").strip()
    if "#shorts" not in raw_title.lower():
        if len(raw_title) + 8 <= 100:
            title = f"{raw_title} #shorts"
        else:
            title = raw_title[:92].rstrip() + " #shorts"
    else:
        title = raw_title[:100].strip()

    first_line = ""
    lines = script.get("lines") or []
    if lines:
        first_line = (lines[0].get("text") or "").strip()
    premise = (script.get("premise") or first_line).strip()

    # Build description with #shorts + genre tags
    genre_hashtags = {
        "heist": "#heist #thriller #animation #shorts",
        "thriller": "#thriller #suspense #animation #shorts",
        "mystery": "#mystery #noir #animation #shorts",
        "scifi": "#scifi #mindbender #animation #shorts",
        "horror": "#horror #thriller #animation #shorts",
        "irony": "#plottwist #darkcomedy #animation #shorts",
        "supernatural": "#supernatural #mystery #animation #shorts",
    }[genre_key]

    custom_desc = (pub.get("description") or "").strip()
    channel_handle = os.environ.get("CHANNEL_HANDLE", "@storyframerz").strip() or "@storyframerz"
    if custom_desc:
        desc = custom_desc
        if "#shorts" not in desc.lower():
            desc += f"\n\n{genre_hashtags}"
    else:
        extra = " #storytime #2danimation" if "#plottwist" in genre_hashtags else " #plottwist #storytime #2danimation"
        desc = (
            f"{first_line}\n\n"
            f"Did you catch the twist before the last 3 seconds? Drop your guess in the comments!\n"
            f"Subscribe to {channel_handle} for 2 brand-new 2D animated twist stories every single day.\n\n"
            f"{genre_hashtags}{extra}"
        )

    # Assemble 10-12 truthful, deduplicated tags
    custom_tags = [str(t).strip().lower() for t in (pub.get("tags") or []) if str(t).strip()]
    pool = custom_tags + GENRE_TAG_MAP.get(genre_key, []) + BASE_TAGS
    tags: list[str] = []
    seen: set[str] = set()
    for tag in pool:
        clean = re.sub(r"\s+", " ", tag.lstrip("#")).strip()
        if clean and clean not in seen:
            seen.add(clean)
            tags.append(clean)
        if len(tags) == 12:
            break

    return {
        "snippet": {
            "title": title,
            "description": desc,
            "tags": tags,
            "categoryId": CATEGORY_FILM_ANIMATION,
            "defaultLanguage": "en",
            "defaultAudioLanguage": "en",
        },
        "status": {
            "privacyStatus": "private",
            "publishAt": publish_at_utc,
            "selfDeclaredMadeForKids": False,
            "embeddable": True,
        },
    }


def validate_metadata(body: dict, script: dict | None = None) -> list[str]:
    """Return a list of validation errors (empty list = valid)."""
    errors: list[str] = []
    snip = body.get("snippet") or {}
    stat = body.get("status") or {}

    title = snip.get("title", "")
    if not title or len(title) < 8:
        errors.append("Title is too short (min 8 chars).")
    if len(title) > 100:
        errors.append(f"Title exceeds 100 chars ({len(title)}).")
    for pat in CLICKBAIT_PATTERNS:
        if re.search(pat, title, re.IGNORECASE):
            errors.append(f"Title contains disallowed misleading clickbait phrase matching /{pat}/.")

    desc = snip.get("description", "")
    if "#shorts" not in desc.lower():
        errors.append("Description must include #shorts.")
    if script:
        meta = script.get("storyMeta") or {}
        genre_key = canonical_genre(meta.get("genre") or script.get("genre") or "thriller")
        if f"#{genre_key}" not in desc.lower() and "#plottwist" not in desc.lower():
            errors.append(f"Description must include genre hashtag (#{genre_key}).")

    tags = snip.get("tags") or []
    if not (10 <= len(tags) <= 12):
        errors.append(f"Expected 10-12 tags, got {len(tags)}.")
    if sum(len(t) for t in tags) > 480:
        errors.append("Total tag character count exceeds safe YouTube limit.")

    if snip.get("categoryId") != CATEGORY_FILM_ANIMATION:
        errors.append(f'categoryId must be "{CATEGORY_FILM_ANIMATION}" (Film & Animation).')

    if stat.get("privacyStatus") != "private":
        errors.append('privacyStatus must be "private" when scheduling with publishAt.')

    publish_at = stat.get("publishAt", "")
    if not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$", publish_at):
        errors.append(f"publishAt must be UTC ISO-8601 (YYYY-MM-DDTHH:MM:SSZ), got {publish_at!r}.")

    if stat.get("selfDeclaredMadeForKids") is not False:
        errors.append("selfDeclaredMadeForKids must be False.")

    return errors


def authenticate(interactive: bool = False):
    """Load or refresh YouTube OAuth credentials stored outside the repository."""
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow

    sec_dir = get_secrets_dir()
    sec_dir.mkdir(parents=True, exist_ok=True)
    client_secret = sec_dir / "client_secret.json"
    token_path = sec_dir / "token.json"

    creds = None
    if token_path.exists():
        creds = Credentials.from_authorized_user_file(str(token_path), SCOPES)

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not client_secret.exists():
                raise FileNotFoundError(
                    f"Missing OAuth client file at {client_secret}.\n"
                    "Follow docs/youtube-setup.md to download your Google Cloud Desktop OAuth JSON "
                    f"and save it to {client_secret}, then run:\n"
                    "  python engine/tools/youtube_upload.py --auth"
                )
            if not interactive:
                raise RuntimeError(
                    f"No valid OAuth token at {token_path}. Run once interactively:\n"
                    "  python engine/tools/youtube_upload.py --auth"
                )
            flow = InstalledAppFlow.from_client_secrets_file(str(client_secret), SCOPES)
            creds = flow.run_local_server(port=0)

        token_path.write_text(creds.to_json(), encoding="utf-8")
        try:
            os.chmod(token_path, 0o600)
        except OSError:
            pass

    return creds


def upload_video_resumable(mp4_path: Path, body: dict) -> dict:
    """Perform a resumable YouTube Data API v3 upload with exponential backoff."""
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload

    creds = authenticate(interactive=False)
    youtube = build("youtube", "v3", credentials=creds)

    media = MediaFileUpload(
        str(mp4_path),
        mimetype="video/mp4",
        chunksize=8 * 1024 * 1024,
        resumable=True,
    )
    request = youtube.videos().insert(
        part="snippet,status",
        body=body,
        media_body=media,
    )

    response = None
    retries = 0
    max_retries = 5
    while response is None:
        try:
            status, response = request.next_chunk()
            if status:
                pct = int(status.progress() * 100)
                print(f"Uploading {mp4_path.name}: {pct}%", flush=True)
        except HttpError as err:
            if err.resp.status in (500, 502, 503, 504) and retries < max_retries:
                retries += 1
                wait = 2 ** retries
                print(f"Transient HTTP {err.resp.status}; retrying in {wait}s...", flush=True)
                time.sleep(wait)
            else:
                raise
        except OSError as err:
            if retries < max_retries:
                retries += 1
                wait = 2 ** retries
                print(f"Network error ({err}); retrying in {wait}s...", flush=True)
                time.sleep(wait)
            else:
                raise

    return response


def find_episode_mp4(ep_dir: Path) -> Path:
    renders = ep_dir / "renders"
    exact = renders / f"{ep_dir.name}.mp4"
    if exact.exists():
        return exact
    mp4s = [p for p in renders.glob("*.mp4") if not p.name.startswith(("before_", "after_"))]
    if mp4s:
        return sorted(mp4s, key=lambda p: p.stat().st_mtime, reverse=True)[0]
    raise FileNotFoundError(f"No rendered MP4 found in {renders}")


def record_publish_in_history(ep_dir: Path, video_id: str, publish_at: str, title: str) -> None:
    if not HISTORY_PATH.exists():
        return
    data = json.loads(HISTORY_PATH.read_text(encoding="utf-8"))
    slug = ep_dir.name
    matched = False
    for ep in data.get("episodes", []):
        if ep.get("slug") == slug:
            ep["videoId"] = video_id
            ep["url"] = f"https://youtube.com/shorts/{video_id}"
            ep["publishAt"] = publish_at
            ep["status"] = "scheduled"
            ep["title"] = title
            matched = True
            break
    if not matched:
        data.setdefault("episodes", []).append({
            "slug": slug,
            "title": title,
            "videoId": video_id,
            "url": f"https://youtube.com/shorts/{video_id}",
            "publishAt": publish_at,
            "status": "scheduled",
        })
    HISTORY_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Direct YouTube Data API v3 scheduled uploader")
    parser.add_argument("episode_dir", nargs="?", help="Path to episode folder (e.g. episodes/test-vault-heist-60s)")
    parser.add_argument("--auth", action="store_true", help="Run one-time OAuth 2.0 browser sign-in")
    parser.add_argument("--dry-run", action="store_true", help="Validate metadata & publishAt without uploading")
    parser.add_argument("--slot", type=int, choices=[17, 20], help="Target US Eastern hour (17=5PM ET, 20=8PM ET)")
    parser.add_argument("--publish-at", dest="publish_at", help="Explicit UTC ISO-8601 timestamp (YYYY-MM-DDTHH:MM:SSZ)")
    parser.add_argument("--title", help="Override video title")
    args = parser.parse_args(argv)

    if args.auth:
        authenticate(interactive=True)
        print(f"OAUTH OK — token saved securely at {get_secrets_dir() / 'token.json'}")
        return 0

    if not args.episode_dir:
        parser.error("episode_dir is required unless --auth is passed.")

    ep_dir = Path(args.episode_dir).resolve()
    script_path = ep_dir / "script.json"
    if not script_path.exists():
        print(f"ERROR: Missing {script_path}", file=sys.stderr)
        return 1

    script = json.loads(script_path.read_text(encoding="utf-8"))
    mp4_path = find_episode_mp4(ep_dir)

    if args.publish_at:
        publish_at_utc = args.publish_at
        et_label = publish_at_utc
    else:
        publish_at_utc, et_label = next_publish_slot(slot_hour_et=args.slot)

    body = build_metadata(script, publish_at_utc, override_title=args.title)
    errors = validate_metadata(body, script)
    if errors:
        print("METADATA VALIDATION FAILED:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    preview = {
        "episode": ep_dir.name,
        "mp4": str(mp4_path),
        "mp4Bytes": mp4_path.stat().st_size,
        "secretsDir": str(get_secrets_dir()),
        "publishAtET": et_label,
        "requestBody": body,
    }

    if args.dry_run:
        out_path = ep_dir / "data" / "publish-dryrun.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(preview, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(preview, indent=2))
        print(f"PUBLISH DRY-RUN OK -> {out_path}")
        return 0

    resp = upload_video_resumable(mp4_path, body)
    video_id = resp["id"]
    receipt = {
        **preview,
        "videoId": video_id,
        "url": f"https://youtube.com/shorts/{video_id}",
        "uploadedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    out_path = ep_dir / "data" / "publish.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    record_publish_in_history(ep_dir, video_id, publish_at_utc, body["snippet"]["title"])
    print(f"UPLOAD OK -> {receipt['url']} (scheduled {et_label})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
