# Install the 3 required ComfyUI custom nodes + 4 fixed local SD 1.5/AnimateDiff models
# into ComfyUI Desktop (default: C:\Users\ramda\Documents\ComfyUI).
param(
    [string]$ComfyDir = "C:\Users\ramda\Documents\ComfyUI"
)

$ErrorActionPreference = "Stop"

$NodesDir = Join-Path $ComfyDir "custom_nodes"
$VenvPy   = Join-Path $ComfyDir ".venv\Scripts\python.exe"

Write-Host "=== Target ComfyUI Directory: $ComfyDir ===" -ForegroundColor Cyan

# 1. Install Custom Nodes
$Nodes = @(
    @{ Name = "ComfyUI_IPAdapter_plus";     Url = "https://github.com/cubiq/ComfyUI_IPAdapter_plus.git" },
    @{ Name = "ComfyUI-AnimateDiff-Evolved"; Url = "https://github.com/Kosinkadink/ComfyUI-AnimateDiff-Evolved.git" },
    @{ Name = "ComfyUI-VideoHelperSuite";    Url = "https://github.com/Kosinkadink/ComfyUI-VideoHelperSuite.git" }
)

New-Item -ItemType Directory -Force -Path $NodesDir | Out-Null
foreach ($n in $Nodes) {
    $dest = Join-Path $NodesDir $n.Name
    if (Test-Path $dest) {
        Write-Host "[OK] Custom node already exists: $($n.Name)" -ForegroundColor Green
    } else {
        Write-Host "[CLONE] $($n.Name)..." -ForegroundColor Yellow
        git clone --depth 1 $n.Url $dest
        $req = Join-Path $dest "requirements.txt"
        if ((Test-Path $req) -and (Test-Path $VenvPy)) {
            & $VenvPy -m pip install -r $req
        }
    }
}

# 2. Download the 4 Fixed Local Models (resumable via curl.exe)
$Models = @(
    @{
        RelPath = "models\checkpoints\dreamshaper_8.safetensors"
        Url     = "https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors"
    },
    @{
        RelPath = "models\ipadapter\ip-adapter-plus_sd15.safetensors"
        Url     = "https://huggingface.co/h94/IP-Adapter/resolve/main/models/ip-adapter-plus_sd15.safetensors"
    },
    @{
        RelPath = "models\clip_vision\CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors"
        Url     = "https://huggingface.co/h94/IP-Adapter/resolve/main/models/image_encoder/model.safetensors"
    },
    @{
        RelPath = "models\animatediff_models\mm_sd_v15_v2.ckpt"
        Url     = "https://huggingface.co/guoyww/animatediff/resolve/main/mm_sd_v15_v2.ckpt"
    }
)

foreach ($m in $Models) {
    $dest = Join-Path $ComfyDir $m.RelPath
    New-Item -ItemType Directory -Force -Path (Split-Path $dest -Parent) | Out-Null
    if ((Test-Path $dest) -and ((Get-Item $dest).Length -gt 50000000)) {
        Write-Host "[OK] Model already downloaded: $($m.RelPath)" -ForegroundColor Green
        continue
    }
    Write-Host "[DOWNLOAD] $($m.RelPath)..." -ForegroundColor Yellow
    curl.exe -L -C - --retry 3 -o $dest $m.Url
    if ($LASTEXITCODE -ne 0) {
        throw "Download failed for $($m.RelPath)"
    }
}

Write-Host "`n=== All 3 custom nodes & 4 fixed models installed! ===" -ForegroundColor Green
Write-Host "Restart ComfyUI Desktop, then run: python engine/tools/model_status.py" -ForegroundColor Cyan
