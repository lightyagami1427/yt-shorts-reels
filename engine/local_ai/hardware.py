"""GPU & RAM hardware detection and VRAM-aware memory management.

Important design rule:
- Never silently replace or downgrade a model based on GPU specs.
- Compute the memory management strategy (normalvram / lowvram / cpu_offload_strict)
  for the FIXED model stack, and raise clear, actionable HardwareLimitationError
  explanations when the host machine cannot run a required model efficiently.
"""

from __future__ import annotations

import ctypes
import os
import platform
import shutil
import subprocess
from dataclasses import asdict, dataclass
from typing import Any

from .model_config import ModelSpec, load_model_config


class HardwareLimitationError(RuntimeError):
    """Raised when the machine lacks sufficient VRAM/RAM to run a fixed model."""


@dataclass
class HardwareProfile:
    os_name: str
    cpu_cores: int
    ram_total_gb: float
    ram_available_gb: float
    gpu_detected: bool
    gpu_name: str
    vram_total_gb: float
    vram_free_gb: float
    disk_free_gb: float
    memory_mode: str
    comfyui_launch_flags: list[str]
    warnings: list[str]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _detect_ram_gb() -> tuple[float, float]:
    """Detect total and available system RAM in GiB without requiring psutil."""
    try:
        if os.name == "nt":
            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]
            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                return (
                    round(stat.ullTotalPhys / (1024 ** 3), 2),
                    round(stat.ullAvailPhys / (1024 ** 3), 2),
                )
        else:
            meminfo = {}
            with open("/proc/meminfo", encoding="utf-8") as fh:
                for line in fh:
                    parts = line.split(":")
                    if len(parts) == 2:
                        meminfo[parts[0].strip()] = int(parts[1].strip().split()[0])
            total = meminfo.get("MemTotal", 0) / (1024 ** 2)
            avail = meminfo.get("MemAvailable", meminfo.get("MemFree", 0)) / (1024 ** 2)
            return round(total, 2), round(avail, 2)
    except Exception:
        pass
    return 0.0, 0.0


def _detect_nvidia_gpu() -> tuple[bool, str, float, float]:
    """Query nvidia-smi for GPU name, total VRAM (GiB), and free VRAM (GiB)."""
    try:
        proc = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.free",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            first_line = proc.stdout.strip().splitlines()[0]
            parts = [p.strip() for p in first_line.split(",")]
            if len(parts) >= 3:
                name = parts[0]
                total_gb = round(float(parts[1]) / 1024.0, 2)
                free_gb = round(float(parts[2]) / 1024.0, 2)
                return True, name, total_gb, free_gb
    except Exception:
        pass
    return False, "No NVIDIA CUDA GPU detected", 0.0, 0.0


def detect_hardware(cfg: dict[str, Any] | None = None) -> HardwareProfile:
    cfg = cfg or load_model_config()
    mm = cfg.get("memoryManagement") or {}
    thresholds = mm.get("vramThresholdsGb") or {}
    flags_map = mm.get("comfyuiLaunchFlagsByMode") or {}

    normal_min = float(thresholds.get("normalVramMin", 8.0))
    low_min = float(thresholds.get("lowVramMin", 4.0))
    strict_min = float(thresholds.get("strictCpuOffloadMin", 4.0))

    ram_total, ram_avail = _detect_ram_gb()
    gpu_ok, gpu_name, vram_total, vram_free = _detect_nvidia_gpu()
    disk_free = round(shutil.disk_usage(os.getcwd()).free / (1024 ** 3), 2)

    warnings: list[str] = []
    if not gpu_ok:
        mode = "cpu_only_unsupported"
        launch_flags = ["--cpu"]
        warnings.append(
            "No NVIDIA CUDA GPU detected. The fixed local SD 1.5 + AnimateDiff models require a >= 4 GB CUDA GPU; "
            "generation will be blocked rather than silently downgraded."
        )
    elif vram_total >= normal_min:
        mode = "normalvram"
        launch_flags = list(flags_map.get("normalvram", ["--normalvram"]))
    elif vram_total >= low_min:
        mode = "lowvram"
        launch_flags = list(flags_map.get("lowvram", ["--lowvram", "--force-fp16"]))
        warnings.append(
            f"GPU '{gpu_name}' has {vram_total:.1f} GB VRAM. Using ComfyUI --lowvram --force-fp16 with "
            "stage-by-stage VRAM unloading (/free). Close heavy browser tabs while rendering."
        )
    else:
        mode = "insufficient_vram"
        launch_flags = list(flags_map.get("cpu_offload_strict", ["--lowvram", "--force-fp16", "--cpu-vae"]))
        warnings.append(
            f"GPU '{gpu_name}' has only {vram_total:.1f} GB VRAM (minimum required for fixed SD 1.5 + AnimateDiff is {strict_min:.0f} GB). "
            "The engine will NOT silently switch to a lower-quality model."
        )

    if ram_total > 0 and ram_total < 7.5:
        warnings.append(
            f"System RAM is {ram_total:.1f} GB (< 7.5 GB). Close other applications to avoid Out-Of-Memory."
        )

    return HardwareProfile(
        os_name=f"{platform.system()} {platform.release()}",
        cpu_cores=os.cpu_count() or 1,
        ram_total_gb=ram_total,
        ram_available_gb=ram_avail,
        gpu_detected=gpu_ok,
        gpu_name=gpu_name,
        vram_total_gb=vram_total,
        vram_free_gb=vram_free,
        disk_free_gb=disk_free,
        memory_mode=mode,
        comfyui_launch_flags=launch_flags,
        warnings=warnings,
    )


