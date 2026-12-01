#!/usr/bin/env bash
# 1-Click macOS / Linux Installer for 2D Twist Shorts Autopilot
set -euo pipefail

echo ""
echo "=== 2D Twist Shorts Autopilot — Setup ==="

for cmd in node python3 curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: '$cmd' is not installed. Please install Node.js 22+ and Python 3.10+ first."
    exit 1
  fi
done
echo "[1/5] Node.js & Python detected."

echo "[2/5] Installing local voiceover, audio, and ffmpeg packages (free, \$0)..."
python3 -m pip install --user -q numpy scipy imageio-ffmpeg kokoro-onnx faster-whisper
FFMPEG_PATH=$(python3 -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())")
echo "      ffmpeg ready: $FFMPEG_PATH"

ROOT="$HOME/story-shorts-autopilot"
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "[3/5] Installing workspace to $ROOT ..."
mkdir -p "$ROOT/episodes"
cp -R "$SRC_DIR/template" "$ROOT/"
cp -R "$SRC_DIR/scripts" "$ROOT/"

echo "      Downloading local Kokoro AI voice model (once)..."
python3 "$ROOT/scripts/voice.py" --download

PLUGIN_DST="$HOME/.gemini/config/plugins/story-shorts-autopilot"
echo "[4/5] Installing Antigravity plugin to $PLUGIN_DST ..."
mkdir -p "$PLUGIN_DST"
cp -R "$SRC_DIR/plugin/"* "$PLUGIN_DST/"

read -r -p "Enter your IANA timezone [America/New_York]: " TZ_IN
TZ_IN="${TZ_IN:-America/New_York}"
read -r -p "Daily posting hours 0-23 comma-separated [17,20 = 5:00 PM & 8:00 PM]: " HR_IN
HR_IN="${HR_IN:-17,20}"

SIDECAR_DIR="$HOME/.gemini/config/sidecars/daily-twist-shorts"
mkdir -p "$SIDECAR_DIR"

python3 - "$SIDECAR_DIR/sidecar.json" "$ROOT" "$HOME/.faceless-shorts" "$FFMPEG_PATH" "$TZ_IN" "$HR_IN" <<'PY'
import json, sys
out, root, kokoro, ff, tz, hr = sys.argv[1:]
prompt = (
  f"Follow the auto-twist-shorts skill to create, visually QA, render, and publish a brand-new ~30-second 2D animated twist Short "
  f"(rotating across sci-fi, heist, mystery, time-travel, thriller, glitch-in-the-matrix, and dark irony — never repeating past episodes in {root}/episodes). "
  f"Use FFMPEG={ff}, render 30 FPS 1080x1920 MP4, stage via https://uguu.se/upload, and publish Public to the user's connected YouTube channel via Zapier youtube_upload_video (pre-authorized by the user for this daily automation)."
)
data = {
  "builtin": "schedule",
  "args": [f"CRON_TZ={tz} 0 {hr} * * *", "agentapi", "new-conversation", "--", prompt],
  "restart_policy": "always",
  "display_name": "Daily 2D Twist Shorts Pipeline",
  "description": f"Every day at {hr}:00 ({tz}), creates a new 30s 2D animated story Short across rotating genres with voiceover, custom music, and crazy ending, then publishes Public to your connected YouTube channel.",
  "agent_permissions": {
    "workspace_uris": [f"file://{root}"],
    "access_grants": [
      f"read_file({kokoro})",
      "command(python3)",
      "command(node)",
      "command(curl)",
      "mcp(zapier_zapier/inspect_zapier_actions)",
      "mcp(zapier_zapier/execute_zapier_read_action)",
      "mcp(zapier_zapier/execute_zapier_write_action)"
    ]
  }
}
with open(out, "w", encoding="utf-8") as f:
  json.dump(data, f, indent=2)
PY

echo "[5/5] Automation 'Daily 2D Twist Shorts Pipeline' created!"
echo ""
echo "=============================================="
echo " ALL SET! Just 2 quick steps left in Antigravity:"
echo "  1. Connect your YouTube account in Zapier MCP."
echo "  2. Open Automations -> toggle ON 'Daily 2D Twist Shorts Pipeline'."
echo "=============================================="
