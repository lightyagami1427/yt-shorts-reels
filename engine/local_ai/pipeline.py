#!/usr/bin/env python3
"""Modular Local AI Cinematic 2D Animation Pipeline (Strict 45-60s, No Ollama).

Story is authored directly (e.g. with Gemini 4 Neon) into <episode_dir>/script.json
and validated by the 10-point Story Critic. All media generation runs 100% locally:
  1. story       - Validate script.json against 10-point Story Critic
  2. voiceover   - Local Kokoro TTS + Faster-Whisper word timing + strict 45-60s duration lock
  3. storyboard  - Build voiceover-synced visual storyboard + prop continuity checklist
  4. characters  - Generate consistent 2D character reference sheets (Local ComfyUI SD 1.5)
  5. scenes      - Generate keyframes (IP-Adapter Plus) + AnimateDiff clips + Scene-Level QA
  6. audio       - Local FluidSynth MIDI score + ambient bed + suspense SFX + -14 LUFS mix
  7. assemble    - Assemble 1080x1920 MP4 with synchronized ASS subtitles
  8. validate    - FFprobe/FFmpeg final duration (45-60s) & QA gate; auto-corrects & re-renders if out of range
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from engine.local_ai.agnes_client import AgnesAIClient, AgnesAPIError  # noqa: E402
from engine.local_ai.character_sheet import create_character_bible, generate_character_sheets  # noqa: E402
from engine.local_ai.comfyui_client import ComfyUIClient  # noqa: E402
from engine.local_ai.model_config import get_duration_bounds  # noqa: E402
from engine.local_ai.scene_generator import generate_and_verify_scenes  # noqa: E402
from engine.local_ai.story_generator import validate_story_file  # noqa: E402
from engine.local_ai.storyboard import generate_storyboard  # noqa: E402
from engine.local_ai.video_assembler import (  # noqa: E402
    animate_all_keyframes_2d,
    animate_keyframe_2d_motion,
    assemble_episode_video,
    compute_corrected_voice_speed,
    measure_media_duration,
)

VOICE_SCRIPT = REPO_ROOT / "story-shorts-autopilot" / "scripts" / "voice.py"
WORDS_SCRIPT = REPO_ROOT / "story-shorts-autopilot" / "scripts" / "words.py"
MIX_SCRIPT = REPO_ROOT / "engine" / "tools" / "mix.py"
QA_SCRIPT = REPO_ROOT / "engine" / "tools" / "quality_gate.py"


def _run_py(script_path: Path, args: list[str]) -> None:
    proc = subprocess.run(
        [sys.executable, str(script_path), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"{script_path.name} failed (exit {proc.returncode}):\n{(proc.stderr or proc.stdout).strip()}"
        )


def stage_story(ep_dir: Path) -> dict[str, Any]:
    script, _ = validate_story_file(ep_dir)
    return script


def stage_voiceover_with_duration_lock(ep_dir: Path, max_corrections: int = 3) -> dict[str, Any]:
    """Generate local Kokoro voiceover + Whisper word timing, strictly enforcing 45-60s duration."""
    min_s, max_s, target_min, target_max = get_duration_bounds()
    target_mid = (target_min + target_max) / 2.0
    script_path = ep_dir / "script.json"
    script = json.loads(script_path.read_text(encoding="utf-8"))

    for attempt in range(1, max_corrections + 2):
        _run_py(VOICE_SCRIPT, [str(ep_dir)])
        _run_py(WORDS_SCRIPT, [str(ep_dir)])

        narration_wav = ep_dir / "data" / "narration.wav"
        measured_dur = measure_media_duration(narration_wav)
        lines_path = ep_dir / "data" / "lines.json"
        lines_data = json.loads(lines_path.read_text(encoding="utf-8"))
        lines_data["measuredDuration"] = measured_dur
        lines_data["duration"] = measured_dur
        lines_path.write_text(json.dumps(lines_data, indent=2) + "\n", encoding="utf-8")

        if min_s <= measured_dur <= max_s:
            return lines_data

        if attempt > max_corrections:
            raise RuntimeError(
                f"Voiceover duration {measured_dur:.2f}s still outside strict {min_s:.0f}-{max_s:.0f}s "
                f"after {max_corrections} pacing corrections. Rewrite story word count rather than padding silence."
            )

        cur_speed = float(script.get("speed", 1.08))
        script["speed"] = compute_corrected_voice_speed(measured_dur, cur_speed, target_duration=target_mid)
        script_path.write_text(json.dumps(script, indent=2) + "\n", encoding="utf-8")

    raise RuntimeError("Unreachable voiceover duration lock exit")


def stage_storyboard(ep_dir: Path) -> dict[str, Any]:
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8"))
    lines_data = json.loads((ep_dir / "data" / "lines.json").read_text(encoding="utf-8"))
    char_bible = (
        json.loads((ep_dir / "characters.json").read_text(encoding="utf-8"))
        if (ep_dir / "characters.json").exists()
        else create_character_bible(ep_dir, script)
    )
    return generate_storyboard(ep_dir, script, lines_data, char_bible)


def stage_characters(ep_dir: Path, comfy: ComfyUIClient | None = None) -> dict[str, Any]:
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8"))
    client = comfy or ComfyUIClient()
    try:
        return generate_character_sheets(ep_dir, script, client)
    finally:
        client.free_vram()


def stage_scenes(ep_dir: Path, comfy: ComfyUIClient | None = None) -> dict[str, Any]:
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8"))
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    return generate_and_verify_scenes(ep_dir, script, storyboard, comfy=comfy)


def stage_keyframes(ep_dir: Path, comfy: ComfyUIClient | None = None) -> dict[str, Any]:
    """Generate all storyboard keyframes (skipping any already generated) via ComfyUI."""
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    kf_dir = ep_dir / "keyframes"
    kf_dir.mkdir(parents=True, exist_ok=True)
    client = comfy or ComfyUIClient()
    generated: list[str] = []
    for sc in storyboard.get("scenes") or []:
        snum = int(sc["sceneNumber"])
        out_path = kf_dir / f"scene_{snum:02d}.png"
        if out_path.exists() and out_path.stat().st_size > 10_000:
            generated.append(str(out_path))
            continue
        ref_path = None
        for rel in sc.get("characterReferenceImages") or []:
            cand = ep_dir / rel
            if cand.exists():
                ref_path = cand
                break
        client.generate_scene_keyframe(
            positive_prompt=sc["imagePrompt"],
            negative_prompt=sc["negativePrompt"],
            seed=80000 + snum * 131,
            output_path=out_path,
            reference_image_path=ref_path,
        )
        generated.append(str(out_path))
    return {"status": "ok", "stage": "keyframes", "count": len(generated)}


def stage_animate_2d(ep_dir: Path) -> dict[str, Any]:
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    clips = animate_all_keyframes_2d(ep_dir, storyboard)
    return {"status": "ok", "stage": "animate-2d", "clips": clips}


def stage_agnes_keyframes(ep_dir: Path, agnes: AgnesAIClient | None = None) -> dict[str, Any]:
    """Generate all strict-2D 9:16 storyboard keyframes via Agnes AI (agnes-image-2.5-flash)."""
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    kf_dir = ep_dir / "keyframes"
    kf_dir.mkdir(parents=True, exist_ok=True)
    client = agnes or AgnesAIClient()
    generated: list[str] = []
    remote_urls: dict[str, str] = {}
    url_cache_path = ep_dir / "data" / "agnes_keyframe_urls.json"
    if url_cache_path.exists():
        try:
            remote_urls = json.loads(url_cache_path.read_text(encoding="utf-8"))
        except Exception:
            remote_urls = {}

    for sc in storyboard.get("scenes") or []:
        snum = int(sc["sceneNumber"])
        out_path = kf_dir / f"scene_{snum:02d}.png"
        if out_path.exists() and out_path.stat().st_size > 10_000:
            generated.append(str(out_path))
            continue
        _, url = client.generate_scene_keyframe(
            positive_prompt=sc["imagePrompt"],
            output_path=out_path,
            aspect_ratio="9:16",
            size="1K",
            enforce_2d=True,
        )
        if url:
            remote_urls[f"scene_{snum:02d}"] = url
        generated.append(str(out_path))

    if remote_urls:
        url_cache_path.parent.mkdir(parents=True, exist_ok=True)
        url_cache_path.write_text(json.dumps(remote_urls, indent=2) + "\n", encoding="utf-8")

    return {"status": "ok", "stage": "agnes-keyframes", "count": len(generated)}


def stage_agnes_animate(
    ep_dir: Path,
    agnes: AgnesAIClient | None = None,
    fallback_to_2d_camera: bool = True,
) -> dict[str, Any]:
    """Animate 2D keyframes into live 2D MP4 clips via Agnes I2V (with optional FFmpeg 2D fallback)."""
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    kf_dir = ep_dir / "keyframes"
    clip_dir = ep_dir / "clips"
    clip_dir.mkdir(parents=True, exist_ok=True)
    client = agnes or AgnesAIClient()

    url_cache_path = ep_dir / "data" / "agnes_keyframe_urls.json"
    remote_urls: dict[str, str] = {}
    if url_cache_path.exists():
        try:
            remote_urls = json.loads(url_cache_path.read_text(encoding="utf-8"))
        except Exception:
            remote_urls = {}

    animated_i2v = 0
    animated_fallback = 0
    clips: list[str] = []
    for sc in storyboard.get("scenes") or []:
        snum = int(sc["sceneNumber"])
        kf_path = kf_dir / f"scene_{snum:02d}.png"
        out_clip = clip_dir / f"scene_{snum:02d}.mp4"
        if not kf_path.exists():
            raise FileNotFoundError(f"Missing 2D keyframe for scene {snum}: {kf_path}")
        if out_clip.exists() and out_clip.stat().st_size > 20_000:
            clips.append(str(out_clip))
            continue

        dur = float(sc.get("duration", 3.0))
        motion_prompt = str(sc.get("motionPrompt") or sc.get("characterAction") or "subtle 2D character motion")
        try:
            client.animate_keyframe_i2v(
                keyframe_path=kf_path,
                motion_prompt=motion_prompt,
                output_path=out_clip,
                seconds=5,
                size="720P",
                first_frame_url=remote_urls.get(f"scene_{snum:02d}"),
            )
            animated_i2v += 1
        except AgnesAPIError:
            if not fallback_to_2d_camera:
                raise
            animate_keyframe_2d_motion(
                keyframe_path=kf_path,
                output_clip=out_clip,
                duration_sec=dur,
                camera_movement=str(sc.get("cameraMovement", "slow push-in")),
            )
            animated_fallback += 1
        clips.append(str(out_clip))

    return {
        "status": "ok",
        "stage": "agnes-animate",
        "clips": clips,
        "i2vCount": animated_i2v,
        "fallback2dCount": animated_fallback,
    }


def stage_audio(ep_dir: Path) -> None:
    _run_py(MIX_SCRIPT, [str(ep_dir)])


def stage_assemble(ep_dir: Path) -> dict[str, Any]:
    storyboard = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
    return assemble_episode_video(ep_dir, storyboard)


def stage_validate(ep_dir: Path) -> dict[str, Any]:
    _run_py(QA_SCRIPT, [str(ep_dir)])
    return json.loads((ep_dir / "data" / "qa-report.json").read_text(encoding="utf-8"))


def run_full_local_ai_pipeline(
    ep_dir: Path,
    max_duration_rerenders: int = 2,
    backend: str = "comfyui",
    fallback_to_2d_camera: bool = True,
) -> dict[str, Any]:
    """Run the complete 7-step 2D animation pipeline with automatic duration correction & re-render."""
    ep_dir = ep_dir.resolve()
    min_s, max_s, _, _ = get_duration_bounds()

    # 1. Validate agent-authored story against 10-point Story Critic
    stage_story(ep_dir)

    for render_attempt in range(1, max_duration_rerenders + 1):
        # 2 & 3. Voiceover + actual measured duration lock (45-60s)
        stage_voiceover_with_duration_lock(ep_dir)

        # 4. Storyboard locked to measured voiceover + Character bible
        stage_storyboard(ep_dir)

        # 5. Generate 2D keyframes + animate clips
        if backend == "agnes":
            stage_agnes_keyframes(ep_dir)
            stage_agnes_animate(ep_dir, fallback_to_2d_camera=fallback_to_2d_camera)
        else:
            stage_keyframes(ep_dir)
            stage_animate_2d(ep_dir)

        # 6. Local Suspense Audio Mix + Final MP4 Assembly
        stage_audio(ep_dir)
        asm = stage_assemble(ep_dir)

        # 7. Validate final MP4 duration via FFprobe/FFmpeg; auto-correct & re-render if out of 45-60s
        if min_s <= asm["duration"] <= max_s:
            qa = stage_validate(ep_dir)
            return {"status": "ok", "renderAttempt": render_attempt, "assembly": asm, "qa": qa}

        if render_attempt >= max_duration_rerenders:
            raise RuntimeError(
                f"Final rendered MP4 duration {asm['duration']:.2f}s outside strict {min_s:.0f}-{max_s:.0f}s "
                f"after {max_duration_rerenders} render attempts."
            )

        script_path = ep_dir / "script.json"
        script = json.loads(script_path.read_text(encoding="utf-8"))
        script["speed"] = compute_corrected_voice_speed(asm["duration"], float(script.get("speed", 1.08)))
        script_path.write_text(json.dumps(script, indent=2) + "\n", encoding="utf-8")

    raise RuntimeError("Unreachable pipeline exit")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Modular Local AI 2D Animation Pipeline (45-60s, No Ollama)")
    ap.add_argument("episode_dir", help="Episode directory containing script.json")
    ap.add_argument(
        "--stage",
        default="all",
        choices=[
            "all", "story", "voiceover", "storyboard", "characters",
            "keyframes", "scenes", "animate-2d",
            "agnes-keyframes", "agnes-animate",
            "audio", "assemble", "validate",
        ],
        help="Run a single modular stage or the full pipeline (default: all)",
    )
    ap.add_argument(
        "--backend",
        default="comfyui",
        choices=["comfyui", "agnes"],
        help="Visual generation backend when running --stage all (default: comfyui)",
    )
    ap.add_argument(
        "--strict-agnes-i2v",
        action="store_true",
        help="Fail instead of falling back to 2D FFmpeg camera motion if Agnes I2V queue is full",
    )
    args = ap.parse_args(argv)

    ep_dir = Path(args.episode_dir)
    if args.stage == "all":
        res = run_full_local_ai_pipeline(
            ep_dir,
            backend=args.backend,
            fallback_to_2d_camera=not args.strict_agnes_i2v,
        )
    elif args.stage == "story":
        res = stage_story(ep_dir)
    elif args.stage == "voiceover":
        res = stage_voiceover_with_duration_lock(ep_dir)
    elif args.stage == "storyboard":
        res = stage_storyboard(ep_dir)
    elif args.stage == "characters":
        res = stage_characters(ep_dir)
    elif args.stage == "keyframes":
        res = stage_keyframes(ep_dir)
    elif args.stage == "scenes":
        res = stage_scenes(ep_dir)
    elif args.stage == "animate-2d":
        res = stage_animate_2d(ep_dir)
    elif args.stage == "agnes-keyframes":
        res = stage_agnes_keyframes(ep_dir)
    elif args.stage == "agnes-animate":
        res = stage_agnes_animate(ep_dir, fallback_to_2d_camera=not args.strict_agnes_i2v)
    elif args.stage == "audio":
        stage_audio(ep_dir)
        res = {"status": "ok", "stage": "audio"}
    elif args.stage == "assemble":
        res = stage_assemble(ep_dir)
    elif args.stage == "validate":
        res = stage_validate(ep_dir)
    else:
        raise ValueError(f"Unknown stage: {args.stage}")

    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
