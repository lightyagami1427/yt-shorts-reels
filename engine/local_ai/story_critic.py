"""Story Quality Critic for 45-60 Second Suspenseful 2D Animated Shorts (No Ollama).

Validates agent-authored (Gemini 4 Neon) stories strictly across all 10 required
criteria before allowing voiceover or visual generation:
  1. immediateHook             (0-3s hook; bans cliché openings)
  2. firstWatchClarity         (understandable on first watch without explanation)
  3. clearProtagonistObjective (single main protagonist, clear goal & obstacle)
  4. logicalProgression        (every scene logically follows the previous)
  5. escalatingSuspense        (new information / rising danger every few seconds)
  6. surprisingTwist           (genuinely surprising revelation)
  7. properForeshadowing       (twist connects to clues shown earlier)
  8. memorableEnding           (haunting/shocking/thought-provoking; bans generic endings)
  9. visualShowability         (every important moment can be shown visually)
 10. durationFit45to60s        (spoken pacing fits 45-60s, target 52-55s)
"""

from __future__ import annotations

import re
from typing import Any

REQUIRED_BEATS_V2 = [
    "hook",
    "protagonist_objective",
    "escalation",
    "twist",
    "ending",
]

REQUIRED_BEATS_V3 = [
    "hook",
    "world_rule",
    "anomaly",
    "turning_point",
    "revelation",
    "mic_drop",
]

TEN_CRITIC_DIMENSIONS = [
    "immediateHook",
    "firstWatchClarity",
    "clearProtagonistObjective",
    "logicalProgression",
    "escalatingSuspense",
    "surprisingTwist",
    "properForeshadowing",
    "memorableEnding",
    "visualShowability",
    "durationFit45to60s",
]

BANNED_OPENING_PATTERNS = [
    r"^\s*once\s+upon\s+a\s+time\b",
    r"^\s*there\s+(was|were)\s+(a|an|one)\s+(man|woman|boy|girl|person|guy)\b",
    r"^\s*let\s+me\s+tell\s+you\s+about\b",
    r"^\s*in\s+a\s+world\s+where\b",
    r"^\s*my\s+name\s+is\b",
    r"^\s*a\s+long\s+time\s+ago\b",
]

BANNED_ENDING_PATTERNS = [
    r"everything\s+went\s+back\s+to\s+normal",
    r"and\s+they\s+lived\s+happily\s+ever\s+after",
    r"it\s+was\s+all\s+(just\s+)?a\s+dream",
    r"and\s+everything\s+was\s+fine",
    r"nothing\s+ever\s+happened\s+again",
]

MOMENTUM_PATTERN = re.compile(r"\b(but|then|until|except|because|instead|yet|suddenly|before)\b", re.I)

MIN_WORDS_45_60S = 110
MAX_WORDS_45_60S = 170
MIN_PASSING_SCORE = 8


def estimate_spoken_duration_seconds(script: dict[str, Any]) -> float:
    lines = script.get("lines") or []
    words = sum(len(re.findall(r"[A-Za-z0-9']+", str(ln.get("text", "")))) for ln in lines)
    speed = float(script.get("speed", 1.08))
    lead = float(script.get("lead", 0.35))
    outro = float(script.get("outro", 0.75))
    default_gap = float(script.get("gap", 0.22))
    gaps = sum(float(ln.get("gap", default_gap)) for ln in lines)
    speech_sec = words / (2.55 * max(0.75, speed))
    return round(lead + speech_sec + gaps + outro, 2)


