"""Agent-Direct High-Concept Story Framing Builder, Daily 2-Video Rotator & Strict Validator (No Ollama).

Encodes the 6-beat framing skeleton (0-4s hook -> 4-12s world_rule -> 12-25s anomaly ->
25-40s turning_point -> 40-55s revelation -> final 3-5s mic_drop), 7 emotional genres,
and 6 twist archetypes learned from the user's 20-story benchmark (template framing ONLY,
never copying reference plots).
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from engine.local_ai.story_critic import TEN_CRITIC_DIMENSIONS, evaluate_story  # noqa: E402

DEFAULT_HISTORY_PATH = REPO_ROOT / "episodes" / "history.json"

DAILY_GENRE_POOL = [
    "mystery_emotional",
    "crime_dark_comedy",
    "thriller_suspense",
    "scifi_cosmic",
    "supernatural_fantasy",
    "dystopian_emotional",
    "mind_bending_meta",
]

TWIST_ARCHETYPES = [
    "identity_role_reversal",
    "misread_threat_or_safety",
    "time_or_reality_loop",
    "everyday_anomaly_escalation",
    "dark_comedy_poetic_irony",
    "scale_or_perspective_reveal",
]

GENRE_DIRECTION = {
    "mystery_emotional": "High-concept mystery with concrete clues that snaps into a deeply moving, tear-jerker emotional reveal.",
    "crime_dark_comedy": "Clever heist, scam, or survival game with dry wit and a wickedly ironic dark-comedy punchline.",
    "thriller_suspense": "Grounded everyday anomaly or psychological trap that escalates into a chilling, airtight final image.",
    "scifi_cosmic": "Bold near-future tech, time paradox, or cosmic-scale concept that lands with awe or goosebumps in 50s.",
    "supernatural_fantasy": "Eerie impossible rule or magical-realism premise anchored in one physical object with a jaw-dropping visual payoff.",
    "dystopian_emotional": "One-sentence near-future social rule that creates bittersweet human stakes and an unforgettable closing twist.",
    "mind_bending_meta": "Reality-shifting or fourth-wall concept where the viewer's own perspective becomes part of the twist.",
}

STORY_BRIEF_TEMPLATE = """Write a 100% ORIGINAL 45-60s gripping 2D animated short film script (130-160 words, target 50-55s) using the 6-Beat High-Concept Framing Template:
1. [0-4s | beat="hook"] (10-20 words): One impossible, bizarre, or deeply intriguing premise in 1-2 punchy sentences.
2. [4-12s | beat="world_rule"] (20-28 words): Establish the normal rule/setting in short, staccato, rhythmic sentences.
3. [12-25s | beat="anomaly"] (22-32 words): The rule breaks with concrete, drawable visual details (specific objects, numbers, actions).
4. [25-40s | beat="turning_point"] (25-35 words): Protagonist acts or investigates, locking in the viewer's assumption right before the flip.
5. [40-55s | beat="revelation"] (25-35 words): The hidden truth snaps into place, recontextualizing the 0-4s hook with zero plot holes.
6. [Final 3-5s | beat="mic_drop"] (15-25 words): Unforgettable final visual + 1-2 razor-sharp closing sentences (chilling, emotional, ironic, or mind-bending).

RULES:
- NEVER copy or remix any plot from the 20 reference stories — use ONLY their framing, staccato cadence, and twist architecture.
- Every spoken action & object MUST be 100% drawable and physically animated in our 2D rigged engine."""


def _normalize_genre(raw: str) -> str:
    g = str(raw or "").lower().replace("-", "_")
    for key in DAILY_GENRE_POOL:
        if key == g or g in key or key.startswith(g):
            return key
    return ""


def pick_daily_genres(
    count: int = 2,
    history_path: Path | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Randomly pick `count` distinct genres + twist archetypes for today's 2 daily videos."""
    hp = history_path or DEFAULT_HISTORY_PATH
    episodes: list[dict[str, Any]] = []
    if hp.exists():
        try:
            episodes = json.loads(hp.read_text(encoding="utf-8")).get("episodes") or []
        except Exception:
            episodes = []

    last_genre = _normalize_genre(episodes[-1].get("genre", "")) if episodes else ""
    recent_settings = [str(e.get("setting", "")) for e in episodes[-3:] if e.get("setting")]
    recent_twists = [str(e.get("twistType", "")) for e in episodes[-3:] if e.get("twistType")]

    r = rng or random.SystemRandom()
    candidates = [g for g in DAILY_GENRE_POOL if g != last_genre]
    if len(candidates) < count:
        candidates = list(DAILY_GENRE_POOL)
    chosen_genres = r.sample(candidates, k=min(count, len(candidates)))

    twist_candidates = [t for t in TWIST_ARCHETYPES if t not in recent_twists[-1:]]
    chosen_twists = r.sample(twist_candidates, k=min(count, len(twist_candidates)))

    return {
        "videosPerDay": count,
        "selectedGenres": [
            {
                "slot": i + 1,
                "genre": g,
                "twistArchetype": chosen_twists[i % len(chosen_twists)],
                "direction": GENRE_DIRECTION[g],
            }
            for i, g in enumerate(chosen_genres)
        ],
        "avoidLastGenre": last_genre or None,
        "avoidRecentSettings": recent_settings,
        "avoidRecentTwistTypes": recent_twists,
    }


def validate_story_file(ep_dir: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    script_path = ep_dir / "script.json"
    if not script_path.exists():
        raise FileNotFoundError(
            f"Missing {script_path}. Author script.json first, then re-run."
        )
    script = json.loads(script_path.read_text(encoding="utf-8"))
    critique = evaluate_story(script, require_all_scores=True)
    (ep_dir / "data").mkdir(parents=True, exist_ok=True)
    (ep_dir / "data" / "story-critic-report.json").write_text(
        json.dumps(critique, indent=2) + "\n", encoding="utf-8"
    )
    if not critique["ok"]:
        raise RuntimeError(
            "Story failed 10-point Story Critic (blocking visual generation): "
            + "; ".join(critique["issues"])
        )
    return script, critique


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Validate a 45-60s story or pick today's 2 random genres + twist archetypes")
    ap.add_argument("episode_dir", nargs="?", help="Episode directory containing script.json")
    ap.add_argument("--print-brief", action="store_true", help="Print the 6-beat high-concept story framing brief")
    ap.add_argument("--next-daily", action="store_true", help="Randomly pick 2 distinct genres & twist archetypes for today")
    args = ap.parse_args(argv)

    if args.next_daily:
        print(json.dumps(pick_daily_genres(count=2), indent=2))
        return 0

    if args.print_brief:
        print(STORY_BRIEF_TEMPLATE)
        print("10 critic dimensions:", ", ".join(TEN_CRITIC_DIMENSIONS))
        return 0

    if not args.episode_dir:
        ap.error("episode_dir is required unless --print-brief or --next-daily is passed")

    script, critique = validate_story_file(Path(args.episode_dir))
    print(
        f"STORY CRITIC OK: {script.get('title', 'Untitled')} · "
        f"{critique['stats'].get('wordCount')} words · est {critique['stats'].get('estimatedDurationSec')}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
