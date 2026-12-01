"""Clip-by-Clip Local Scene Keyframe & AnimateDiff Generator with QA Regeneration Loop (No Ollama).

Generates:
  1. Character reference sheets (ComfyUI + DreamShaper 8 SD 1.5)
  2. Individual scene keyframes conditioned on character reference sheets (IP-Adapter Plus SD 1.5)
  3. Individual animated scene clips via local AnimateDiff v2
  4. Programmatic Scene-Level QA (keyframe detail + clip motion + black-frame check) with auto-regeneration

Frees VRAM cleanly (/free) between stages so 4 GB VRAM GPUs never OOM.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .character_sheet import generate_character_sheets
from .comfyui_client import ComfyUIClient
from .scene_qa import inspect_scene


def generate_and_verify_scenes(
    ep_dir: Path,
    script: dict[str, Any],
    storyboard: dict[str, Any],
    comfy: ComfyUIClient | None = None,
    max_scene_retries: int = 3,
) -> dict[str, Any]:
    comfy_client = comfy or ComfyUIClient()

    # Stage A: Generate Character Reference Sheets first
    char_bible = generate_character_sheets(ep_dir, script, comfy_client)
    comfy_client.free_vram()
    ref_by_char = {c["id"]: ep_dir / c["referenceImage"] for c in char_bible["characters"]}

    kf_dir = ep_dir / "keyframes"
    clip_dir = ep_dir / "clips"
    kf_dir.mkdir(parents=True, exist_ok=True)
    clip_dir.mkdir(parents=True, exist_ok=True)

    qa_results: list[dict[str, Any]] = []

    for scene in storyboard["scenes"]:
        snum = int(scene["sceneNumber"])
        kf_path = kf_dir / f"scene_{snum:02d}.png"
        clip_path = clip_dir / f"scene_{snum:02d}.mp4"

        ref_path: Path | None = None
        for cid in scene.get("characters") or []:
            if cid in ref_by_char and ref_by_char[cid].exists():
                ref_path = ref_by_char[cid]
                break

        pos_prompt = scene["imagePrompt"]
        neg_prompt = scene["negativePrompt"]
        motion_prompt = scene["motionPrompt"]
        duration_sec = float(scene["duration"])

        passed = False
        last_qa: dict[str, Any] = {}
        for attempt in range(1, max_scene_retries + 1):
            seed = 70000 + snum * 101 + attempt * 37
            comfy_client.generate_scene_keyframe(
                positive_prompt=pos_prompt,
                negative_prompt=neg_prompt,
                seed=seed,
                output_path=kf_path,
                reference_image_path=ref_path,
            )
            comfy_client.free_vram()

            comfy_client.animate_scene_i2v(
                keyframe_path=kf_path,
                motion_prompt=motion_prompt,
                negative_prompt=neg_prompt,
                duration_sec=duration_sec,
                seed=seed + 13,
                output_path=clip_path,
            )
            comfy_client.free_vram()

            qa = inspect_scene(scene=scene, keyframe_path=kf_path, clip_path=clip_path)
            qa["attempts"] = attempt
            last_qa = qa

            if qa["passed"]:
                passed = True
                break

            motion_prompt = f"{scene['motionPrompt']}, stronger visible character and camera motion"

        qa_results.append(last_qa)
        if not passed:
            report_path = ep_dir / "data" / "scene-qa-report.json"
            report_path.parent.mkdir(parents=True, exist_ok=True)
            report_path.write_text(json.dumps({"passed": False, "scenes": qa_results}, indent=2) + "\n", encoding="utf-8")
            raise RuntimeError(
                f"Scene {snum} failed visual QA after {max_scene_retries} attempts: "
                f"{'; '.join(last_qa.get('issues', []))}. Refusing to render with failed scene."
            )

    report = {
        "episode": ep_dir.name,
        "passed": True,
        "totalScenes": len(qa_results),
        "passedScenes": sum(1 for r in qa_results if r["passed"]),
        "scenes": qa_results,
    }
    report_path = ep_dir / "data" / "scene-qa-report.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report