def deterministic_story_check(script: dict[str, Any]) -> dict[str, Any]:
    """Strict structural & narrative validation before voiceover or visual generation."""
    issues: list[str] = []
    lines = script.get("lines") or []
    if not isinstance(lines, list) or len(lines) < 6:
        return {
            "ok": False,
            "issues": ["Story must contain at least 6 narration lines covering hook -> objective -> escalation -> twist -> ending."],
            "stats": {},
        }

    full_text = " ".join(str(ln.get("text", "")).strip() for ln in lines)
    words = re.findall(r"[A-Za-z0-9']+", full_text)
    word_count = len(words)

    if word_count < MIN_WORDS_45_60S or word_count > MAX_WORDS_45_60S:
        issues.append(
            f"Word count is {word_count} (must be {MIN_WORDS_45_60S}-{MAX_WORDS_45_60S} words to fit 45-60s target 52-55s)."
        )

    est_dur = estimate_spoken_duration_seconds(script)
    if est_dur < 44.0 or est_dur > 61.0:
        issues.append(
            f"Estimated narration duration is {est_dur:.1f}s (must target 45-60s, ideally 52-55s)."
        )

    first_line = str(lines[0].get("text", "")).strip()
    first_sentence = re.split(r"[.!?]", first_line)[0].strip()
    first_words = len(re.findall(r"[A-Za-z0-9']+", first_sentence))
    if first_words == 0 or first_words > 12:
        issues.append(f"Opening hook sentence has {first_words} words (must be 1-12 words for an immediate 0-3s hook).")
    for pat in BANNED_OPENING_PATTERNS:
        if re.search(pat, first_line, re.I):
            issues.append(f"Opening uses banned cliché pattern: '{first_line}'. Start with immediate mystery/danger.")

    last_line = str(lines[-1].get("text", "")).strip()
    for pat in BANNED_ENDING_PATTERNS:
        if re.search(pat, last_line, re.I):
            issues.append(f"Ending uses banned generic cliché: '{last_line}'.")

    beats = [str(ln.get("beat", "")).strip().lower() for ln in lines]
    beat_set = set(beats)
    is_v3_beats = "world_rule" in beat_set or "mic_drop" in beat_set
    req_beats = REQUIRED_BEATS_V3 if is_v3_beats else REQUIRED_BEATS_V2
    for req in req_beats:
        if req not in beat_set:
            issues.append(f"Missing required story beat: '{req}'.")

    escalation_count = sum(1 for b in beats if b.startswith("escalation") or b in ("anomaly", "turning_point"))
    if escalation_count < 2:
        issues.append(f"Story has only {escalation_count} escalation beat(s); need at least 2 distinct escalating changes.")

    protag = script.get("protagonist") or {}
    if not protag.get("name") or not protag.get("objective") or not protag.get("obstacle"):
        issues.append("Missing protagonist.name, protagonist.objective, or protagonist.obstacle.")

    chars = script.get("characters") or []
    if not isinstance(chars, list) or len(chars) < 1:
        issues.append("Story must define at least 1 character in script.characters[].")

    twist_meta = script.get("twist") or {}
    foreshadowing = twist_meta.get("foreshadowingClues") or []
    if not twist_meta.get("revelation"):
        issues.append("Missing twist.revelation explaining the logical twist.")
    if not isinstance(foreshadowing, list) or len(foreshadowing) < 2:
        issues.append("twist.foreshadowingClues must list at least 2 visual clues planted earlier in the story.")

    # Visual showability check: every line should specify a concrete visualAction
    missing_actions = [i for i, ln in enumerate(lines) if not str(ln.get("visualAction") or "").strip()]
    if missing_actions:
        issues.append(f"Line(s) {missing_actions} missing visualAction (every narration moment must be visually showable).")

    momentum_hits = sum(1 for ln in lines if MOMENTUM_PATTERN.search(str(ln.get("text", ""))))
    min_momentum = 0 if is_v3_beats else 3
    if momentum_hits < min_momentum:
        issues.append(f"Only {momentum_hits} momentum shifts (but/then/until/except/because); need >= {min_momentum}.")

    if re.search(r"\broblox\b", full_text, re.I):
        issues.append("Story references Roblox; this is a general cinematic 2D animation engine.")

    return {
        "ok": len(issues) == 0,
        "issues": issues,
        "stats": {
            "wordCount": word_count,
            "lineCount": len(lines),
            "estimatedDurationSec": est_dur,
            "hookWords": first_words,
            "escalationBeats": escalation_count,
            "momentumHits": momentum_hits,
        },
    }


def evaluate_story(script: dict[str, Any], require_all_scores: bool = True) -> dict[str, Any]:
    """Evaluate a story with deterministic checks + 10-point critic score verification."""
    det = deterministic_story_check(script)
    issues = list(det["issues"])
    scores: dict[str, int] = {}

    embedded = (script.get("storyMeta") or {}).get("criticScores") or {}
    for dim in TEN_CRITIC_DIMENSIONS:
        if dim in embedded:
            val = int(embedded[dim])
            scores[dim] = val
            if val < MIN_PASSING_SCORE:
                issues.append(f"Critic score '{dim}' = {val} (must be >= {MIN_PASSING_SCORE})")
        elif require_all_scores:
            issues.append(f"Missing required 10-point critic score '{dim}' in storyMeta.criticScores")

    return {
        "ok": len(issues) == 0,
        "issues": issues,
        "scores": scores,
        "stats": det["stats"],
    }
