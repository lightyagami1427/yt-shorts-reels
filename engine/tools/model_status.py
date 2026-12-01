#!/usr/bin/env python3
"""Local AI Model Status Inspector & Web Status Screen Server (No Ollama).

Checks every fixed local model in engine/models.config.json (SD 1.5 DreamShaper 8,
IP-Adapter Plus SD 1.5, CLIP Vision, AnimateDiff v2, Kokoro-82M, Faster-Whisper,
FluidSynth), detects GPU/VRAM/RAM, and reports exact installation or hardware status.
"""

from __future__ import annotations

import argparse
import http.server
import importlib.util
import json
import os
import shutil
import sys
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT))

from engine.local_ai.hardware import detect_hardware, evaluate_model_hardware_fit  # noqa: E402
from engine.local_ai.model_config import (  # noqa: E402
    ModelSpec,
    get_model_specs,
    get_service_endpoints,
    load_model_config,
    resolve_local_model_path,
)


def _http_json(url: str, timeout: float = 2.0) -> tuple[bool, Any]:
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return True, json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        return False, str(exc)


def _check_comfyui(url: str) -> dict[str, Any]:
    ok, data = _http_json(f"{url.rstrip('/')}/system_stats")
    if not ok:
        return {"running": False, "url": url, "system": None, "error": str(data)}
    return {"running": True, "url": url, "system": data.get("system"), "error": None}


def _check_ffmpeg() -> dict[str, Any]:
    ff = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
    if not ff:
        try:
            import imageio_ffmpeg
            ff = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            ff = None
    fp = os.environ.get("FFPROBE") or shutil.which("ffprobe")
    return {"ffmpeg": ff, "ffprobe": fp, "ready": bool(ff)}


def _check_single_model(
    spec: ModelSpec,
    cfg: dict[str, Any],
    comfy_status: dict[str, Any],
    hw: Any,
    remote_comfyui: bool = False,
) -> dict[str, Any]:
    fit = evaluate_model_hardware_fit(spec, hw, remote_comfyui=remote_comfyui)
    installed = False
    ready = False
    resolved_path: str | None = None
    status_note = ""

    if spec.backend == "comfyui":
        if remote_comfyui:
            installed = comfy_status["running"]
            ready = comfy_status["running"] and fit["canRun"]
            status_note = (
                f"Hosted on remote Kaggle/ComfyUI GPU ({comfy_status['url']})"
                if ready
                else f"Remote ComfyUI offline at {comfy_status['url']}. Run engine/tools/kaggle_comfyui_2d_server.ipynb and set COMFYUI_URL in .env."
            )
        else:
            p = resolve_local_model_path(spec, cfg)
            resolved_path = str(p) if p else None
            installed = bool(p and p.exists() and p.stat().st_size > 1_000_000)
            if installed and comfy_status["running"]:
                ready = fit["canRun"]
                status_note = "Installed & ComfyUI reachable"
            elif installed:
                ready = False
                status_note = f"Weight file found, but ComfyUI is offline at {comfy_status['url']}"
            else:
                status_note = f"Missing locally. Run engine/tools/kaggle_comfyui_2d_server.ipynb on Free Kaggle T4 (16 GB VRAM) and set COMFYUI_URL in .env."

    elif spec.backend == "kokoro":
        p = resolve_local_model_path(spec, cfg)
        resolved_path = str(p) if p else None
        voices_p = p.parent / (spec.voices_file or "voices-v1.0.bin") if p else None
        has_pkg = importlib.util.find_spec("kokoro_onnx") is not None
        installed = bool(p and p.exists() and voices_p and voices_p.exists())
        ready = installed and has_pkg and fit["canRun"]
        if ready:
            status_note = "Installed & kokoro-onnx ready"
        elif not has_pkg:
            status_note = "Python package 'kokoro-onnx' not installed (pip install kokoro-onnx)"
        else:
            status_note = "Run: python story-shorts-autopilot/scripts/voice.py --download"

    elif spec.backend == "faster_whisper":
        has_pkg = importlib.util.find_spec("faster_whisper") is not None
        installed = has_pkg
        ready = has_pkg and fit["canRun"]
        status_note = (
            "faster-whisper installed (downloads small.en locally on first run)"
            if has_pkg
            else "Python package 'faster-whisper' not installed (pip install faster-whisper)"
        )

    elif spec.backend == "fluidsynth":
        p = resolve_local_model_path(spec, cfg)
        resolved_path = str(p) if p else None
        fs_bin = next((REPO_ROOT / "assets/audio/bin").rglob("fluidsynth.exe"), None) or shutil.which("fluidsynth")
        installed = bool(p and p.exists())
        ready = installed and bool(fs_bin) and fit["canRun"]
        status_note = (
            f"SoundFont & FluidSynth ready ({fs_bin})"
            if ready
            else "Missing MuseScore_General.sf2 or fluidsynth binary"
        )

    return {
        "key": spec.key,
        "role": spec.role,
        "backend": spec.backend,
        "modelId": spec.model_id,
        "license": spec.license,
        "required": spec.required,
        "installed": installed,
        "hardwareFit": fit,
        "ready": bool(ready),
        "path": resolved_path,
        "downloadUrl": spec.download_url,
        "statusNote": status_note,
    }


