"""Local ComfyUI API Client for Fixed SD 1.5 + IP-Adapter Plus + AnimateDiff Workflows.

Designed to run 100% locally on 4 GB+ VRAM GPUs (e.g. GTX 1650 with --lowvram --force-fp16)
and scales identically across higher-VRAM machines using one fixed model configuration:
- Character reference sheet generation (DreamShaper 8 SD 1.5)
- Scene keyframe generation with IP-Adapter Plus SD 1.5 character conditioning
- Local 2D scene animation via AnimateDiff v2 (mm_sd_v15_v2.ckpt) + img2img keyframe anchoring
- Automatic VRAM unloading via ComfyUI /free between stages
"""

from __future__ import annotations

import json
import mimetypes
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

from .hardware import assert_model_can_run, detect_hardware
from .model_config import get_model_specs, get_service_endpoints, load_model_config


class ComfyUIClientError(RuntimeError):
    """Raised when local ComfyUI is unreachable, missing models, or fails a workflow."""


class ComfyUIClient:
    def __init__(
        self,
        base_url: str | None = None,
        config_path: Path | None = None,
        skip_hardware_check: bool = False,
    ) -> None:
        self.cfg = load_model_config(config_path)
        endpoints = get_service_endpoints(self.cfg)
        self.base_url = (base_url or endpoints["comfyui_url"]).rstrip("/")
        self.specs = get_model_specs(self.cfg)
        self.skip_hardware_check = skip_hardware_check

    @property
    def is_remote(self) -> bool:
        return not (
            self.base_url.startswith("http://127.0.0.1")
            or self.base_url.startswith("http://localhost")
        )

    def _assert_ready(self, spec_keys: list[str]) -> None:
        if not self.skip_hardware_check:
            hw = detect_hardware(self.cfg)
            for k in spec_keys:
                assert_model_can_run(self.specs[k], hw, remote_comfyui=self.is_remote)
        try:
            with urllib.request.urlopen(f"{self.base_url}/system_stats", timeout=10.0) as resp:
                if resp.status != 200:
                    raise ComfyUIClientError(f"ComfyUI returned HTTP {resp.status}")
        except Exception as exc:
            raise ComfyUIClientError(
                f"ComfyUI server is not reachable at {self.base_url}. "
                "Start your Free Kaggle T4 notebook (engine/tools/kaggle_comfyui_2d_server.ipynb) "
                f"and set COMFYUI_URL in .env. Details: {exc}"
            ) from exc

    def free_vram(self) -> None:
        """Unload ComfyUI models & free VRAM between pipeline stages."""
        payload = json.dumps({"unload_models": True, "free_memory": True}).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}/free",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15.0):
                pass
        except Exception:
            pass

    def upload_image(self, image_path: Path, subfolder: str = "engine_refs") -> str:
        """Upload a local PNG/JPG into ComfyUI's input directory via multipart/form-data."""
        boundary = f"----ComfyBoundary{uuid.uuid4().hex}"
        mime = mimetypes.guess_type(str(image_path))[0] or "image/png"
        file_bytes = image_path.read_bytes()

        parts = [
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="subfolder"\r\n\r\n{subfolder}\r\n',
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n',
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="image"; filename="{image_path.name}"\r\n'
            f"Content-Type: {mime}\r\n\r\n",
        ]
        body = (
            "".join(parts).encode("utf-8")
            + file_bytes
            + f"\r\n--{boundary}--\r\n".encode("utf-8")
        )
        req = urllib.request.Request(
            f"{self.base_url}/upload/image",
            data=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            sub = data.get("subfolder") or ""
            name = data["name"]
            return f"{sub}/{name}" if sub else name

    def build_character_sheet_workflow(
        self,
        positive_prompt: str,
        negative_prompt: str,
        seed: int,
    ) -> dict[str, Any]:
        ckpt = self.specs["image_checkpoint"]
        gp = ckpt.generation_params or {}
        return {
            "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt.model_id}},
            "2": {"class_type": "CLIPTextEncode", "inputs": {"text": positive_prompt, "clip": ["1", 1]}},
            "3": {"class_type": "CLIPTextEncode", "inputs": {"text": negative_prompt, "clip": ["1", 1]}},
            "4": {"class_type": "EmptyLatentImage", "inputs": {"width": 512, "height": 512, "batch_size": 1}},
            "5": {
                "class_type": "KSampler",
                "inputs": {
                    "seed": int(seed),
                    "steps": int(gp.get("steps", 24)),
                    "cfg": float(gp.get("cfg", 7.0)),
                    "sampler_name": str(gp.get("sampler", "dpmpp_2m")),
                    "scheduler": str(gp.get("scheduler", "karras")),
                    "denoise": 1.0,
                    "model": ["1", 0],
                    "positive": ["2", 0],
                    "negative": ["3", 0],
                    "latent_image": ["4", 0],
                },
            },
            "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
            "7": {"class_type": "SaveImage", "inputs": {"filename_prefix": "char_sheet", "images": ["6", 0]}},
        }

    def build_scene_keyframe_workflow(
        self,
        positive_prompt: str,
        negative_prompt: str,
        seed: int,
        reference_image_name: str | None = None,
        ip_adapter_weight: float = 0.35,
    ) -> dict[str, Any]:
        ckpt = self.specs["image_checkpoint"]
        ipa = self.specs.get("character_ip_adapter")
        clipv = self.specs.get("character_clip_vision")
        gp = ckpt.generation_params or {}
        is_flux = "flux" in ckpt.model_id.lower()

        latent_class = "EmptySD3LatentImage" if is_flux else "EmptyLatentImage"
        wf: dict[str, Any] = {
            "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt.model_id}},
            "2": {"class_type": "CLIPTextEncode", "inputs": {"text": positive_prompt, "clip": ["1", 1]}},
            "3": {"class_type": "CLIPTextEncode", "inputs": {"text": "" if is_flux else negative_prompt, "clip": ["1", 1]}},
            "4": {
                "class_type": latent_class,
                "inputs": {
                    "width": int(gp.get("width", 768)),
                    "height": int(gp.get("height", 1344)),
                    "batch_size": 1,
                },
            },
        }

        model_ref: list[Any] = ["1", 0]
        if reference_image_name and not is_flux and ipa and clipv:
            wf["10"] = {"class_type": "LoadImage", "inputs": {"image": reference_image_name}}
            wf["11"] = {"class_type": "CLIPVisionLoader", "inputs": {"clip_name": clipv.model_id}}
            wf["12"] = {"class_type": "IPAdapterModelLoader", "inputs": {"ipadapter_file": ipa.model_id}}
            wf["13"] = {
                "class_type": "IPAdapterAdvanced",
                "inputs": {
                    "weight": float(ip_adapter_weight),
                    "weight_type": "style and composition",
                    "combine_embeds": "concat",
                    "start_at": 0.0,
                    "end_at": 0.80,
                    "embeds_scaling": "V only",
                    "ipadapter": ["12", 0],
                    "clip_vision": ["11", 0],
                    "image": ["10", 0],
                    "model": ["1", 0],
                },
            }
            model_ref = ["13", 0]

        wf["5"] = {
            "class_type": "KSampler",
            "inputs": {
                "seed": int(seed),
                "steps": int(gp.get("steps", 24)),
                "cfg": float(gp.get("cfg", 7.0)),
                "sampler_name": str(gp.get("sampler", "dpmpp_2m")),
                "scheduler": str(gp.get("scheduler", "karras")),
                "denoise": 1.0,
                "model": model_ref,
                "positive": ["2", 0],
                "negative": ["3", 0],
                "latent_image": ["4", 0],
            },
        }
        wf["6"] = {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}}
        wf["7"] = {"class_type": "SaveImage", "inputs": {"filename_prefix": "scene_kf", "images": ["6", 0]}}
        return wf

    def build_animatediff_workflow(
        self,
        keyframe_image_name: str,
        motion_prompt: str,
        negative_prompt: str,
        duration_sec: float,
        seed: int,
    ) -> dict[str, Any]:
        """Build a 4 GB VRAM-safe SD 1.5 + IP-Adapter + AnimateDiff v2 scene clip workflow."""
        ckpt = self.specs["image_checkpoint"]
        ipa = self.specs["character_ip_adapter"]
        clipv = self.specs["character_clip_vision"]
        ad = self.specs["animatediff_motion"]
        gp = ad.generation_params or {}

        fps = int(gp.get("fps", 8))
        w = int(gp.get("width", 384))
        h = int(gp.get("height", 672))
        frame_count = int(gp.get("frameCount", 16))

        return {
            "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt.model_id}},
            "2": {"class_type": "LoadImage", "inputs": {"image": keyframe_image_name}},
            "3": {"class_type": "CLIPVisionLoader", "inputs": {"clip_name": clipv.model_id}},
            "4": {"class_type": "IPAdapterModelLoader", "inputs": {"ipadapter_file": ipa.model_id}},
            "5": {
                "class_type": "IPAdapterAdvanced",
                "inputs": {
                    "weight": 0.80,
                    "weight_type": "linear",
                    "combine_embeds": "concat",
                    "start_at": 0.0,
                    "end_at": 0.90,
                    "embeds_scaling": "V only",
                    "ipadapter": ["4", 0],
                    "clip_vision": ["3", 0],
                    "image": ["2", 0],
                    "model": ["1", 0],
                },
            },
            "6": {
                "class_type": "ADE_StandardUniformContextOptions",
                "inputs": {
                    "context_length": int(gp.get("contextLength", 16)),
                    "context_stride": 1,
                    "context_overlap": int(gp.get("contextOverlap", 4)),
                },
            },
            "7": {
                "class_type": "ADE_AnimateDiffLoaderWithContext",
                "inputs": {
                    "model": ["5", 0],
                    "model_name": ad.model_id,
                    "beta_schedule": "autoselect",
                    "context_options": ["6", 0],
                },
            },
            "8": {"class_type": "CLIPTextEncode", "inputs": {"text": motion_prompt, "clip": ["1", 1]}},
            "9": {"class_type": "CLIPTextEncode", "inputs": {"text": negative_prompt, "clip": ["1", 1]}},
            "10": {
                "class_type": "EmptyLatentImage",
                "inputs": {"width": w, "height": h, "batch_size": frame_count},
            },
            "11": {
                "class_type": "KSampler",
                "inputs": {
                    "seed": int(seed),
                    "steps": int(gp.get("steps", 20)),
                    "cfg": float(gp.get("cfg", 7.0)),
                    "sampler_name": str(gp.get("sampler", "dpmpp_2m")),
                    "scheduler": str(gp.get("scheduler", "karras")),
                    "denoise": 1.0,
                    "model": ["7", 0],
                    "positive": ["8", 0],
                    "negative": ["9", 0],
                    "latent_image": ["10", 0],
                },
            },
            "12": {"class_type": "VAEDecode", "inputs": {"samples": ["11", 0], "vae": ["1", 2]}},
            "13": {
                "class_type": "VHS_VideoCombine",
                "inputs": {
                    "images": ["12", 0],
                    "frame_rate": fps,
                    "loop_count": 0,
                    "filename_prefix": "scene_clip",
                    "format": "video/h264-mp4",
                    "pingpong": False,
                    "save_output": True,
                },
            },
        }

    def _queue_and_wait(self, workflow: dict[str, Any], timeout_sec: float = 900.0) -> dict[str, Any]:
        client_id = uuid.uuid4().hex
        payload = json.dumps({"prompt": workflow, "client_id": client_id}).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}/prompt",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30.0) as resp:
            res = json.loads(resp.read().decode("utf-8"))
        prompt_id = res["prompt_id"]

        deadline = time.time() + timeout_sec
        while time.time() < deadline:
            with urllib.request.urlopen(f"{self.base_url}/history/{prompt_id}", timeout=15.0) as resp:
                hist = json.loads(resp.read().decode("utf-8"))
            if prompt_id in hist:
                return hist[prompt_id]
            time.sleep(1.5)
        raise ComfyUIClientError(f"ComfyUI workflow {prompt_id} timed out after {timeout_sec:.0f}s")

    def _download_first_output(self, history_item: dict[str, Any], output_path: Path, media_key: str) -> Path:
        outputs = history_item.get("outputs") or {}
        for node_out in outputs.values():
            items = node_out.get(media_key) or node_out.get("videos") or []
            if items:
                item = items[0]
                qs = urllib.parse.urlencode({
                    "filename": item["filename"],
                    "subfolder": item.get("subfolder", ""),
                    "type": item.get("type", "output"),
                })
                output_path.parent.mkdir(parents=True, exist_ok=True)
                with urllib.request.urlopen(f"{self.base_url}/view?{qs}", timeout=60.0) as resp:
                    output_path.write_bytes(resp.read())
                return output_path
        raise ComfyUIClientError(f"ComfyUI completed without producing any '{media_key}' output.")

    def generate_character_sheet(
        self,
        positive_prompt: str,
        negative_prompt: str,
        seed: int,
        output_path: Path,
    ) -> Path:
        self._assert_ready(["image_checkpoint"])
        wf = self.build_character_sheet_workflow(positive_prompt, negative_prompt, seed)
        hist = self._queue_and_wait(wf)
        return self._download_first_output(hist, output_path, "images")

    def generate_scene_keyframe(
        self,
        positive_prompt: str,
        negative_prompt: str,
        seed: int,
        output_path: Path,
        reference_image_path: Path | None = None,
    ) -> Path:
        is_flux = "flux" in self.specs["image_checkpoint"].model_id.lower()
        req_models = ["image_checkpoint"]
        ref_name = None
        if reference_image_path and reference_image_path.exists() and not is_flux:
            req_models.extend(["character_ip_adapter", "character_clip_vision"])
        self._assert_ready(req_models)
        if reference_image_path and reference_image_path.exists() and not is_flux:
            ref_name = self.upload_image(reference_image_path)
        wf = self.build_scene_keyframe_workflow(positive_prompt, negative_prompt, seed, ref_name)
        hist = self._queue_and_wait(wf)
        return self._download_first_output(hist, output_path, "images")

    def animate_scene_i2v(
        self,
        keyframe_path: Path,
        motion_prompt: str,
        negative_prompt: str,
        duration_sec: float,
        seed: int,
        output_path: Path,
    ) -> Path:
        self._assert_ready(["image_checkpoint", "character_ip_adapter", "character_clip_vision", "animatediff_motion"])
        kf_name = self.upload_image(keyframe_path, subfolder="engine_keyframes")
        wf = self.build_animatediff_workflow(kf_name, motion_prompt, negative_prompt, duration_sec, seed)
        hist = self._queue_and_wait(wf, timeout_sec=1200.0)
        return self._download_first_output(hist, output_path, "gifs")
