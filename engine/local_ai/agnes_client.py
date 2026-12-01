"""Agnes AI API Client for Strictly 2D Keyframes (T2I) & Character Animation (I2V).

Uses Agnes AI's OpenAI-compatible hub (https://apihub.agnes-ai.com/v1):
  - Text-to-Image:  POST /v1/images/generations  (model: agnes-image-2.5-flash, 9:16)
  - Image-to-Video: POST /v1/videos              (model: agnes-video-2.5-flash or agnes-video-2.5,
                                                  mode: "keyframe", first_frame, size: "720P")
  - Status Poll:    GET  /v1/videos/{id}         (fallback: GET /agnesapi?video_id=...&model_name=...)

Reads AGNES_API_KEY and AGNES_BASE_URL from environment or repo .env file.
"""

from __future__ import annotations

import base64
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BASE_URL = "https://apihub.agnes-ai.com/v1"
DEFAULT_IMAGE_MODEL = "agnes-image-2.5-flash"
DEFAULT_VIDEO_MODEL = "agnes-video-2.5-flash"

STRICT_2D_IMAGE_SUFFIX = (
    "strictly hand-drawn 2D graphic novel anime animation still, single full frame, "
    "crisp bold black ink outlines, flat 2-tone cel shading, atmospheric painted 2D background, "
    "no text, no captions, no comic panels, not 3D, not CGI, not photorealistic"
)

STRICT_2D_MOTION_PREFIX = (
    "Strictly 2D hand-drawn graphic novel anime animation, preserving exact flat 2-tone cel shading "
    "and crisp black ink outlines throughout. "
)

STRICT_2D_MOTION_SUFFIX = (
    " Maintain 2D cel animation look and character identity throughout, no 3D render, no photorealism."
)


