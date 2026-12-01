# 1-Click Windows Installer for 2D Twist Shorts Autopilot
# Usage: Right-click -> Run with PowerShell (or run: powershell -ExecutionPolicy Bypass -File .\install.ps1)
$ErrorActionPreference = "Stop"

Write-Host "`n=== 2D Twist Shorts Autopilot — Setup ===" -ForegroundColor Cyan

# 1. Check prerequisites
foreach ($cmd in @("node", "python")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: '$cmd' is not installed. Please install Node.js 22+ and Python 3.10+ first." -ForegroundColor Red
    exit 1
  }
}
Write-Host "[1/5] Node.js & Python detected." -ForegroundColor Green

# 2. Install free local Python packages (voice + audio + bundled ffmpeg)
Write-Host "[2/5] Installing local voiceover, audio, and ffmpeg packages (free, $0)..." -ForegroundColor Yellow
python -m pip install --user -q numpy scipy imageio-ffmpeg kokoro-onnx faster-whisper
$ffmpegPath = (python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())").Trim()
Write-Host "      ffmpeg ready: $ffmpegPath" -ForegroundColor Green

# 3. Copy portable template & scripts to ~/story-shorts-autopilot
$root = Join-Path $env:USERPROFILE "story-shorts-autopilot"
$srcDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "[3/5] Installing workspace to $root ..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path "$root\episodes" | Out-Null
Copy-Item -Recurse -Force "$srcDir\template" "$root\"
Copy-Item -Recurse -Force "$srcDir\scripts" "$root\"

# Download Kokoro-82M voice model once (~340 MB)
Write-Host "      Downloading local Kokoro AI voice model (once)..." -ForegroundColor Yellow
python "$root\scripts\voice.py" --download

# 4. Install Antigravity plugin
$pluginDst = Join-Path $env:USERPROFILE ".gemini\config\plugins\story-shorts-autopilot"
Write-Host "[4/5] Installing Antigravity plugin to $pluginDst ..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path $pluginDst | Out-Null
Copy-Item -Recurse -Force "$srcDir\plugin\*" "$pluginDst\"

# 5. Create Daily Automation sidecar with THIS user's home path & timezone (default: 2 videos/day at 5 PM & 8 PM US Eastern)
$tzInput = Read-Host "Enter your IANA timezone (press Enter for America/New_York)"
if ([string]::IsNullOrWhiteSpace($tzInput)) { $tzInput = "America/New_York" }
$hourInput = Read-Host "Daily posting hours 0-23 comma-separated (press Enter for 17,20 = 5:00 PM & 8:00 PM)"
if ([string]::IsNullOrWhiteSpace($hourInput)) { $hourInput = "17,20" }

$sidecarDir = Join-Path $env:USERPROFILE ".gemini\config\sidecars\daily-twist-shorts"
New-Item -ItemType Directory -Force -Path $sidecarDir | Out-Null

$rootUri = "file:///" + ($root -replace "\\", "/")
$kokoroDir = (Join-Path $env:USERPROFILE ".faceless-shorts") -replace "\\", "/"
$prompt = "Follow the auto-twist-shorts skill to create, visually QA, render, and publish a brand-new ~30-second 2D animated twist Short (rotating across sci-fi, heist, mystery, time-travel, thriller, glitch-in-the-matrix, and dark irony — never repeating past episodes in $root\episodes). Use FFMPEG=$ffmpegPath, render 30 FPS 1080x1920 MP4, stage via https://uguu.se/upload, and publish Public to the user's connected YouTube channel via Zapier youtube_upload_video (pre-authorized by the user for this daily automation)."

$sidecar = @{
  builtin = "schedule"
  args = @(
    "CRON_TZ=$tzInput 0 $hourInput * * *",
    "agentapi",
    "new-conversation",
    "--",
    $prompt
  )
  restart_policy = "always"
  display_name = "Daily 2D Twist Shorts Pipeline"
  description = "Every day at ${hourInput}:00 ($tzInput), creates a new 30s 2D animated story Short across rotating genres with voiceover, custom music, and crazy ending, then publishes Public to your connected YouTube channel."
  agent_permissions = @{
    workspace_uris = @($rootUri)
    access_grants = @(
      "read_file($kokoroDir)",
      "command(python)",
      "command(node)",
      "command(curl.exe)",
      "mcp(zapier_zapier/inspect_zapier_actions)",
      "mcp(zapier_zapier/execute_zapier_read_action)",
      "mcp(zapier_zapier/execute_zapier_write_action)"
    )
  }
}

$sidecar | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 "$sidecarDir\sidecar.json"
Write-Host "[5/5] Automation 'Daily 2D Twist Shorts Pipeline' created!" -ForegroundColor Green

Write-Host "`n==============================================" -ForegroundColor Cyan
Write-Host " ALL SET! Just 2 quick steps left in Antigravity:" -ForegroundColor White
Write-Host "  1. Connect your YouTube account in Zapier MCP." -ForegroundColor Yellow
Write-Host "  2. Open Automations -> toggle ON 'Daily 2D Twist Shorts Pipeline'." -ForegroundColor Yellow
Write-Host "==============================================`n" -ForegroundColor Cyan
