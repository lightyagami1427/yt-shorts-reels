# Local AI Animation Engine — 100% Local Setup Guide (GTX 1650 4 GB VRAM Ready, No Ollama)

This engine runs **100% locally at \$0** with a **single fixed model stack** (`engine/models.config.json`) designed to fit **4 GB VRAM + 8 GB RAM** (`--lowvram --force-fp16`) while delivering consistent 2D cinematic visuals across machines.

- **Story, 10-Point Story Critique & Direction:** Authored directly with your AI assistant (e.g. Gemini 4 Neon) into `script.json` — **no Ollama required**.
- **Character Sheets, Scene Keyframes & 2D Animation:** Local **ComfyUI** running **SD 1.5 (`DreamShaper 8`) + IP-Adapter Plus (SD 1.5) + AnimateDiff v2**.
- **Voiceover, Subtitles & Suspense Score:** Local **Kokoro-82M ONNX**, **Faster-Whisper (`small.en`)**, and **FluidSynth + MuseScore General**.

---

## 1. Check Your Model Status Screen

```powershell
# Terminal status table
python engine/tools/model_status.py

# Interactive Web Model Status Screen (http://127.0.0.1:8765)
python engine/tools/model_status.py --serve
```

---

## 2. Install Local ComfyUI & Custom Nodes

1. Install [ComfyUI](https://github.com/comfyanonymous/ComfyUI) (e.g., to `C:\ComfyUI` or `%USERPROFILE%\ComfyUI`).
2. Install these 3 custom nodes into `ComfyUI/custom_nodes/`:
   - `ComfyUI_IPAdapter_plus` (character reference conditioning)
   - `ComfyUI-AnimateDiff-Evolved` (SD 1.5 2D motion animation)
   - `ComfyUI-VideoHelperSuite` (MP4 clip export)
3. Download the **4 fixed ComfyUI model weights**:

| Model Key | File Name | Target Directory | Download URL |
| --- | --- | --- | --- |
| `image_checkpoint` | `dreamshaper_8.safetensors` | `ComfyUI/models/checkpoints/` | https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors |
| `character_ip_adapter` | `ip-adapter-plus_sd15.safetensors` | `ComfyUI/models/ipadapter/` | https://huggingface.co/h94/IP-Adapter/resolve/main/models/ip-adapter-plus_sd15.safetensors |
| `character_clip_vision` | `CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors` | `ComfyUI/models/clip_vision/` | https://huggingface.co/h94/IP-Adapter/resolve/main/models/image_encoder/model.safetensors |
| `animatediff_motion` | `mm_sd_v15_v2.ckpt` | `ComfyUI/models/animatediff_models/` | https://huggingface.co/guoyww/animatediff/resolve/main/mm_sd_v15_v2.ckpt |

*(Note: Rename `DreamShaper_8_pruned.safetensors` → `dreamshaper_8.safetensors` and `model.safetensors` → `CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors` so the exact fixed model IDs match across every PC.)*

4. Start ComfyUI locally with 4 GB VRAM-safe flags:

```powershell
python main.py --lowvram --force-fp16
```

If ComfyUI is installed in a custom folder, point `COMFYUI_DIR` to it:

```powershell
$env:COMFYUI_DIR = "C:\ComfyUI"
```

---

## 3. Run the Modular Pipeline

1. Author your suspense story (`episodes/<slug>/script.json`) with Gemini 4 Neon (or inspect the schema via `python engine/local_ai/story_generator.py --print-brief`).
2. Run any stage independently or the full pipeline:

```powershell
python engine/local_ai/pipeline.py episodes/<slug> --stage story
python engine/local_ai/pipeline.py episodes/<slug> --stage voiceover
python engine/local_ai/pipeline.py episodes/<slug> --stage storyboard
python engine/local_ai/pipeline.py episodes/<slug> --stage scenes
python engine/local_ai/pipeline.py episodes/<slug> --stage audio
python engine/local_ai/pipeline.py episodes/<slug> --stage assemble
python engine/local_ai/pipeline.py episodes/<slug> --stage validate
```