class AgnesAPIError(RuntimeError):
    """Raised when Agnes AI returns an API or network error."""

    def __init__(self, message: str, status_code: int | None = None, error_code: str | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code


def _load_dotenv(env_path: Path | None = None) -> dict[str, str]:
    path = env_path or (REPO_ROOT / ".env")
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


class AgnesAIClient:
    """Client for Agnes AI 2D keyframe generation and keyframe-anchored I2V animation."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        image_model: str | None = None,
        video_model: str | None = None,
        env_path: Path | None = None,
    ) -> None:
        dotenv = _load_dotenv(env_path)
        self.api_key = api_key or os.environ.get("AGNES_API_KEY") or dotenv.get("AGNES_API_KEY", "")
        self.base_url = (
            base_url
            or os.environ.get("AGNES_BASE_URL")
            or dotenv.get("AGNES_BASE_URL")
            or DEFAULT_BASE_URL
        ).rstrip("/")
        self.image_model = (
            image_model
            or os.environ.get("AGNES_IMAGE_MODEL")
            or dotenv.get("AGNES_IMAGE_MODEL")
            or DEFAULT_IMAGE_MODEL
        )
        self.video_model = (
            video_model
            or os.environ.get("AGNES_VIDEO_MODEL")
            or dotenv.get("AGNES_VIDEO_MODEL")
            or DEFAULT_VIDEO_MODEL
        )
        if not self.api_key:
            raise AgnesAPIError(
                "AGNES_API_KEY is not set. Add AGNES_API_KEY=... to yt-shorts-reels/.env or environment."
            )

    def _request_json(
        self,
        url: str,
        payload: dict[str, Any] | None = None,
        method: str = "POST",
        timeout: float = 120.0,
    ) -> dict[str, Any]:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "User-Agent": "AgnesShortsEngine/1.0",
        }
        if data is not None:
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            err_code = None
            try:
                err_code = json.loads(body).get("code")
            except Exception:
                pass
            raise AgnesAPIError(
                f"HTTP {exc.code} {method} {url}: {body[:600]}",
                status_code=exc.code,
                error_code=err_code,
            ) from exc
        except Exception as exc:
            raise AgnesAPIError(f"Request failed for {method} {url}: {exc}") from exc

    def _download(self, url: str, dest: Path, auth: bool = False) -> Path:
        headers = {"User-Agent": "AgnesShortsEngine/1.0"}
        if auth:
            headers["Authorization"] = f"Bearer {self.api_key}"
        req = urllib.request.Request(url, headers=headers, method="GET")
        dest.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(req, timeout=180.0) as resp:
            dest.write_bytes(resp.read())
        return dest

    def list_models(self) -> list[str]:
        res = self._request_json(f"{self.base_url}/models", None, method="GET", timeout=30.0)
        items = res.get("data") or []
        return [str(m.get("id", m)) if isinstance(m, dict) else str(m) for m in items]

    def generate_scene_keyframe(
        self,
        positive_prompt: str,
        output_path: Path,
        aspect_ratio: str = "9:16",
        size: str = "1K",
        enforce_2d: bool = True,
    ) -> tuple[Path, str | None]:
        """Generate a strict-2D 9:16 keyframe via Agnes Text-to-Image.

        Returns (saved_path, remote_url_if_available).
        """
        prompt = positive_prompt.strip()
        if enforce_2d and "not 3d" not in prompt.lower():
            prompt = f"{prompt}, {STRICT_2D_IMAGE_SUFFIX}"

        payload = {
            "model": self.image_model,
            "prompt": prompt,
            "aspect_ratio": aspect_ratio,
            "size": size,
            "response_format": "url",
        }
        res = self._request_json(
            f"{self.base_url}/images/generations",
            payload=payload,
            method="POST",
            timeout=120.0,
        )
        data = res.get("data") or []
        if not data:
            raise AgnesAPIError(f"Agnes T2I returned no image data: {json.dumps(res)[:500]}")

        item = data[0]
        output_path.parent.mkdir(parents=True, exist_ok=True)
        remote_url = item.get("url")
        if remote_url:
            self._download(remote_url, output_path)
            return output_path, remote_url
        if item.get("b64_json"):
            output_path.write_bytes(base64.b64decode(item["b64_json"]))
            return output_path, None
        raise AgnesAPIError(f"Agnes T2I item missing both 'url' and 'b64_json': {json.dumps(item)[:400]}")

    def generate_pose_variant(
        self,
        base_image_path: Path,
        pose_instruction: str,
        output_path: Path,
        aspect_ratio: str = "9:16",
        size: str = "1K",
    ) -> tuple[Path, str | None]:
        """Generate a pixel-consistent 2D pose/expression variant (blink, mouth open, head turn, hand move)
        from a base keyframe using Agnes Image-to-Image (agnes-image-2.5-flash).
        """
        ref_uri = self._encode_image_data_uri(base_image_path)
        prompt = (
            "Keep the exact same 2D anime character, hair, clothing, background, lighting, camera framing, "
            "and crisp black ink 2-tone cel-shaded 2D graphic novel art style as the reference image. "
            f"Change ONLY the following acting detail: {pose_instruction.strip()}. "
            "Strictly 2D hand-drawn anime frame, no text, no 3D, no CGI."
        )
        payload = {
            "model": self.image_model,
            "prompt": prompt,
            "aspect_ratio": aspect_ratio,
            "size": size,
            "response_format": "url",
            "image": [ref_uri],
        }
        res = self._request_json(
            f"{self.base_url}/images/generations",
            payload=payload,
            method="POST",
            timeout=120.0,
        )
        data = res.get("data") or []
        if not data:
            raise AgnesAPIError(f"Agnes I2I returned no image data: {json.dumps(res)[:500]}")
        item = data[0]
        output_path.parent.mkdir(parents=True, exist_ok=True)
        remote_url = item.get("url")
        if remote_url:
            self._download(remote_url, output_path)
            return output_path, remote_url
        if item.get("b64_json"):
            output_path.write_bytes(base64.b64decode(item["b64_json"]))
            return output_path, None
        raise AgnesAPIError(f"Agnes I2I item missing url/b64_json: {json.dumps(item)[:400]}")

    def _encode_image_data_uri(self, image_path: Path) -> str:
        ext = image_path.suffix.lower().lstrip(".")
        mime = "image/jpeg" if ext in ("jpg", "jpeg") else "image/png"
        b64 = base64.b64encode(image_path.read_bytes()).decode("ascii")
        return f"data:{mime};base64,{b64}"

    def animate_keyframe_i2v(
        self,
        keyframe_path: Path,
        motion_prompt: str,
        output_path: Path,
        seconds: int = 5,
        size: str = "720P",
        last_frame_path: Path | None = None,
        first_frame_url: str | None = None,
        max_queue_retries: int = 5,
        retry_delay_sec: float = 8.0,
        poll_timeout_sec: float = 300.0,
    ) -> Path:
        """Animate a 2D keyframe into a live 2D MP4 clip using Agnes Image-to-Video (mode='keyframe').

        Note: In Agnes keyframe mode, aspect_ratio MUST NOT be sent — output follows the input keyframe.
        On agnes-video-2.5-flash, size must be '720P'.
        """
        prompt = motion_prompt.strip()
        if "2d" not in prompt.lower():
            prompt = f"{STRICT_2D_MOTION_PREFIX}{prompt}{STRICT_2D_MOTION_SUFFIX}"

        first_frame = first_frame_url or self._encode_image_data_uri(keyframe_path)
        effective_size = "720P" if "flash" in self.video_model.lower() else size
        payload: dict[str, Any] = {
            "model": self.video_model,
            "mode": "keyframe",
            "prompt": prompt,
            "seconds": str(int(seconds)),
            "size": effective_size,
            "first_frame": first_frame,
        }
        if last_frame_path and last_frame_path.exists():
            payload["last_frame"] = self._encode_image_data_uri(last_frame_path)

        create_res: dict[str, Any] | None = None
        last_exc: Exception | None = None
        for attempt in range(1, max(1, max_queue_retries) + 1):
            try:
                create_res = self._request_json(
                    f"{self.base_url}/videos",
                    payload=payload,
                    method="POST",
                    timeout=120.0,
                )
                break
            except AgnesAPIError as exc:
                last_exc = exc
                if exc.status_code == 503 or exc.error_code == "video_queue_full":
                    if attempt < max_queue_retries:
                        time.sleep(retry_delay_sec)
                        continue
                raise

        if create_res is None:
            raise AgnesAPIError(f"Agnes I2V failed after {max_queue_retries} queue retries: {last_exc}")

        vid_id = create_res.get("id") or create_res.get("video_id") or create_res.get("task_id")
        if not vid_id:
            raise AgnesAPIError(f"Agnes I2V create response missing video id: {json.dumps(create_res)[:500]}")

        deadline = time.time() + poll_timeout_sec
        video_url: str | None = None
        while time.time() < deadline:
            time.sleep(5.0)
            try:
                st = self._request_json(f"{self.base_url}/videos/{vid_id}", None, method="GET", timeout=30.0)
            except AgnesAPIError:
                alt_base = self.base_url.rsplit("/v1", 1)[0]
                qs = urllib.parse.urlencode({"video_id": vid_id, "model_name": self.video_model})
                st = self._request_json(f"{alt_base}/agnesapi?{qs}", None, method="GET", timeout=30.0)

            status = str(st.get("status") or st.get("state") or "").lower()
            if status in ("completed", "succeeded", "success", "done"):
                video_url = (
                    st.get("url")
                    or st.get("video_url")
                    or (st.get("metadata") or {}).get("url")
                    or (st.get("output") or {}).get("url")
                    or (st.get("data") or {}).get("url")
                )
                break
            if status in ("failed", "error", "cancelled"):
                raise AgnesAPIError(f"Agnes I2V task {vid_id} failed: {json.dumps(st)[:600]}")

        if video_url:
            return self._download(video_url, output_path, auth=False)

        # Fallback: OpenAI-style /v1/videos/{id}/content binary endpoint
        return self._download(f"{self.base_url}/videos/{vid_id}/content", output_path, auth=True)
