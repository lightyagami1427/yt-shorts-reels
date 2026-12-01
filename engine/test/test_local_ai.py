"""Comprehensive unit & integration tests for the upgraded Local AI 2D Animation Engine."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from scipy.io import wavfile

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from engine.local_ai.character_sheet import create_character_bible, validate_character_bible
from engine.local_ai.comfyui_client import ComfyUIClient
from engine.local_ai.hardware import (
    HardwareLimitationError,
    HardwareProfile,
    assert_model_can_run,
    evaluate_model_hardware_fit,
)
from engine.local_ai.model_config import get_duration_bounds, get_model_specs, load_model_config
from engine.local_ai.scene_qa import measure_clip_motion_and_black_frames
from engine.local_ai.story_critic import TEN_CRITIC_DIMENSIONS, deterministic_story_check, evaluate_story
from engine.local_ai.story_generator import DAILY_GENRE_POOL, pick_daily_genres
from engine.local_ai.storyboard import build_storyboard_deterministic, validate_storyboard
from engine.local_ai.video_assembler import (
    assemble_episode_video,
    compute_corrected_voice_speed,
    generate_ass_subtitles,
    measure_media_duration,
    resolve_ffmpeg,
)
from engine.tools.mix import FX, make_ambient_bed
from engine.tools.model_status import collect_model_status


def sample_v2_script() -> dict:
    return {
        "engineVersion": "2.0",
        "format": "suspense-45-60s",
        "title": "The Wardrobe Key",
        "voice": "am_michael",
        "speed": 1.08,
        "lead": 0.35,
        "gap": 0.22,
        "outro": 0.75,
        "genre": "thriller",
        "protagonist": {
            "id": "claire",
            "name": "Claire",
            "objective": "Find out who is locked inside her bedroom wardrobe before the power dies.",
            "obstacle": "The brass key in her hand does not match the lock and footsteps are getting closer.",
        },
        "characters": [
            {
                "id": "claire",
                "name": "Claire",
                "role": "protagonist",
                "ageAppearance": "late 20s",
                "face": "sharp green eyes, pale skin, small scar above left eyebrow",
                "hair": "dark auburn shoulder-length wavy hair",
                "clothing": "navy knit sweater, dark jeans, silver wristwatch",
                "bodyProportions": "slender average height",
                "colorPalette": ["navy blue", "warm copper", "pale ivory"],
                "distinguishingFeatures": "thin eyebrow scar and vintage silver wristwatch",
            }
        ],
        "props": [
            {
                "id": "brass_key",
                "name": "Tarnished Brass Key",
                "appearance": "antique brass skeleton key with a notched bow",
                "storySignificance": "Matches the inside bolt of the wardrobe, proving it was locked from inside.",
            },
            {
                "id": "wardrobe",
                "name": "Tall Oak Wardrobe",
                "appearance": "dark carved oak bedroom wardrobe with a cracked mirror door",
                "storySignificance": "Hides the twist reveal.",
            },
        ],
        "locations": [
            {
                "id": "bedroom",
                "name": "Rainy Second-Floor Bedroom",
                "visualDescription": "warm bedside lamp casting long shadows across wooden floorboards, rain streaks on tall window",
            }
        ],
        "twist": {
            "revelation": "The knocking was coming from her own future reflection trapped behind the wardrobe mirror.",
            "foreshadowingClues": [
                "The brass key had fresh scratches only on the inside teeth",
                "Her silver wristwatch was running backward in the wardrobe mirror",
            ],
            "visualPayoff": "Claire pulls open the wardrobe and stares face-to-face at herself holding the same brass key.",
        },
        "storyMeta": {
            "genre": "thriller",
            "criticScores": {d: 9 for d in TEN_CRITIC_DIMENSIONS},
        },
        "lines": [
            {
                "beat": "hook",
                "text": "Something just knocked from inside my locked bedroom wardrobe.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["wardrobe"],
                "visualAction": "Claire freezes beside her bed as the dark oak wardrobe door rattles sharply.",
            },
            {
                "beat": "protagonist_objective",
                "text": "I grabbed the tarnished brass key from my nightstand to open the door before the hallway lights died completely.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["brass_key", "wardrobe"],
                "visualAction": "Claire snatches the brass key from the nightstand and steps toward the wardrobe.",
            },
            {
                "beat": "escalation",
                "text": "But when I shoved the key into the keyhole, the brass teeth scraped against another key already turned from inside.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["brass_key", "wardrobe"],
                "visualAction": "Extreme close-up of the brass key jamming against metal inside the keyhole.",
            },
            {
                "beat": "escalation",
                "text": "Then my bedside lamp flickered, and in the cracked wardrobe mirror my silver wristwatch was ticking backward.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["wardrobe"],
                "visualAction": "The bedroom lamp flickers while Claire's reflection shows her wristwatch spinning backward.",
            },
            {
                "beat": "escalation",
                "text": "Until a breathless whisper behind the oak wood begged me not to turn the handle because whoever was outside was not me.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["wardrobe"],
                "visualAction": "Claire presses her ear to the oak door in terror as frost creeps across the mirror glass.",
            },
            {
                "beat": "twist",
                "text": "I yanked the wardrobe open anyway and found myself standing inside, trembling and clutching the exact same scratched brass key.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["wardrobe", "brass_key"],
                "visualAction": "The oak door swings wide revealing a terrified identical Claire holding the same brass key.",
            },
            {
                "beat": "ending",
                "text": "Before I could scream, she slammed the door shut from outside and locked me in the dark.",
                "locationId": "bedroom",
                "characterIds": ["claire"],
                "propIds": ["wardrobe"],
                "visualAction": "The wardrobe door slams shut into claustrophobic darkness as the lock clicks from outside.",
            },
        ],
    }


class TestLocalAIEngine(unittest.TestCase):
    def test_fixed_model_config_and_duration_policy(self):
        cfg = load_model_config()
        self.assertTrue(cfg["policy"]["fixedModelStack"])
        self.assertFalse(cfg["policy"]["allowSilentModelDowngrade"])
        self.assertFalse(cfg["policy"]["requireCloudApis"])
        self.assertFalse(cfg["policy"]["useOllama"])
        self.assertEqual(get_duration_bounds(cfg), (45.0, 60.0, 52.0, 55.0))
        specs = get_model_specs(cfg)
        for req in ("image_checkpoint", "character_ip_adapter", "character_clip_vision", "tts_voiceover"):
            self.assertIn(req, specs)

    def test_hardware_limitation_never_silently_downgrades(self):
        specs = get_model_specs()
        low_hw = HardwareProfile(
            os_name="Windows 11",
            cpu_cores=8,
            ram_total_gb=7.8,
            ram_available_gb=2.0,
            gpu_detected=True,
            gpu_name="GTX 1650",
            vram_total_gb=4.0,
            vram_free_gb=3.0,
            disk_free_gb=100.0,
            memory_mode="insufficient_vram",
            comfyui_launch_flags=["--lowvram", "--force-fp16", "--cpu-vae"],
            warnings=[],
        )
        # Locally on 4 GB VRAM, Animagine XL 3.1 must block (never silently downgrade)
        fit_local = evaluate_model_hardware_fit(specs["image_checkpoint"], low_hw, remote_comfyui=False)
        self.assertFalse(fit_local["canRun"])
        self.assertIn("NOT silently switch", fit_local["reason"])
        with self.assertRaises(HardwareLimitationError):
            assert_model_can_run(specs["image_checkpoint"], low_hw, remote_comfyui=False)

        # On Free Kaggle T4 remote ComfyUI, Animagine XL 3.1 passes cleanly
        fit_kaggle = evaluate_model_hardware_fit(specs["image_checkpoint"], low_hw, remote_comfyui=True)
        self.assertTrue(fit_kaggle["canRun"])
        self.assertEqual(fit_kaggle["mode"], "remote_kaggle_t4")

    def test_model_status_screen_collects_all_models(self):
        status = collect_model_status()
        self.assertEqual(status["totalModels"], 6)
        self.assertIn("hardware", status)
        self.assertIn("comfyui", status["services"])
        self.assertNotIn("ollama", status["services"])

    def test_daily_two_video_multi_genre_rotation(self):
        with tempfile.TemporaryDirectory() as td:
            hp = Path(td) / "history.json"
            hp.write_text(json.dumps({
                "episodes": [
                    {"slug": "ep-prev", "genre": "thriller", "setting": "apartment", "twistType": "landlord-betrayal"}
                ]
            }), encoding="utf-8")
            slate = pick_daily_genres(count=2, history_path=hp)
            self.assertEqual(slate["videosPerDay"], 2)
            picked = [s["genre"] for s in slate["selectedGenres"]]
            self.assertEqual(len(picked), 2)
            self.assertEqual(len(set(picked)), 2)
            self.assertNotIn("thriller", picked)
            for g in picked:
                self.assertIn(g, DAILY_GENRE_POOL)

    def test_story_critic_accepts_good_45_60s_and_rejects_cliches(self):
        good = sample_v2_script()
        res = evaluate_story(good, require_all_scores=True)
        self.assertTrue(res["ok"], res["issues"])

        bad = sample_v2_script()
        bad["lines"][0]["text"] = "Once upon a time there was a woman in a dark house."
        bad["lines"][-1]["text"] = "And then everything went back to normal forever."
        bad_res = deterministic_story_check(bad)
        self.assertFalse(bad_res["ok"])
        self.assertTrue(any("cliché" in i for i in bad_res["issues"]))

    def test_character_bible_and_storyboard_prop_continuity(self):
        script = sample_v2_script()
        self.assertEqual(validate_character_bible(script["characters"]), [])
        with tempfile.TemporaryDirectory() as td:
            ep = Path(td)
            bible = create_character_bible(ep, script)
            self.assertEqual(bible["characterCount"], 1)
            self.assertTrue((ep / "characters.json").exists())

            # Simulated measured 53.2s voiceover timeline across 7 lines
            n = len(script["lines"])
            step = 53.2 / n
            lines_data = {
                "duration": 53.2,
                "lines": [
                    {"i": i, "text": ln["text"], "start": round(i * step, 3), "end": round((i + 1) * step, 3)}
                    for i, ln in enumerate(script["lines"])
                ],
            }
            sb = build_storyboard_deterministic(script, lines_data, bible)
            val = validate_storyboard(sb, lines_data, script)
            self.assertTrue(val["ok"], val["errors"])
            self.assertGreaterEqual(sb["sceneCount"], 25)
            self.assertLessEqual(sb["sceneCount"], 36)
            prop_ids = {p["id"] for p in sb["propChecklist"]}
            self.assertIn("brass_key", prop_ids)
            self.assertIn("wardrobe", prop_ids)

    def test_comfyui_workflow_builders(self):
        client = ComfyUIClient(base_url="https://example.trycloudflare.com", skip_hardware_check=True)
        self.assertTrue(client.is_remote)
        wf_kf = client.build_scene_keyframe_workflow("pos", "neg", 123, reference_image_name="engine_refs/claire.png")
        self.assertEqual(wf_kf["1"]["inputs"]["ckpt_name"], "flux1-schnell-fp8.safetensors")
        self.assertEqual(wf_kf["4"]["class_type"], "EmptySD3LatentImage")
        self.assertEqual(wf_kf["5"]["inputs"]["steps"], 4)
        self.assertEqual(wf_kf["4"]["inputs"]["width"], 768)
        self.assertEqual(wf_kf["4"]["inputs"]["height"], 1344)

    def test_suspense_sfx_and_ambient_bed(self):
        for name in ("footsteps", "door_creak", "distant_breathing", "clock_ticking", "electrical_buzz", "sudden_impact", "glass_breaking"):
            self.assertIn(name, FX)
            sig = FX[name]()
            self.assertGreater(len(sig), 100)
            self.assertGreater(float(np.max(np.abs(sig))), 0.0)
        bed = make_ambient_bed(48000, "horror")
        self.assertEqual(bed.shape, (48000, 2))

    def test_duration_auto_correction_and_ffmpeg_video_assembly(self):
        self.assertGreater(compute_corrected_voice_speed(68.0, 1.05, 53.5), 1.15)
        self.assertLess(compute_corrected_voice_speed(38.0, 1.10, 53.5), 0.95)

        ff = resolve_ffmpeg()
        with tempfile.TemporaryDirectory() as td:
            ep = Path(td) / "ep_test"
            (ep / "clips").mkdir(parents=True)
            (ep / "data").mkdir(parents=True)

            # Create 3 animated test clips totaling 48.0 seconds (16s each, synthetic moving testsrc2)
            scenes = []
            for idx in range(1, 4):
                clip = ep / "clips" / f"scene_{idx:02d}.mp4"
                subprocess.run(
                    [
                        ff, "-v", "error", "-y",
                        "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=24:duration=2",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip),
                    ],
                    check=True,
                )
                scenes.append({"sceneNumber": idx, "startTime": (idx - 1) * 16.0, "endTime": idx * 16.0, "duration": 16.0})

            # Verify clip motion detector sees real motion & no black frames
            m = measure_clip_motion_and_black_frames(ep / "clips" / "scene_01.mp4", ff)
            self.assertTrue(m["ok"], m)

            # Create 48.0s stereo audio wav + words.json
            sr = 48000
            t = np.linspace(0, 48.0, sr * 48, endpoint=False)
            tone = (0.15 * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
            stereo = np.stack([tone, tone], axis=1)
            wavfile.write(ep / "data" / "mix.wav", sr, (stereo * 32767).astype(np.int16))
            words = [
                {"w": "Something", "line": 0, "s": 0.4, "e": 0.9},
                {"w": "knocked", "line": 0, "s": 1.0, "e": 1.5},
                {"w": "inside.", "line": 0, "s": 1.6, "e": 2.2},
            ]
            (ep / "data" / "words.json").write_text(json.dumps(words), encoding="utf-8")
            ass_p = generate_ass_subtitles(words, ep / "data" / "subtitles.ass")
            self.assertTrue(ass_p.exists())

            asm = assemble_episode_video(ep, {"scenes": scenes}, width=360, height=640, fps=24)
            self.assertTrue(asm["durationValid"], asm)
            self.assertGreaterEqual(asm["duration"], 45.0)
            self.assertLessEqual(asm["duration"], 60.0)
            self.assertEqual(asm["unexpectedBlackFrames"], [])
            self.assertAlmostEqual(measure_media_duration(Path(asm["outputMp4"])), asm["duration"], delta=0.2)


if __name__ == "__main__":
    unittest.main()
