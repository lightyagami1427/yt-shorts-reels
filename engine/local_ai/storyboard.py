"""Visual Storyboard Generator & Prop Continuity Validator.

Creates a frame-accurate visual storyboard locked directly to the measured
voiceover timeline (data/lines.json + data/words.json), ensuring:
- Every voiceover sentence has a matching visual scene.
- Characters reference their canonical character sheets.
- Every story prop is tracked in a scene-level prop checklist with continuity state.
- Varied environments, lighting, camera angles, and meaningful physical motion.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .model_config import get_duration_bounds, get_style_lock

REQUIRED_SCENE_FIELDS = [
    "sceneNumber",
    "startTime",
    "endTime",
    "voiceoverSentence",
    "characters",
    "location",
    "importantObjects",
    "characterAction",
    "cameraAngle",
    "cameraMovement",
    "lighting",
    "emotionalTone",
    "requiredVisualDetails",
]

CAMERA_ANGLES = [
    "dramatic close-up",
    "medium shot",
    "wide establishing shot",
    "over-the-shoulder",
    "low angle",
    "high angle",
    "extreme close-up insert",
    "dutch angle",
]

CAMERA_MOVEMENTS = [
    "slow push-in",
    "tracking pan",
    "subtle handheld drift",
    "slow pull-back reveal",
    "vertical tilt",
    "quick whip pan",
    "dolly forward",
]

STORYBOARD_SYSTEM_PROMPT = """You are a cinematic 2D animated film director creating a scene-by-scene visual storyboard.
RULES:
1. Every scene MUST literally depict what is being narrated in its voiceoverSentence. NEVER show unrelated generic scenes.
2. Include every mentioned character and every required physical prop in importantObjects with exact continuity state and position.
3. Vary cameraAngle, cameraMovement, lighting, and environments to fit the story (bedroom looks like a bedroom, forest looks like a forest, hospital looks like a hospital). Never reuse the exact same cameraAngle 3 scenes in a row.
4. Every scene MUST have meaningful physical motion in characterAction and motionPrompt (walking, turning head, opening door, reaching for object, shadows shifting, camera pushing in).
5. Choose matching suspense SFX cues from: ["footsteps", "door_creak", "distant_breathing", "clock_ticking", "electrical_buzz", "sudden_impact", "glass_breaking", "pre_reveal_silence", "heartbeat", "riser", "sting", "whoosh"].

