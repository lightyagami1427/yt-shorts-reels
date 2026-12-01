"""FFmpeg Video Assembler, Synchronized Subtitle Generator & Strict 45-60s Duration Validator.

Assembles individually animated local I2V scene clips into a broadcast-ready
1080x1920 MP4 with:
- Exact voiceover timeline alignment (no black-screen padding or dead silence)
- Synchronized ASS subtitles generated from data/words.json
- Mixed suspense audio (data/mix.wav)
- FFprobe/FFmpeg validation confirming 45.0 <= duration <= 60.0s, zero unexpected
  black frames, and complete scenes
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from .model_config import get_duration_bounds


def resolve_ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def resolve_ffprobe() -> str | None:
    if os.environ.get("FFPROBE"):
        return os.environ["FFPROBE"]
    return shutil.which("ffprobe")


def measure_media_duration(media_path: Path) -> float:
    """Measure exact media duration in seconds using FFprobe (or FFmpeg fallback)."""
    fp = resolve_ffprobe()
    if fp:
        proc = subprocess.run(
            [fp, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(media_path)],
            capture_output=True,
            text=True,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return round(float(proc.stdout.strip()), 3)

    ff = resolve_ffmpeg()
    proc = subprocess.run([ff, "-i", str(media_path)], capture_output=True, text=True, errors="replace")
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr or "")
    if not m:
        raise RuntimeError(f"Could not measure duration of {media_path} using FFmpeg/FFprobe.")
    dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    return round(dur, 3)


def compute_corrected_voice_speed(
    measured_duration: float,
    current_speed: float,
    target_duration: float = 53.5,
) -> float:
    """Compute a clean Kokoro TTS speed adjustment to bring narration into the 45-60s window.

    Never pads with silence or black screens; adjusts actual speech pacing cleanly.
    """
    if measured_duration <= 0:
        return current_speed
    ratio = measured_duration / target_duration
    new_speed = current_speed * ratio
    # Keep speech natural and intelligible
    return round(max(0.88, min(1.26, new_speed)), 3)


def _ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def generate_ass_subtitles(words: list[dict[str, Any]], out_path: Path, max_words_per_chunk: int = 4) -> Path:
    """Generate clean, readable ASS subtitles synchronized directly to data/words.json."""
    header = (
        "[Script Info]\n"
        "ScriptType: v4.00+\n"
        "PlayResX: 1080\n"
        "PlayResY: 1920\n"
        "WrapStyle: 2\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        "Style: Default,Inter,64,&H00FFFFFF,&H0000D4FF,&H00080A10,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,2,70,70,220,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    events: list[str] = []
    idx = 0
    while idx < len(words):
        chunk = words[idx : idx + max_words_per_chunk]
        # Keep line boundaries clean when possible
        line_id = chunk[0].get("line")
        chunk = [w for w in chunk if w.get("line") == line_id] or chunk[:1]
        idx += len(chunk)

        start = float(chunk[0]["s"])
        end = max(start + 0.12, float(chunk[-1]["e"]))
        text = " ".join(str(w["w"]).strip() for w in chunk).replace("{", "").replace("}", "")
        events.append(f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},Default,,0,0,0,,{text}")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(header + "\n".join(events) + "\n", encoding="utf-8")
    return out_path


def detect_black_frames(mp4_path: Path, ffmpeg: str | None = None) -> list[dict[str, float]]:
    """Run FFmpeg blackdetect filter to catch unexpected black screens."""
    ff = ffmpeg or resolve_ffmpeg()
    proc = subprocess.run(
        [ff, "-i", str(mp4_path), "-vf", "blackdetect=d=0.25:pix_th=0.05", "-an", "-f", "null", "-"],
        capture_output=True,
        text=True,
        errors="replace",
    )
    hits: list[dict[str, float]] = []
    for m in re.finditer(r"black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)", proc.stderr or ""):
        hits.append({
            "start": float(m.group(1)),
            "end": float(m.group(2)),
            "duration": float(m.group(3)),
        })
    return hits


def animate_keyframe_2d_motion(
    keyframe_path: Path,
    output_clip: Path,
    duration_sec: float,
    camera_movement: str = "slow push-in",
    width: int = 1080,
    height: int = 1920,
    fps: int = 24,
) -> Path:
    """Animate a high-res 2D keyframe into a smooth 1080x1920 24fps cinematic clip using FFmpeg."""
    ff = resolve_ffmpeg()
    frames = max(12, int(round(duration_sec * fps)))
    mv = (camera_movement or "slow push-in").lower()

    # Supersample to 2x canvas before zoompan to guarantee silky-smooth subpixel camera motion
    sw, sh = width * 2, height * 2
    if "pull" in mv:
        z_expr = f"1.14-0.12*(on/{frames})"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = "ih/2-(ih/zoom/2)"
    elif "pan" in mv or "track" in mv:
        z_expr = "1.12"
        x_expr = f"(iw-iw/zoom)*(0.20+0.60*(on/{frames}))"
        y_expr = "ih/2-(ih/zoom/2)"
    elif "tilt" in mv:
        z_expr = "1.12"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = f"(ih-ih/zoom)*(0.75-0.50*(on/{frames}))"
    elif "drift" in mv or "handheld" in mv:
        z_expr = f"1.06+0.06*(on/{frames})"
        x_expr = f"iw/2-(iw/zoom/2)+sin(on*0.18)*18"
        y_expr = f"ih/2-(ih/zoom/2)+cos(on*0.14)*14"
    else:
        # slow push-in / dolly forward
        z_expr = f"1.02+0.12*(on/{frames})"
        x_expr = "iw/2-(iw/zoom/2)"
        y_expr = "ih/2-(ih/zoom/2)"

    vf = (
        f"scale={sw}:{sh}:force_original_aspect_ratio=increase,"
        f"crop={sw}:{sh},"
        f"zoompan=z='{z_expr}':x='{x_expr}':y='{y_expr}':d={frames}:s={width}x{height}:fps={fps},"
        "vignette=PI/6,"
        "format=yuv420p"
    )
    output_clip.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            ff, "-v", "error", "-y", "-loop", "1", "-i", str(keyframe_path),
            "-vf", vf, "-t", f"{duration_sec:.3f}",
            "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17",
            str(output_clip),
        ],
        check=True,
    )
    return output_clip


def animate_all_keyframes_2d(
    ep_dir: Path,
    storyboard: dict[str, Any],
    width: int = 1080,
    height: int = 1920,
    fps: int = 24,
) -> list[str]:
    """Turn every scene keyframe (keyframes/scene_XX.png) into an animated clip (clips/scene_XX.mp4)."""
    kf_dir = ep_dir / "keyframes"
    clip_dir = ep_dir / "clips"
    clip_dir.mkdir(parents=True, exist_ok=True)
    outputs: list[str] = []
    for sc in storyboard.get("scenes") or []:
        snum = int(sc["sceneNumber"])
        kf = kf_dir / f"scene_{snum:02d}.png"
        if not kf.exists():
            raise FileNotFoundError(f"Missing 2D keyframe for scene {snum}: {kf}")
        out_clip = clip_dir / f"scene_{snum:02d}.mp4"
        animate_keyframe_2d_motion(
            keyframe_path=kf,
            output_clip=out_clip,
            duration_sec=float(sc["duration"]),
            camera_movement=str(sc.get("cameraMovement", "slow push-in")),
            width=width,
            height=height,
            fps=fps,
        )
        outputs.append(str(out_clip))
    return outputs


def assemble_episode_video(
    ep_dir: Path,
    storyboard: dict[str, Any],
    output_mp4: Path | None = None,
    width: int = 1080,
    height: int = 1920,
    fps: int = 24,
) -> dict[str, Any]:
    """Assemble per-scene animated clips + audio + synchronized subtitles into final MP4."""
    ff = resolve_ffmpeg()
    clip_dir = ep_dir / "clips"
    mix_wav = ep_dir / "data" / "mix.wav"
    words_path = ep_dir / "data" / "words.json"
    out_mp4 = output_mp4 or (ep_dir / "renders" / f"{ep_dir.name}.mp4")
    out_mp4.parent.mkdir(parents=True, exist_ok=True)

    if not mix_wav.exists():
        raise FileNotFoundError(f"Mixed audio missing: {mix_wav}")

    scenes = storyboard.get("scenes") or []
    if not scenes:
        raise ValueError("Storyboard has no scenes to assemble.")

    ass_path: Path | None = None
    if words_path.exists():
        words = json.loads(words_path.read_text(encoding="utf-8"))
        if words:
            ass_path = generate_ass_subtitles(words, ep_dir / "data" / "subtitles.ass")

    with tempfile.TemporaryDirectory(prefix="anim-asm-") as tmp_str:
        tmp = Path(tmp_str)
        norm_clips: list[Path] = []
        for sc in scenes:
            snum = int(sc["sceneNumber"])
            src = clip_dir / f"scene_{snum:02d}.mp4"
            if not src.exists():
                raise FileNotFoundError(
                    f"Missing animated clip for scene {snum}: {src}. "
                    "Never substituting placeholder footage."
                )
            target_dur = max(0.3, float(sc["duration"]))
            src_dur = max(0.2, measure_media_duration(src))
            pts_scale = target_dur / src_dur
            norm_out = tmp / f"norm_{snum:02d}.mp4"

            vf = (
                f"setpts={pts_scale:.6f}*PTS,"
                f"fps={fps},"
                f"scale={width}:{height}:force_original_aspect_ratio=increase,"
                f"crop={width}:{height},"
                "format=yuv420p"
            )
            subprocess.run(
                [
                    ff, "-v", "error", "-y", "-i", str(src),
                    "-vf", vf, "-t", f"{target_dur:.3f}",
                    "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18",
                    str(norm_out),
                ],
                check=True,
            )
            norm_clips.append(norm_out)

        concat_list = tmp / "concat.txt"
        concat_list.write_text(
            "\n".join(f"file '{p.as_posix()}'" for p in norm_clips) + "\n",
            encoding="utf-8",
        )
        merged_video = tmp / "merged.mp4"
        subprocess.run(
            [ff, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(merged_video)],
            check=True,
        )

        # Final pass: burn subtitles (if available) + mux audio
        cmd = [ff, "-v", "error", "-y", "-i", str(merged_video), "-i", str(mix_wav)]
        if ass_path and ass_path.exists():
            # Escape path for FFmpeg libass filter on Windows
            esc_ass = str(ass_path).replace("\\", "/").replace(":", "\\:")
            cmd.extend(["-vf", f"ass='{esc_ass}'"])
        cmd.extend([
            "-map", "0:v:0", "-map", "1:a:0",
            "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
            str(out_mp4),
        ])
        subprocess.run(cmd, check=True)

    # Generate 1 fps contact sheet review/all.jpg
    sheet_path = ep_dir / "review" / "all.jpg"
    sheet_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            ff, "-v", "error", "-y", "-i", str(out_mp4),
            "-vf", "fps=1,scale=270:480,tile=8x8:padding=6:color=#050608",
            "-frames:v", "1", "-q:v", "2", str(sheet_path),
        ],
        check=False,
    )

    final_dur = measure_media_duration(out_mp4)
    min_s, max_s, _, _ = get_duration_bounds()
    blacks = detect_black_frames(out_mp4, ff)
    # Allow brief intentional fade-out in final 0.5s only
    unexpected_blacks = [b for b in blacks if b["start"] < max(0.0, final_dur - 0.6)]

    return {
        "outputMp4": str(out_mp4),
        "duration": final_dur,
        "durationValid": min_s <= final_dur <= max_s,
        "minDuration": min_s,
        "maxDuration": max_s,
        "sceneCount": len(scenes),
        "subtitlesEmbedded": bool(ass_path and ass_path.exists()),
        "unexpectedBlackFrames": unexpected_blacks,
        "contactSheet": str(sheet_path) if sheet_path.exists() else None,
    }
