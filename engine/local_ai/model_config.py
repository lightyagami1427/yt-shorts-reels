"""Centralized fixed local AI model configuration.

Enforces a single fixed model stack across every PC. Never silently switches or
downgrades models based on GPU specs; instead validates availability and reports
clear hardware limitation errors when a machine cannot run a required model.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_PATH = REPO_ROOT / "engine" / "models.config.json"


class ModelConfigurationError(RuntimeError):
    """Raised when the fixed model config is invalid or a silent downgrade is attempted."""


@dataclass(frozen=True)
class ModelSpec:
    key: str
    role: str
    backend: str
    model_id: str
    min_vram_gb: float
    min_ram_gb: float
    supports_cpu_offload: bool
    license: str
    required: bool
    relative_path: str | None = None
    download_url: str | None = None
    install_command: str | None = None
    voices_file: str | None = None
    voices_download_url: str | None = None
    generation_params: dict[str, Any] | None = None


def load_model_config(config_path: Path | None = None) -> dict[str, Any]:
    path = Path(config_path) if config_path else DEFAULT_CONFIG_PATH
    if not path.exists():
        raise ModelConfigurationError(f"Centralized model config missing: {path}")
    cfg = json.loads(path.read_text(encoding="utf-8"))
    policy = cfg.get("policy") or {}
    if policy.get("fixedModelStack") is not True or policy.get("allowSilentModelDowngrade") is not False:
        raise ModelConfigurationError(
            "Invalid model policy: fixedModelStack must be true and allowSilentModelDowngrade must be false."
        )
    dur = policy.get("durationSeconds") or {}
    if float(dur.get("min", 0)) != 45.0 or float(dur.get("max", 0)) != 60.0:
        raise ModelConfigurationError(
            f"Duration policy must enforce 45-60s strictly (got min={dur.get('min')}, max={dur.get('max')})."
        )
    return cfg


def _read_dotenv_var(key: str) -> str:
    env_path = REPO_ROOT / ".env"
    if not env_path.exists():
        return ""
    for line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == key:
            return v.strip().strip('"').strip("'")
    return ""


def get_service_endpoints(cfg: dict[str, Any] | None = None) -> dict[str, str]:
    cfg = cfg or load_model_config()
    svc = cfg.get("services") or {}
    comfy_url = os.environ.get("COMFYUI_URL") or _read_dotenv_var("COMFYUI_URL") or svc.get("comfyuiUrl") or "http://127.0.0.1:8188"
    return {
        "comfyui_mode": "local",
        "comfyui_url": comfy_url.rstrip("/"),
        "comfyui_dir": os.environ.get("COMFYUI_DIR") or _read_dotenv_var("COMFYUI_DIR") or svc.get("comfyuiDir") or "",
        "local_models_dir": os.environ.get("LOCAL_MODELS_DIR") or _read_dotenv_var("LOCAL_MODELS_DIR") or svc.get("localModelsDir") or "",
    }


def get_model_specs(cfg: dict[str, Any] | None = None) -> dict[str, ModelSpec]:
    cfg = cfg or load_model_config()
    specs: dict[str, ModelSpec] = {}
    for key, raw in (cfg.get("models") or {}).items():
        specs[key] = ModelSpec(
            key=key,
            role=str(raw["role"]),
            backend=str(raw["backend"]),
            model_id=str(raw["modelId"]),
            min_vram_gb=float(raw.get("minVramGb", 0.0)),
            min_ram_gb=float(raw.get("minRamGb", 4.0)),
            supports_cpu_offload=bool(raw.get("supportsCpuOffload", True)),
            license=str(raw.get("license", "unknown")),
            required=bool(raw.get("required", True)),
            relative_path=raw.get("relativePath"),
            download_url=raw.get("downloadUrl"),
            install_command=raw.get("installCommand"),
            voices_file=raw.get("voicesFile"),
            voices_download_url=raw.get("voicesDownloadUrl"),
            generation_params=raw.get("generationParams"),
        )
    return specs


def resolve_local_model_path(spec: ModelSpec, cfg: dict[str, Any] | None = None) -> Path | None:
    """Resolve the expected filesystem path for file-backed local models."""
    cfg = cfg or load_model_config()
    endpoints = get_service_endpoints(cfg)

    if spec.backend == "fluidsynth" and spec.relative_path:
        return REPO_ROOT / spec.relative_path

    if spec.backend == "kokoro":
        home = Path(os.environ.get("FACELESS_HOME", Path.home() / ".faceless-shorts"))
        return home / "kokoro" / spec.model_id

    if spec.backend == "comfyui" and spec.relative_path:
        base_candidates: list[Path] = []
        if endpoints["comfyui_dir"]:
            base_candidates.append(Path(endpoints["comfyui_dir"]))
        if endpoints["local_models_dir"]:
            base_candidates.append(Path(endpoints["local_models_dir"]))
        # Common Windows/Linux ComfyUI Desktop & Portable install roots
        base_candidates.extend([
            REPO_ROOT / "ComfyUI",
            Path.home() / "Documents" / "ComfyUI",
            Path.home() / "ComfyUI",
            Path("C:/ComfyUI"),
        ])
        for base in base_candidates:
            candidate = base / spec.relative_path
            if candidate.exists():
                return candidate
        # Default target path even if not yet downloaded
        primary_base = Path(endpoints["comfyui_dir"]) if endpoints["comfyui_dir"] else (Path.home() / "ComfyUI")
        return primary_base / spec.relative_path

    return None


def get_duration_bounds(cfg: dict[str, Any] | None = None) -> tuple[float, float, float, float]:
    """Return (min_s, max_s, target_min_s, target_max_s)."""
    cfg = cfg or load_model_config()
    d = cfg["policy"]["durationSeconds"]
    return float(d["min"]), float(d["max"]), float(d["targetMin"]), float(d["targetMax"])


def get_style_lock(cfg: dict[str, Any] | None = None) -> dict[str, str]:
    cfg = cfg or load_model_config()
    return dict(cfg["policy"]["visualStyleLock"])