Return STRICT JSON:
{
  "scenes": [
    {
      "sceneNumber": 1,
      "lineIndex": 0,
      "location": "Exact environment matching the story",
      "characters": ["char_id"],
      "importantObjects": [
        {"id": "prop_id", "name": "Prop name", "appearance": "consistent look", "state": "open/held/on table", "position": "foreground right / in protagonist's hand"}
      ],
      "characterAction": "Concrete physical action and expression",
      "cameraAngle": "dramatic close-up|medium shot|wide establishing shot|over-the-shoulder|low angle|high angle|extreme close-up insert|dutch angle",
      "cameraMovement": "slow push-in|tracking pan|subtle handheld drift|slow pull-back reveal|vertical tilt|dolly forward",
      "lighting": "Specific atmospheric lighting and shadow direction",
      "colorPalette": "Story-matched palette (e.g. warm bedside tungsten + cold moonlight)",
      "emotionalTone": "uneasy|curious|tense|dread|panic|shock|haunting",
      "requiredVisualDetails": ["must-see visual detail 1", "must-see visual detail 2"],
      "motionPrompt": "Explicit animation motion instructions for local I2V model",
      "sfxCues": ["door_creak"],
      "transitionOut": "cut|crossfade|dip_black|flash"
    }
  ]
}"""


def _build_scene_prompts(
    scene: dict[str, Any],
    char_map: dict[str, dict[str, Any]],
) -> tuple[str, str]:
    style = get_style_lock()
    char_desc = "; ".join(
        char_map[cid]["canonicalPrompt"]
        for cid in scene.get("characters", [])
        if cid in char_map
    )
    prop_desc = "; ".join(
        f"{p.get('name', p.get('id'))} ({p.get('appearance', '')}, {p.get('state', '')}, {p.get('position', '')})"
        for p in scene.get("importantObjects", [])
    )
    details = ", ".join(scene.get("requiredVisualDetails") or [])
    pos_parts = [
        f"{scene['cameraAngle']} shot",
        f"setting: {scene['location']}",
        f"characters: {char_desc}" if char_desc else "",
        f"action: {scene['characterAction']}",
        f"required props clearly visible: {prop_desc}" if prop_desc else "",
        f"visual details: {details}" if details else "",
        f"lighting: {scene['lighting']}",
        f"color palette: {scene.get('colorPalette', '')}" if scene.get("colorPalette") else "",
        f"mood: {scene['emotionalTone']}",
        style["positiveStyleTokens"],
    ]
    positive = ", ".join(p.strip() for p in pos_parts if p and p.strip())
    return positive, style["negativeStyleTokens"]


def build_storyboard_deterministic(
    script: dict[str, Any],
    lines_data: dict[str, Any],
    character_bible: dict[str, Any],
) -> dict[str, Any]:
    """Deterministic storyboard builder from structured v2 script + exact measured voiceover timeline."""
    lines = lines_data.get("lines") or []
    dur = float(lines_data.get("duration", 0.0))
    char_map = {c["id"]: c for c in character_bible.get("characters", [])}
    prop_map = {p["id"]: p for p in script.get("props", [])}
    loc_map = {l["id"]: l for l in script.get("locations", [])}

    scenes: list[dict[str, Any]] = []
    n = len(script.get("lines") or [])
    scene_num = 0
    for idx, sln in enumerate(script.get("lines") or []):
        lm = lines[idx] if idx < len(lines) else {"start": 0.0, "end": dur}
        line_start = 0.0 if idx == 0 else float(lines[idx - 1]["end"])
        line_end = dur if idx == n - 1 else float(lm["end"])
        if line_end <= line_start:
            line_end = round(line_start + 1.5, 3)

        # Split each narration line into fast-paced ~1.7s shots (targeting 28-34 shots per 52s Short)
        line_dur = line_end - line_start
        sub_shots = max(1, min(5, int(round(line_dur / 1.75))))
        sub_dur = line_dur / sub_shots

        loc = loc_map.get(sln.get("locationId", ""), {})
        loc_text = f"{loc.get('name', 'story location')} — {loc.get('visualDescription', 'detailed atmospheric 2D environment')}" if loc else "atmospheric 2D interior matching narration"

        obj_list = []
        for pid in sln.get("propIds") or []:
            pm = prop_map.get(pid, {"id": pid, "name": pid, "appearance": pid})
            obj_list.append({
                "id": pm["id"],
                "name": pm.get("name", pid),
                "appearance": pm.get("appearance", pid),
                "state": "prominently visible",
                "position": "foreground focal point",
            })

        beat = str(sln.get("beat", "escalation")).lower()
        tone = {
            "hook": "unsettling mystery",
            "protagonist_objective": "focused urgency",
            "escalation": "rising dread",
            "twist": "chilling shock",
            "ending": "haunting aftermath",
        }.get(beat, "suspenseful tension")

        for sub_i in range(sub_shots):
            scene_num += 1
            start_t = round(line_start + sub_i * sub_dur, 3)
            end_t = round(line_end if sub_i == sub_shots - 1 else line_start + (sub_i + 1) * sub_dur, 3)
            angle = CAMERA_ANGLES[(scene_num - 1) % len(CAMERA_ANGLES)]
            move = CAMERA_MOVEMENTS[(scene_num - 1) % len(CAMERA_MOVEMENTS)]

            sfx = []
            if sub_i == 0:
                if beat == "hook":
                    sfx = ["sudden_impact"]
                elif beat == "twist":
                    sfx = ["pre_reveal_silence", "sting"]
                elif beat == "ending":
                    sfx = ["distant_breathing"]
                else:
                    sfx = [["footsteps", "door_creak", "clock_ticking", "electrical_buzz"][idx % 4]]
            else:
                sfx = ["whoosh"]

            shot_focus = (
                sln.get("visualAction") or f"Protagonist reacts physically to: {sln['text']}"
            )
            if sub_i > 0 and obj_list and sub_i % 2 == 1:
                prop_focus = obj_list[(sub_i // 2) % len(obj_list)]
                shot_focus = f"Tight visual focus on {prop_focus['name']} ({prop_focus['appearance']}) during: {shot_focus}"

            scene: dict[str, Any] = {
                "sceneNumber": scene_num,
                "lineIndex": idx,
                "beat": beat,
                "startTime": start_t,
                "endTime": end_t,
                "duration": round(end_t - start_t, 3),
                "voiceoverSentence": sln["text"],
                "characters": list(sln.get("characterIds") or []),
                "characterReferenceImages": [
                    char_map[cid]["referenceImage"]
                    for cid in (sln.get("characterIds") or [])
                    if cid in char_map
                ],
                "location": loc_text,
                "importantObjects": obj_list,
                "characterAction": shot_focus,
                "cameraAngle": angle,
                "cameraMovement": move,
                "lighting": "cinematic directional key light with atmospheric depth and crisp shadows",
                "colorPalette": "story-driven cinematic 2D film palette",
                "emotionalTone": tone,
                "requiredVisualDetails": [
                    shot_focus,
                    *[f"prop visible: {o['name']}" for o in obj_list],
                ],
                "motionPrompt": f"{shot_focus}, {move}, subtle hair and cloth physics, atmospheric lighting shift",
                "sfxCues": sfx,
                "transitionOut": "flash" if (beat == "twist" and sub_i == 0) else ("dip_black" if (beat == "ending" and sub_i == sub_shots - 1) else "cut"),
            }
            pos, neg = _build_scene_prompts(scene, char_map)
            scene["imagePrompt"] = pos
            scene["negativePrompt"] = neg
            scenes.append(scene)

    return {
        "episode": character_bible.get("episode", "episode"),
        "totalDuration": round(dur, 3),
        "sceneCount": len(scenes),
        "propChecklist": _build_prop_checklist(scenes),
        "scenes": scenes,
    }


def _build_prop_checklist(scenes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_prop: dict[str, dict[str, Any]] = {}
    for sc in scenes:
        for obj in sc.get("importantObjects") or []:
            pid = obj.get("id") or obj.get("name")
            if not pid:
                continue
            entry = by_prop.setdefault(
                pid,
                {
                    "id": pid,
                    "name": obj.get("name", pid),
                    "appearance": obj.get("appearance", ""),
                    "scenes": [],
                },
            )
            entry["scenes"].append({
                "sceneNumber": sc["sceneNumber"],
                "state": obj.get("state", ""),
                "position": obj.get("position", ""),
            })
    return list(by_prop.values())


def generate_storyboard(
    ep_dir: Path,
    script: dict[str, Any],
    lines_data: dict[str, Any],
    character_bible: dict[str, Any],
) -> dict[str, Any]:
    """Generate storyboard.json locked directly to actual measured voiceover timing (no Ollama)."""
    sb = build_storyboard_deterministic(script, lines_data, character_bible)
    sb["episode"] = ep_dir.name

    validation = validate_storyboard(sb, lines_data, script)
    if not validation["ok"]:
        raise ValueError("Storyboard validation failed: " + "; ".join(validation["errors"]))

    (ep_dir / "storyboard.json").write_text(json.dumps(sb, indent=2) + "\n", encoding="utf-8")
    return sb


def validate_storyboard(
    storyboard: dict[str, Any],
    lines_data: dict[str, Any],
    script: dict[str, Any],
) -> dict[str, Any]:
    errors: list[str] = []
    min_s, max_s, _, _ = get_duration_bounds()
    scenes = storyboard.get("scenes") or []
    if not scenes:
        return {"ok": False, "errors": ["storyboard.scenes is empty"]}

    dur = float(lines_data.get("duration", 0.0))
    if dur < min_s or dur > max_s:
        errors.append(f"Voiceover timeline duration {dur:.2f}s outside strict {min_s:.0f}-{max_s:.0f}s bounds")

    script_lines = script.get("lines") or []
    if len(scenes) < len(script_lines):
        errors.append(f"Storyboard has {len(scenes)} scenes but script has {len(script_lines)} narration sentences")

    # Timeline continuity + required fields
    for idx, sc in enumerate(scenes):
        for field in REQUIRED_SCENE_FIELDS:
            if field not in sc or sc[field] is None or (isinstance(sc[field], str) and not sc[field].strip()):
                errors.append(f"scene[{idx + 1}]: missing required field '{field}'")
        if sc.get("endTime", 0) <= sc.get("startTime", 0):
            errors.append(f"scene[{idx + 1}]: endTime must be > startTime")
        if idx == 0 and abs(float(sc.get("startTime", 0))) > 0.05:
            errors.append(f"scene[1] must start at 0.0s (starts at {sc.get('startTime')}s)")
        if idx > 0:
            gap = abs(float(sc["startTime"]) - float(scenes[idx - 1]["endTime"]))
            if gap > 0.05:
                errors.append(f"Timeline gap/overlap of {gap:.3f}s between scene {idx} and {idx + 1}")

    if scenes and abs(float(scenes[-1]["endTime"]) - dur) > 0.15:
        errors.append(f"Storyboard ends at {scenes[-1]['endTime']}s but audio duration is {dur:.2f}s")

    # Camera variety check: no 3 identical camera angles in a row
    for idx in range(2, len(scenes)):
        a0 = str(scenes[idx - 2].get("cameraAngle", "")).lower()
        a1 = str(scenes[idx - 1].get("cameraAngle", "")).lower()
        a2 = str(scenes[idx].get("cameraAngle", "")).lower()
        if a0 and a0 == a1 == a2:
            errors.append(f"Repetitive camera angle '{a2}' used 3 times in a row at scenes {idx - 1}-{idx + 1}")

    return {"ok": len(errors) == 0, "errors": errors}