def evaluate_model_hardware_fit(
    spec: ModelSpec,
    hw: HardwareProfile,
    remote_comfyui: bool = False,
) -> dict[str, Any]:
    """Assess whether the fixed model can run (remote Kaggle T4 ComfyUI or local PC)."""
    if spec.backend == "comfyui" and remote_comfyui:
        return {
            "canRun": True,
            "mode": "remote_kaggle_t4",
            "reason": f"Runs on remote ComfyUI GPU (e.g. Free Kaggle 16 GB T4); fixed model '{spec.model_id}' preserved.",
        }

    if spec.min_vram_gb <= 0:
        ram_ok = hw.ram_total_gb == 0 or hw.ram_total_gb >= spec.min_ram_gb
        return {
            "canRun": ram_ok,
            "mode": "local_cpu",
            "reason": "OK (local CPU-native model)" if ram_ok else (
                f"Requires >= {spec.min_ram_gb:.1f} GB RAM (detected {hw.ram_total_gb:.1f} GB)."
            ),
        }

    if not hw.gpu_detected:
        return {
            "canRun": False,
            "mode": "blocked",
            "reason": (
                f"Model '{spec.model_id}' requires a local CUDA GPU (>= {spec.min_vram_gb:.0f} GB VRAM). "
                "No CUDA GPU detected. Engine will not silently downgrade the model."
            ),
        }

    ram_ok = hw.ram_total_gb == 0 or hw.ram_total_gb >= spec.min_ram_gb
    if hw.vram_total_gb >= spec.min_vram_gb and ram_ok:
        return {
            "canRun": True,
            "mode": hw.memory_mode,
            "reason": f"OK ({hw.vram_total_gb:.1f} GB VRAM >= {spec.min_vram_gb:.0f} GB required; mode={hw.memory_mode}).",
        }

    return {
        "canRun": False,
        "mode": "insufficient_hardware",
        "reason": (
            f"Hardware limitation: '{spec.model_id}' ({spec.role}) requires >= {spec.min_vram_gb:.0f} GB VRAM "
            f"and >= {spec.min_ram_gb:.1f} GB RAM, but detected '{hw.gpu_name}' with "
            f"{hw.vram_total_gb:.1f} GB VRAM and {hw.ram_total_gb:.1f} GB RAM. "
            "To preserve visual consistency across machines, the engine will NOT silently switch to a lower-quality model."
        ),
    }


def assert_model_can_run(
    spec: ModelSpec,
    hw: HardwareProfile | None = None,
    allow_slow_offload: bool = True,
    remote_comfyui: bool = False,
) -> dict[str, Any]:
    """Raise HardwareLimitationError with a clear message if the machine cannot run `spec`."""
    hw = hw or detect_hardware()
    fit = evaluate_model_hardware_fit(spec, hw, remote_comfyui=remote_comfyui)
    if not fit["canRun"] or (not allow_slow_offload and fit["mode"] == "cpu_offload_strict"):
        raise HardwareLimitationError(fit["reason"])
    return fit
