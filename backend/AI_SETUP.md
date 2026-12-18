# RAAHRAKSHAK — AI Setup Guide

This document describes the Python environment, GPU/CUDA setup, YOLO checkpoint installation, and PowerShell startup commands for the **RAAHRAKSHAK** road-damage detection backend.

## 1. Verified Runtime Environment

- **Operating System:** Windows 11 (PowerShell)
- **Virtual Environment:** `backend\.venv`
- **Python Version:** `3.11.4`
- **GPU Detected:** `NVIDIA GeForce RTX 3050 Laptop GPU` (`cuda_available: True`)
- **Installed Core AI & Backend Packages:**
  - `torch==2.14.1+cu126`
  - `torchvision==0.29.1+cu126`
  - `ultralytics==8.4.247`
  - `opencv-python==5.1.0.95`
  - `fastapi==0.168.3`
  - `uvicorn==0.58.0`
  - `python-multipart==0.0.36`
  - `numpy==2.4.6`
  - `pillow==13.0.0`
  - `pydantic==2.14.4`
  - `pydantic-settings==2.16.4`
  - `pytest==9.2.0`

## 2. Recreating the Environment (PowerShell)

```powershell
cd C:\Users\rohan\raahrakshak\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip

# Install CUDA 12.6 PyTorch first when an NVIDIA GPU is present:
.\.venv\Scripts\pip.exe install torch torchvision --index-url https://download.pytorch.org/whl/cu126

# Install Ultralytics YOLO, OpenCV, FastAPI, and backend dependencies:
.\.venv\Scripts\pip.exe install -r requirements.txt
```

> **CPU-only fallback:** If no NVIDIA CUDA GPU is available, `pip install -r requirements.txt` installs standard PyTorch and `YOLO_DEVICE=auto` selects `"cpu"` automatically.

## 3. Verifying Installation & CUDA

```powershell
cd C:\Users\rohan\raahrakshak\backend
$env:YOLO_CONFIG_DIR = "C:\Users\rohan\raahrakshak\backend\.ultralytics"
.\.venv\Scripts\python.exe -c "import torch, ultralytics, cv2, fastapi; print('torch:', torch.__version__, 'cuda:', torch.cuda.is_available(), 'ultralytics:', ultralytics.__version__, 'cv2:', cv2.__version__, 'fastapi:', fastapi.__version__)"
```

## 4. YOLO Checkpoint Placement

The backend loads `MODEL_PATH` (default: `backend/ml/weights/best.pt`, ignored by Git via `ml/weights/` and `*.pt`).

To download the verified YOLO11 RDD2022 weights:

```powershell
New-Item -ItemType Directory -Force -Path C:\Users\rohan\raahrakshak\backend\ml\weights | Out-Null
Invoke-WebRequest -Uri "https://huggingface.co/Solenvo/yolo11n-rdd2022/resolve/main/yolo11n-rdd2022.pt" -OutFile "C:\Users\rohan\raahrakshak\backend\ml\weights\best.pt"
(Get-FileHash "C:\Users\rohan\raahrakshak\backend\ml\weights\best.pt" -Algorithm SHA256).Hash
# Expected SHA-256: D262EA5C4F834CC39E3FCAF6C63B5C00012AA69B48B1F2B5D4FCEF561162A598
```

## 5. Starting the AI Backend

```powershell
cd C:\Users\rohan\raahrakshak\backend
$env:YOLO_CONFIG_DIR = "C:\Users\rohan\raahrakshak\backend\.ultralytics"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## 6. Running Backend Tests

```powershell
cd C:\Users\rohan\raahrakshak\backend
$env:YOLO_CONFIG_DIR = "C:\Users\rohan\raahrakshak\backend\.ultralytics"
.\.venv\Scripts\python.exe -m pytest -v
```