def collect_model_status(config_path: Path | None = None) -> dict[str, Any]:
    cfg = load_model_config(config_path)
    endpoints = get_service_endpoints(cfg)
    hw = detect_hardware(cfg)
    comfy_url = endpoints["comfyui_url"]
    remote_comfyui = not (comfy_url.startswith("http://127.0.0.1") or comfy_url.startswith("http://localhost"))
    comfy = _check_comfyui(comfy_url)
    ff = _check_ffmpeg()

    specs = get_model_specs(cfg)
    models = [_check_single_model(spec, cfg, comfy, hw, remote_comfyui=remote_comfyui) for spec in specs.values()]

    required_models = [m for m in models if m["required"]]
    all_ready = all(m["ready"] for m in required_models) and ff["ready"]

    return {
        "schemaVersion": cfg.get("schemaVersion", "2.2.0"),
        "policy": cfg["policy"],
        "allReady": all_ready,
        "readyCount": sum(1 for m in models if m["ready"]),
        "totalModels": len(models),
        "hardware": hw.to_dict(),
        "services": {
            "comfyui": comfy,
            "ffmpeg": ff,
        },
        "models": models,
    }


def print_status_table(report: dict[str, Any]) -> None:
    hw = report["hardware"]
    print("=" * 84)
    print("LOCAL AI ANIMATION ENGINE — FIXED MODEL STATUS SCREEN (100% LOCAL · NO OLLAMA)")
    print("=" * 84)
    print(f"OS / CPU   : {hw['os_name']} ({hw['cpu_cores']} cores)")
    print(f"System RAM : {hw['ram_available_gb']:.1f} GB free / {hw['ram_total_gb']:.1f} GB total")
    print(f"GPU / VRAM : {hw['gpu_name']} ({hw['vram_free_gb']:.1f} GB free / {hw['vram_total_gb']:.1f} GB total)")
    print(f"Memory Mode: {hw['memory_mode']}  |  ComfyUI flags: {' '.join(hw['comfyui_launch_flags'])}")
    print("Policy     : Fixed local SD 1.5 + IP-Adapter + AnimateDiff stack | Story via Agent | 45-60s")
    if hw["warnings"]:
        print("\nHardware Notices:")
        for w in hw["warnings"]:
            print(f"  [!] {w}")

    print("\nServices:")
    svc = report["services"]
    print(f"  ComfyUI  : {'ONLINE' if svc['comfyui']['running'] else 'OFFLINE'} ({svc['comfyui']['url']})")
    print(f"  FFmpeg   : {'READY' if svc['ffmpeg']['ready'] else 'MISSING'} ({svc['ffmpeg']['ffmpeg'] or 'not found'})")

    print("\nFixed Local Models:")
    for m in report["models"]:
        badge = "READY" if m["ready"] else ("HW-BLOCKED" if not m["hardwareFit"]["canRun"] else ("OFFLINE" if m["installed"] else "MISSING"))
        print(f"  [{badge:10s}] {m['key']:22s} | {m['modelId']}")
        print(f"               Role  : {m['role']}")
        print(f"               Status: {m['statusNote']}")
        if not m["hardwareFit"]["canRun"]:
            print(f"               HW    : {m['hardwareFit']['reason']}")
    print("-" * 84)
    print(f"Overall Readiness: {report['readyCount']}/{report['totalModels']} models ready  ->  {'ALL READY' if report['allReady'] else 'ACTION REQUIRED'}")


def serve_status_ui(port: int = 8765) -> None:
    status_html = REPO_ROOT / "engine" / "status.html"

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path in ("/", "/index.html", "/status.html"):
                body = status_html.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(body)
            elif self.path == "/api/status":
                data = json.dumps(collect_model_status(), indent=2).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(data)
            else:
                self.send_response(404)
                self.end_headers()

        def log_message(self, fmt: str, *args: Any) -> None:
            return

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Model Status Screen running at http://127.0.0.1:{port}/  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Inspect fixed local AI models, GPU/RAM fit, and launch Model Status Screen")
    ap.add_argument("--json", action="store_true", help="Output JSON report")
    ap.add_argument("--serve", action="store_true", help="Serve the HTML Model Status Screen on localhost")
    ap.add_argument("--port", type=int, default=8765, help="Port for --serve (default: 8765)")
    args = ap.parse_args(argv)

    if args.serve:
        serve_status_ui(args.port)
        return 0

    report = collect_model_status()
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print_status_table(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
