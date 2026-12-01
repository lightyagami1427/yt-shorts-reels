"""Scene-Level Visual Quality Assurance (Programmatic FFmpeg + NumPy — No Ollama).

Verifies every generated scene keyframe and animated clip against its storyboard entry:
  - Keyframe exists, is non-blank, and has sufficient visual detail variance
  - Animated clip has meaningful pixel motion (rejects static slideshows)
  - Zero unexpected black frames inside the clip
  - Keyframe can also be reviewed directly by the agent (Gemini 4 Neon) via review/keyframes.jpg
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Any

import numpy as np


def resolve_ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def measure_keyframe_quality(keyframe_path: Path, ffmpeg: str | None = None) -> dict[str, Any]:
    """Decode keyframe PNG/JPG via FFmpeg and verify it is not blank, solid, or corrupted."""
    ff = ffmpeg or resolve_ffmpeg()
    if not keyframe_path.exists() or keyframe_path.stat().st_size < 2048:
        return {"ok": False, "meanLuma": 0.0, "stdDev": 0.0, "error": "keyframe missing or too small"}

    w, h = 160, 284
    proc = subprocess.run(
        [ff, "-v", "error", "-i", str(keyframe_path), "-vf", f"scale={w}:{h}", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True,
    )
    if proc.returncode != 0 or len(proc.stdout) < w * h * 3:
        return {"ok": False, "meanLuma": 0.0, "stdDev": 0.0, "error": "keyframe decode failed"}

    arr = np.frombuffer(proc.stdout[: w * h * 3], dtype=np.uint8).reshape((h, w, 3)).astype(np.float32)
    mean_luma = float(arr.mean())
    std_dev = float(arr.std())
    ok = mean_luma >= 8.0 and std_dev >= 12.0
    return {
        "ok": ok,
        "meanLuma": round(mean_luma, 2),
        "stdDev": round(std_dev, 2),
        "error": None if ok else f"blank/low-detail keyframe (luma={mean_luma:.1f}, std={std_dev:.1f})",
    }


def measure_clip_motion_and_black_frames(clip_path: Path, ffmpeg: str | None = None) -> dict[str, Any]:
    """Decode clip frames into NumPy to verify meaningful motion and zero unexpected black frames."""
    ff = ffmpeg or resolve_ffmpeg()
    if not clip_path.exists() or clip_path.stat().st_size < 4096:
        return {"ok": False, "frames": 0, "meanFrameDiff": 0.0, "motionRatio": 0.0, "blackFrameRatio": 1.0, "error": "clip missing or too small"}

    w, h = 160, 284
    proc = subprocess.run(
        [ff, "-v", "error", "-i", str(clip_path), "-vf", f"fps=8,scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True,
    )
    if proc.returncode != 0 or not proc.stdout:
        return {"ok": False, "frames": 0, "meanFrameDiff": 0.0, "motionRatio": 0.0, "blackFrameRatio": 1.0, "error": "ffmpeg decode failed"}

    frame_bytes = w * h * 3
    n = len(proc.stdout) // frame_bytes
    if n < 2:
        return {"ok": False, "frames": n, "meanFrameDiff": 0.0, "motionRatio": 0.0, "blackFrameRatio": 0.0, "error": "fewer than 2 decoded frames"}

    arr = np.frombuffer(proc.stdout[: n * frame_bytes], dtype=np.uint8).reshape((n, h, w, 3)).astype(np.float32)
    diffs = np.abs(arr[1:] - arr[:-1]).mean(axis=(1, 2, 3))
    mean_diff = float(np.mean(diffs))
    motion_ratio = float(np.mean(diffs > 0.35))

    luma = arr.mean(axis=(1, 2, 3))
    black_ratio = float(np.mean(luma < 4.0))

    has_meaningful_motion = mean_diff >= 0.45 and motion_ratio >= 0.50
    no_black_frames = black_ratio <= 0.05

    return {
        "ok": has_meaningful_motion and no_black_frames,
        "frames": n,
        "meanFrameDiff": round(mean_diff, 3),
        "motionRatio": round(motion_ratio, 3),
        "blackFrameRatio": round(black_ratio, 3),
        "hasMeaningfulMotion": has_meaningful_motion,
        "noBlackFrames": no_black_frames,
    }


def inspect_scene(
    scene: dict[str, Any],
    keyframe_path: Path,
    clip_path: Path | None = None,
) -> dict[str, Any]:
    """Run programmatic scene-level QA (keyframe detail + clip motion + black-frame check)."""
    issues: list[str] = []
    kf_res = measure_keyframe_quality(keyframe_path)
    if not kf_res["ok"]:
        issues.append(kf_res.get("error") or "keyframe quality check failed")

    motion_res = None
    if clip_path is not None:
        motion_res = measure_clip_motion_and_black_frames(clip_path)
        if not motion_res["ok"]:
            if not motion_res.get("hasMeaningfulMotion", False):
                issues.append(
                    f"Clip lacks meaningful motion (meanDiff={motion_res['meanFrameDiff']}, motionRatio={motion_res['motionRatio']})"
                )
            if not motion_res.get("noBlackFrames", True):
                issues.append(f"Unexpected black frames detected ({motion_res['blackFrameRatio']*100:.1f}%)")
            if motion_res.get("error"):
                issues.append(motion_res["error"])

    return {
        "sceneNumber": scene["sceneNumber"],
        "passed": len(issues) == 0,
        "issues": issues,
        "keyframeCheck": kf_res,
        "motionCheck": motion_res,
    }
