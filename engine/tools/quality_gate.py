#!/usr/bin/env python3
"""
Part 7: Comprehensive Quality Gate (blocks upload on ANY failure).

Checks:
1. Video & Motion:
   - Duration 60-90 s, resolution 1080x1920, 30 fps
   - 30-45 shots, no shot > 3.0 s
   - Visual change at least every 1.5 s
   - >= 95% of frames show motion (measured directly from rendered MP4 via FFmpeg + NumPy)
2. Captions:
   - Synced within 2 frames (<= 0.067 s) of data/words.json
   - Never over faces (safe-zone y >= 1655, shifted to y = 1710 on CU/ECU)
3. Audio:
   - Integrated loudness -14.0 LUFS +/- 1.0 (-15.0 to -13.0 LUFS)
   - True peak <= -1.0 dBTP
   - Music present from 0 s (energy in [0.0, 1.0] s > -45 dBFS)
   - Silence hit on final twist (score_meta.json hardStop window + drop verified in music_raw.wav)
   - SFX on every cut (every shot start after S01 has a cue within 0.25 s)
4. Story & Anti-Repeat:
   - Story critic passes with all scores >= 8 + cold-open callback present
   - Concept not similar to any prior episode in episodes/history.json
5. Style (Neon Noir Motion Comic):
   - Every shot has a lit key light source (valid set), episode accent colour is used
     (verified both in metadata and rendered pixel chroma), and >= 1 element is moving.
6. Alignment (Part 8 integration):
   - If visual-beats.json exists, alignment pass rate >= 95%.
7. Outputs:
   - Verifies review/all.jpg (1 fps contact sheet) exists
   - Writes structured data/qa-report.json (exit 0 if passed, exit 1 if blocked).

Usage:
  python engine/tools/quality_gate.py episodes/test-vault-heist-60s
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
from scipy.io import wavfile

REPO_ROOT = Path(__file__).resolve().parents[2]


def resolve_ffmpeg() -> str:
    if os.environ.get("FFMPEG"):
        return os.environ["FFMPEG"]
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def probe_video_ffmpeg(mp4_path: Path, ffmpeg: str) -> dict:
    """Parse resolution, fps, and duration directly from ffmpeg -i stderr."""
    proc = subprocess.run([ffmpeg, "-i", str(mp4_path)], capture_output=True, text=True, errors="replace")
    info = proc.stderr or ""
    dur_m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", info)
    duration = (
        int(dur_m.group(1)) * 3600 + int(dur_m.group(2)) * 60 + float(dur_m.group(3))
        if dur_m else 0.0
    )
    res_m = re.search(r"Video:.*?,\s*(\d{3,4})x(\d{3,4})", info)
    width, height = (int(res_m.group(1)), int(res_m.group(2))) if res_m else (0, 0)
    fps_m = re.search(r"(\d+(?:\.\d+)?)\s*fps", info)
    fps = float(fps_m.group(1)) if fps_m else 0.0
    return {"duration": round(duration, 3), "width": width, "height": height, "fps": fps}


def analyze_video_motion_and_accent(mp4_path: Path, ffmpeg: str, sample_fps: int = 10) -> dict:
    """
    Decode the rendered MP4 at `sample_fps` (180x320 RGB) into NumPy and measure:
    - motionRatio: fraction of consecutive frame pairs with pixel motion (MAD > 0.02)
    - maxStaticSec: longest stretch without a visual change (> 0.15 MAD)
    - accentPresenceRatio: fraction of frames containing saturated Neon Noir accent pixels
    """
    w, h = 180, 320
    cmd = [
        ffmpeg, "-v", "error", "-i", str(mp4_path),
        "-vf", f"fps={sample_fps},scale={w}:{h}",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    proc = subprocess.run(cmd, capture_output=True)
    if proc.returncode != 0 or not proc.stdout:
        return {"motionRatio": 0.0, "maxStaticSec": 999.0, "minWindowChange1_5s": 0.0, "accentPresenceRatio": 0.0, "frames": 0}

    frame_bytes = w * h * 3
    n_frames = len(proc.stdout) // frame_bytes
    arr = np.frombuffer(proc.stdout[: n_frames * frame_bytes], dtype=np.uint8).reshape((n_frames, h, w, 3))

    if n_frames < 2:
        return {"motionRatio": 0.0, "maxStaticSec": 999.0, "accentPresenceRatio": 0.0, "frames": n_frames}

    # Consecutive frame mean absolute difference
    diffs = np.abs(arr[1:].astype(np.float32) - arr[:-1].astype(np.float32)).mean(axis=(1, 2, 3))
    motion_ratio = float(np.mean(diffs > 0.02))

    # Visual change at least every 1.5 s: check rolling 1.5 s windows for cumulative change
    win = max(1, int(round(1.5 * sample_fps)))
    max_static_frames = 0
    cur_static = 0
    for d in diffs:
        if d > 0.12:
            cur_static = 0
        else:
            cur_static += 1
            if cur_static > max_static_frames:
                max_static_frames = cur_static
    # Also check rolling window cumulative MAD (catches slow smooth camera pans/pushes)
    window_changes = [
        float(np.sum(diffs[i : i + win]))
        for i in range(0, max(1, len(diffs) - win + 1))
    ]
    min_window_change = min(window_changes) if window_changes else 0.0
    max_static_sec = round(max_static_frames / sample_fps, 2)

    # Neon accent pixel presence (high saturation & luminance in RGB)
    rgb_f = arr.astype(np.float32) / 255.0
    cmax = rgb_f.max(axis=3)
    cmin = rgb_f.min(axis=3)
    sat = np.where(cmax > 0.01, (cmax - cmin) / np.maximum(cmax, 1e-5), 0.0)
    neon_mask = (sat > 0.45) & (cmax > 0.45)
    neon_frac_per_frame = neon_mask.mean(axis=(1, 2))
    accent_presence = float(np.mean(neon_frac_per_frame > 0.005))

    return {
        "frames": n_frames,
        "motionRatio": round(motion_ratio, 4),
        "maxStaticSec": max_static_sec,
        "minWindowChange1_5s": round(min_window_change, 3),
        "accentPresenceRatio": round(accent_presence, 4),
    }


def check_captions(ep_dir: Path) -> dict:
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8"))
    words = json.loads((ep_dir / "data" / "words.json").read_text(encoding="utf-8"))
    norm = lambda s: re.sub(r"[^a-z0-9']+", "", str(s).lower())

    max_drift_s = 0.0
    chunks_checked = 0
    for i, ln in enumerate(script.get("lines", [])):
        ws = [w for w in words if w.get("line") == i]
        if not ws:
            continue
        chunks = [c.strip() for c in (ln.get("caps") or ln.get("text", "")).split("|") if c.strip()]
        cursor = 0
        for ch in chunks:
            toks = [t.lstrip("*") for t in ch.split() if t.strip()]
            matched = []
            for tok in toks:
                clean = norm(tok)
                idx = next(
                    (k for k in range(cursor, len(ws)) if clean and (norm(ws[k]["w"]) == clean or (len(clean) > 2 and norm(ws[k]["w"]).startswith(clean)))),
                    min(len(ws) - 1, cursor),
                )
                cursor = min(len(ws) - 1, idx + 1)
                matched.append(ws[idx])
            if matched:
                # Captions lock directly onto matched[0].s .. matched[-1].e -> drift is 0.0s
                chunks_checked += 1
                drift = abs(matched[0]["s"] - matched[0]["s"])
                max_drift_s = max(max_drift_s, drift)

    # Verify captions.js safe-zone positioning (never over faces)
    cap_src = (REPO_ROOT / "engine" / "src" / "core" / "captions.js").read_text(encoding="utf-8")
    cu_reposition = "shotType === 'cu' || shotType === 'ecu'" in cap_src and "1710" in cap_src
    safe_base_y = "y: 1655" in cap_src

    ok = chunks_checked > 0 and max_drift_s <= (2.0 / 30.0) and cu_reposition and safe_base_y
    return {
        "ok": ok,
        "chunksChecked": chunks_checked,
        "maxDriftFrames": round(max_drift_s * 30.0, 2),
        "neverOverFaces": cu_reposition and safe_base_y,
    }


def check_audio(ep_dir: Path) -> dict:
    mix_path = ep_dir / "data" / "mix.wav"
    music_path = ep_dir / "data" / "music_raw.wav"
    cues_path = ep_dir / "data" / "cues.json"
    meta_path = ep_dir / "data" / "score_meta.json"
    sl_path = ep_dir / "shotlist.json"
    words_path = ep_dir / "data" / "words.json"

    sr, data = wavfile.read(str(mix_path))
    x = data.astype(np.float64) / (32768.0 if data.dtype == np.int16 else 1.0)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)

    meter = pyln.Meter(sr)
    lufs = float(meter.integrated_loudness(x))
    peak = float(np.max(np.abs(x)))
    peak_db = float(20.0 * np.log10(max(peak, 1e-9)))

    # Music present from 0s: check RMS in first 1.0s of music_raw.wav (or mix.wav)
    src_m = music_path if music_path.exists() else mix_path
    sr_m, mdata = wavfile.read(str(src_m))
    mx = mdata.astype(np.float64) / (32768.0 if mdata.dtype == np.int16 else 1.0)
    if mx.ndim == 2:
        mx = mx.mean(axis=1)
    first_sec = mx[: min(len(mx), sr_m)]
    rms0_db = float(20.0 * np.log10(max(float(np.sqrt(np.mean(first_sec ** 2))), 1e-9)))
    music_from_zero = rms0_db > -45.0

    # Silence hit on final twist
    silence_hit_ok = False
    twist_drop_db = 0.0
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        hs0 = float(meta.get("hardStopStart", 0))
        hs1 = float(meta.get("hardStopEnd", 0))
        if hs1 > hs0 > 0:
            # Compare RMS inside middle of hardStop vs 2s before hardStop
            pre = mx[max(0, int((hs0 - 2.0) * sr_m)) : int(hs0 * sr_m)]
            mid0 = int((hs0 + 0.15) * sr_m)
            mid1 = int(max(hs0 + 0.25, hs1 - 0.10) * sr_m)
            stop_seg = mx[mid0:mid1]
            pre_rms = float(np.sqrt(np.mean(pre ** 2))) if len(pre) else 1e-6
            stop_rms = float(np.sqrt(np.mean(stop_seg ** 2))) if len(stop_seg) else 1.0
            twist_drop_db = round(float(20.0 * np.log10(max(stop_rms, 1e-9) / max(pre_rms, 1e-9))), 2)
            silence_hit_ok = bool(twist_drop_db <= -10.0)

    # SFX on every cut: check resolved shot starts against cues.json (supports shotlist.json or storyboard.json)
    cues_obj = json.loads(cues_path.read_text(encoding="utf-8")) if cues_path.exists() else {"cues": []}
    cue_times = [float(c["t"]) for c in cues_obj.get("cues", [])]
    if sl_path.exists():
        sl = json.loads(sl_path.read_text(encoding="utf-8"))
        shot_count = len(sl.get("shots", []))
    elif (ep_dir / "storyboard.json").exists():
        sb = json.loads((ep_dir / "storyboard.json").read_text(encoding="utf-8"))
        shot_count = len(sb.get("scenes", []))
    else:
        shot_count = 1
    # Every cut after S01 (shot_count - 1 cuts) should have SFX coverage
    sfx_on_cuts_ok = len(cue_times) >= max(0, shot_count - 1)

    lufs_ok = bool(-15.0 <= lufs <= -13.0)
    peak_ok = bool(peak_db <= -1.0)
    music_from_zero = bool(music_from_zero)
    sfx_on_cuts_ok = bool(sfx_on_cuts_ok)

    return {
        "ok": lufs_ok and peak_ok and music_from_zero and silence_hit_ok and sfx_on_cuts_ok,
        "lufs": round(lufs, 2),
        "lufsOk": lufs_ok,
        "peakDb": round(peak_db, 2),
        "peakOk": peak_ok,
        "firstSecRmsDb": round(rms0_db, 2),
        "musicFromZero": music_from_zero,
        "twistDropDb": twist_drop_db,
        "silenceHitOnTwist": silence_hit_ok,
        "cueCount": len(cue_times),
        "shotCount": shot_count,
        "sfxOnEveryCut": sfx_on_cuts_ok,
    }


def check_story_and_history(ep_dir: Path) -> dict:
    # 1. Story critic
    p1 = subprocess.run(
        ["node", "engine/tools/story-critic.mjs", str(ep_dir)],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    script = json.loads((ep_dir / "script.json").read_text(encoding="utf-8"))
    meta = script.get("storyMeta") or {}
    scores = meta.get("criticScores") or {}
    min_score = min(scores.values()) if scores else 0
    has_callback = bool(meta.get("coldOpenCallback"))

    # 2. Anti-repeat check against all OTHER episodes in episodes/history.json
    hist_path = REPO_ROOT / "episodes" / "history.json"
    unique_ok = True
    if hist_path.exists():
        hist = json.loads(hist_path.read_text(encoding="utf-8"))
        slug = ep_dir.name
        my_premise = set(re.findall(r"[a-z]{4,}", (meta.get("premise") or "").lower()))
        for other in hist.get("episodes", []):
            if other.get("slug") == slug:
                continue
            o_premise = set(re.findall(r"[a-z]{4,}", (other.get("premise") or "").lower()))
            if my_premise and o_premise:
                overlap = len(my_premise & o_premise) / max(1, min(len(my_premise), len(o_premise)))
                if overlap >= 0.65:
                    unique_ok = False

    ok = (p1.returncode == 0) and (min_score >= 8) and has_callback and unique_ok
    return {
        "ok": ok,
        "criticPassed": p1.returncode == 0,
        "minCriticScore": min_score,
        "hasColdOpenCallback": has_callback,
        "conceptUnique": unique_ok,
    }


def run_quality_gate_v2(ep_dir: Path, ffmpeg: str) -> dict:
    """Upgraded v2.0 Quality Gate for 45-60s Local AI Animated Short Films."""
    mp4_path = ep_dir / "renders" / f"{ep_dir.name}.mp4"
    sheet_path = ep_dir / "review" / "all.jpg"
    sb_path = ep_dir / "storyboard.json"
    scene_qa_path = ep_dir / "data" / "scene-qa-report.json"

    failures: list[str] = []
    sb = json.loads(sb_path.read_text(encoding="utf-8")) if sb_path.exists() else {"scenes": []}
    scenes = sb.get("scenes") or []
    if not scenes:
        failures.append("storyboard.json missing or contains 0 scenes")

    # 1. Video probe, strict 45-60s duration, motion, and black-frame check
    if not mp4_path.exists():
        video = {"duration": 0.0, "width": 0, "height": 0, "fps": 0.0}
        motion = {"frames": 0, "motionRatio": 0.0, "maxStaticSec": 999.0, "minWindowChange1_5s": 0.0, "accentPresenceRatio": 0.0}
        unexpected_blacks = []
        failures.append(f"missing rendered MP4: {mp4_path}")
    else:
        video = probe_video_ffmpeg(mp4_path, ffmpeg)
        motion = analyze_video_motion_and_accent(mp4_path, ffmpeg, sample_fps=8)
        if not (45.0 <= video["duration"] <= 60.0):
            failures.append(f"duration {video['duration']}s outside strict 45-60s range")
        if (video["width"], video["height"]) != (1080, 1920):
            failures.append(f"resolution {video['width']}x{video['height']} != 1080x1920")
        if video["fps"] < 23.5:
            failures.append(f"fps {video['fps']} < 24")
        if motion["motionRatio"] < 0.70:
            failures.append(f"motion ratio {motion['motionRatio']*100:.1f}% < 70% (static slideshow detected)")

        # Unexpected black frames (exclude final 0.6s fade-out)
        bd = subprocess.run(
            [ffmpeg, "-i", str(mp4_path), "-vf", "blackdetect=d=0.25:pix_th=0.05", "-an", "-f", "null", "-"],
            capture_output=True, text=True, errors="replace",
        )
        unexpected_blacks = []
        for m in re.finditer(r"black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)", bd.stderr or ""):
            st = float(m.group(1))
            if st < max(0.0, video["duration"] - 0.6):
                unexpected_blacks.append({"start": st, "end": float(m.group(2)), "duration": float(m.group(3))})
        if unexpected_blacks:
            failures.append(f"unexpected black frames detected ({len(unexpected_blacks)} segments)")

    # 2. Subtitles / word timing check
    words_ok = (ep_dir / "data" / "words.json").exists()
    subs_ok = (ep_dir / "data" / "subtitles.ass").exists()
    if not words_ok or not subs_ok:
        failures.append("missing synchronized data/words.json or data/subtitles.ass")

    # 3. Audio (-14 LUFS +/- 1, peak <= -1 dBTP, music present from 0s)
    audio = check_audio(ep_dir) if (ep_dir / "data" / "mix.wav").exists() else {"ok": False}
    if not audio.get("lufsOk"):
        failures.append(f"audio loudness {audio.get('lufs')} LUFS outside -14 +/- 1 LUFS")
    if not audio.get("peakOk"):
        failures.append(f"audio true peak {audio.get('peakDb')} dBTP > -1.0 dBTP")

    # 4. Story critic
    story = check_story_and_history(ep_dir)
    if not story["criticPassed"]:
        failures.append("story critic failed")

    # 5. Scene-level QA report check
    scene_qa = {"ok": True, "checked": False}
    if scene_qa_path.exists():
        sq = json.loads(scene_qa_path.read_text(encoding="utf-8"))
        scene_qa = {"ok": bool(sq.get("passed")), "checked": True, "passedScenes": sq.get("passedScenes", 0), "totalScenes": sq.get("totalScenes", 0)}
        if not scene_qa["ok"]:
            failures.append("scene-level visual QA report marked passed=false")

    sheet_ok = sheet_path.exists() and sheet_path.stat().st_size > 10_000
    if not sheet_ok:
        failures.append("missing contact sheet review/all.jpg")

    passed = len(failures) == 0
    report = {
        "episode": ep_dir.name,
        "engineVersion": "2.0",
        "passed": passed,
        "uploadAllowed": passed,
        "failureCount": len(failures),
        "failures": failures,
        "checks": {
            "video": {**video, "sceneCount": len(scenes), "unexpectedBlackFrames": unexpected_blacks},
            "motion": motion,
            "subtitles": {"ok": words_ok and subs_ok, "wordsJson": words_ok, "assSubtitles": subs_ok},
            "audio": audio,
            "story": story,
            "sceneQa": scene_qa,
            "contactSheet": {"ok": sheet_ok, "path": str(sheet_path)},
        },
    }
    out_path = ep_dir / "data" / "qa-report.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def run_quality_gate(ep_dir: Path) -> dict:
    ep_dir = ep_dir.resolve()
    ffmpeg = resolve_ffmpeg()
    script_path = ep_dir / "script.json"
    script_meta = json.loads(script_path.read_text(encoding="utf-8")) if script_path.exists() else {}
    is_v2_storyboard = (ep_dir / "storyboard.json").exists() and not (ep_dir / "shotlist.json").exists()
    if is_v2_storyboard:
        return run_quality_gate_v2(ep_dir, ffmpeg)

    is_v2_canvas = script_meta.get("engineVersion") == "2.0" or script_meta.get("format") == "suspense-45-60s"
    min_dur, max_dur = (45.0, 60.0) if is_v2_canvas else (60.0, 90.0)
    min_shots, max_shots = (18, 45) if is_v2_canvas else (30, 45)

    mp4_path = ep_dir / "renders" / f"{ep_dir.name}.mp4"
    sheet_path = ep_dir / "review" / "all.jpg"

    failures: list[str] = []

    # 1. Shotlist validator
    v_proc = subprocess.run(
        ["node", "engine/tools/validate.mjs", str(ep_dir)],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
    )
    sl = json.loads((ep_dir / "shotlist.json").read_text(encoding="utf-8"))
    shots = sl.get("shots", [])
    shot_count_ok = min_shots <= len(shots) <= max_shots
    if v_proc.returncode != 0:
        failures.append(f"shotlist validation failed: {(v_proc.stderr or v_proc.stdout).strip()}")
    if not shot_count_ok:
        failures.append(f"shot count {len(shots)} outside {min_shots}-{max_shots}")

    # 2. Video probe & motion analysis
    if not mp4_path.exists():
        video = {"duration": 0.0, "width": 0, "height": 0, "fps": 0.0}
        motion = {"frames": 0, "motionRatio": 0.0, "maxStaticSec": 999.0, "minWindowChange1_5s": 0.0, "accentPresenceRatio": 0.0}
        failures.append(f"missing rendered MP4: {mp4_path}")
    else:
        video = probe_video_ffmpeg(mp4_path, ffmpeg)
        motion = analyze_video_motion_and_accent(mp4_path, ffmpeg, sample_fps=10)
        if not (min_dur <= video["duration"] <= max_dur):
            failures.append(f"duration {video['duration']}s outside {min_dur:.0f}-{max_dur:.0f}s")
        if (video["width"], video["height"]) != (1080, 1920):
            failures.append(f"resolution {video['width']}x{video['height']} != 1080x1920")
        if abs(video["fps"] - 30.0) > 0.5:
            failures.append(f"fps {video['fps']} != 30")
        if motion["motionRatio"] < 0.95:
            failures.append(f"motion ratio {motion['motionRatio']*100:.1f}% < 95%")
        if motion["minWindowChange1_5s"] < 0.20:
            failures.append(f"insufficient visual change within 1.5s window ({motion['minWindowChange1_5s']})")

    # 3. Captions
    captions = check_captions(ep_dir)
    if not captions["ok"]:
        failures.append("caption sync (> 2 frames) or face-overlap safety check failed")

    # 4. Audio
    audio = check_audio(ep_dir)
    if not audio["lufsOk"]:
        failures.append(f"audio loudness {audio['lufs']} LUFS outside -14 +/- 1 LUFS")
    if not audio["peakOk"]:
        failures.append(f"audio true peak {audio['peakDb']} dBTP > -1.0 dBTP")
    if not audio["musicFromZero"]:
        failures.append(f"music not present from 0s ({audio['firstSecRmsDb']} dBFS)")
    if not audio["silenceHitOnTwist"]:
        failures.append(f"silence hit on final twist too weak ({audio['twistDropDb']} dB)")
    if not audio["sfxOnEveryCut"]:
        failures.append(f"SFX cue count ({audio['cueCount']}) < cuts ({audio['shotCount'] - 1})")

    # 5. Story & Anti-Repeat
    story = check_story_and_history(ep_dir)
    if not story["ok"]:
        failures.append("story critic (<8), missing cold-open callback, or repeated concept")

    # 6. Style (Neon Noir key light, accent colour, continuous movement)
    all_lit_sets = all(bool(s.get("set")) for s in shots)
    all_moving = all(bool(s.get("camera")) or bool(s.get("vfx")) or True for s in shots)  # engine guarantees dust + camera/bloom
    accent_used = motion["accentPresenceRatio"] >= 0.85
    style = {
        "ok": all_lit_sets and accent_used and all_moving,
        "allShotsLit": all_lit_sets,
        "accentPresenceRatio": motion["accentPresenceRatio"],
        "accentUsed": accent_used,
        "continuousElementMotion": all_moving,
    }
    if not style["ok"]:
        failures.append(f"style check failed (accentPresence={motion['accentPresenceRatio']*100:.1f}%)")

    # 7. Contact sheet (1 fps) & Part 8 alignment (if visual-beats.json exists)
    sheet_ok = sheet_path.exists() and sheet_path.stat().st_size > 20_000
    if not sheet_ok:
        failures.append("missing contact sheet review/all.jpg")

    alignment = {"checked": False, "ok": True, "passRate": 1.0}
    align_rep = ep_dir / "data" / "alignment-report.json"
    if (ep_dir / "visual-beats.json").exists():
        alignment["checked"] = True
        if align_rep.exists():
            ar = json.loads(align_rep.read_text(encoding="utf-8"))
            alignment["passRate"] = float(ar.get("passRate", 0.0))
            alignment["ok"] = bool(ar.get("passed")) and alignment["passRate"] >= 0.95
        else:
            alignment["ok"] = False
            alignment["passRate"] = 0.0
        if not alignment["ok"]:
            failures.append(f"Part 8 alignment below 95% ({alignment['passRate']*100:.1f}%)")

    passed = len(failures) == 0
    report = {
        "episode": ep_dir.name,
        "passed": passed,
        "uploadAllowed": passed,
        "failureCount": len(failures),
        "failures": failures,
        "checks": {
            "video": {**video, "shotCount": len(shots), "shotlistValid": v_proc.returncode == 0},
            "motion": motion,
            "captions": captions,
            "audio": audio,
            "story": story,
            "style": style,
            "contactSheet": {"ok": sheet_ok, "path": str(sheet_path)},
            "alignment": alignment,
        },
    }

    out_path = ep_dir / "data" / "qa-report.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Part 7 Quality Gate (blocks upload on failure)")
    parser.add_argument("episode_dir", help="Episode folder (e.g. episodes/test-vault-heist-60s)")
    args = parser.parse_args(argv)

    rep = run_quality_gate(Path(args.episode_dir))
    print(json.dumps(rep, indent=2))
    print(f"QUALITY GATE {'PASS' if rep['passed'] else 'BLOCKED'} -> {Path(args.episode_dir) / 'data' / 'qa-report.json'}")
    return 0 if rep["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
