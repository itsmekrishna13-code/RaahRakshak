# RAAHRAKSHAK — AI Backend API Documentation

Base URL (local development): `http://127.0.0.1:8000`

All errors return a sanitized JSON payload without local filesystem paths or stack traces:

```json
{
  "error": {
    "code": "INVALID_IMAGE",
    "message": "Unsupported or missing image file extension. Supported: .jpg, .jpeg, .png, .webp."
  }
}
```

---

## 1. `GET /health`

Lightweight liveness probe preserved from the PS08 FastAPI service.

**Response (`200 OK`):**

```json
{
  "status": "ok"
}
```

---

## 2. `GET /api/health`

Frontend-compatible health check reporting service uptime, active model metadata, limits, and active inference device (`cuda` or `cpu`).

**Response (`200 OK`):**

```json
{
  "status": "healthy",
  "service": "RAAHRAKSHAK AI Backend",
  "version": "prototype",
  "uptime_seconds": 14.32,
  "last_sync": null,
  "total_records": 0,
  "model": {
    "name": "Solenvo/yolo11n-rdd2022",
    "architecture": "YOLO11n",
    "supported_classes": ["D00", "D10", "D20", "D40"],
    "supports_confidence_threshold": true,
    "supports_video": true,
    "max_image_mb": 20.0,
  "max_video_mb": 200.0,
    "inference_device": "cuda"
  }
}
```

---

## 3. `GET /api/ai/status`

Detailed AI model readiness endpoint showing checkpoint status, PyTorch/Ultralytics runtime versions, CUDA GPU detection, and human-readable class mapping.

**Response (`200 OK`):**

```json
{
  "available": true,
  "status": "ready",
  "model_loaded": true,
  "model_name": "Solenvo/yolo11n-rdd2022",
  "architecture": "YOLO11n",
  "model_version": "prototype",
  "checkpoint_present": true,
  "device": "cuda",
  "cuda_available": true,
  "gpu_name": "NVIDIA GeForce RTX 3050 Laptop GPU",
  "torch_version": "2.14.1+cu126",
  "ultralytics_version": "8.4.247",
  "supported_classes": ["D00", "D10", "D20", "D40"],
  "class_labels": {
    "D00": "Longitudinal Crack",
    "D10": "Transverse Crack",
    "D20": "Alligator Crack",
    "D40": "Pothole"
  },
  "default_confidence_threshold": 0.25,
  "inference_imgsz": 640,
  "max_image_mb": 20.0,
  "max_video_mb": 200.0,
  "supports_video": true,
  "supports_confidence_threshold": true,
  "error": null
}
```

---

## 4. `POST /api/detect/image`

Runs YOLO11 road-damage detection on a single uploaded road image and persists original & bounding-box-annotated PNG outputs under `/media/ai/...`. Temporary upload files are deleted after processing.

- **Content-Type:** `multipart/form-data`
- **Supported Extensions:** `.jpg`, `.jpeg`, `.png`, `.webp` (up to `MAX_IMAGE_MB`, default `20 MB`)
- **Form Fields:**
  - `file` (required): image file
  - `confidence_threshold` (optional, float `0.05`–`0.95`, default `0.25`)
  - `location_name`, `corridor`, `city`, `latitude`, `longitude` (optional metadata)

**Example Request (PowerShell):**

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/detect/image" `
  -F "file=@C:\Users\rohan\raahrakshak\backend\media\samples\sample-orr-alligator.png" `
  -F "confidence_threshold=0.25"
```

**Response (`200 OK`):**

```json
{
  "detection_id": "DET-A1B2C3D4",
  "status": "success",
  "model_status": "ready",
  "model_name": "Solenvo/yolo11n-rdd2022",
  "device": "cuda",
  "media_type": "image",
  "filename": "sample-orr-alligator.png",
  "width": 1280,
  "height": 720,
  "processing_ms": 42.15,
  "processing_time_ms": 42.15,
  "confidence_threshold": 0.25,
  "original_url": "/media/ai/DET-A1B2C3D4_original.png",
  "annotated_url": "/media/ai/DET-A1B2C3D4_annotated.png",
  "annotated_video_url": null,
  "total_detections": 1,
  "highest_severity": "Critical",
  "category_breakdown": {
    "D40 — Pothole": 1
  },
  "severity_breakdown": {
    "Low": 0,
    "Medium": 0,
    "High": 0,
    "Critical": 1
  },
  "detections": [
    {
      "id": "det-1234567890",
      "class_code": "D40",
      "class_name": "Pothole",
      "label": "D40 — Pothole",
      "severity": "Critical",
      "confidence": 0.723,
      "confidence_percent": 72.3,
      "bbox": { "x": 0.31, "y": 0.44, "width": 0.19, "height": 0.16 },
      "pixel_bbox": { "x": 397, "y": 317, "width": 243, "height": 115 },
      "bbox_xyxy": [397.0, 317.0, 640.0, 432.0],
      "area_percentage": 3.04
    }
  ]
}
```

**Error Responses:**
- `400 INVALID_IMAGE`: bad extension, empty file, or unreadable/corrupt image
- `413 UPLOAD_TOO_LARGE`: file exceeds `MAX_IMAGE_MB`
- `500 MODEL_UNAVAILABLE`: weights missing or runtime unavailable

---

## 5. `POST /api/detect/video`

Runs frame-sampled YOLO11 road-damage inference on a road dashcam/inspection video (`SAMPLING_FPS=5.0`), writes an annotated `.mp4` output video and detection keyframes, and deletes the temporary upload.

- **Content-Type:** `multipart/form-data`
- **Supported Extensions:** `.mp4`, `.avi`, `.mov`, `.mkv`, `.webm` (up to `MAX_VIDEO_MB`, default `200 MB`, max duration `MAX_DURATION_S=300`)
- **Form Fields:** same as `/api/detect/image`

**Response (`200 OK`):** returns `media_type: "video"`, `duration_sec`, `frames_processed`, `total_frames`, `annotated_video_url` (`/media/ai/DET-..._annotated.mp4`), `frames` (keyframe thumbnails & timestamps), `detections`, and summary counts.

---

## 6. `POST /api/detect`

Auto-dispatch convenience endpoint accepting either supported image or video files using the schemas above.

---

## 7. `GET /media/ai/{filename}` & `GET /api/ai/media/{filename}`

Serves generated original/annotated PNG and MP4 artifacts safely from `backend/outputs/ai/` with path traversal validation.

---

## 8. Existing PS08 Async Pipeline Endpoints (Preserved)

- `POST /api/v1/inspections`
- `GET /api/v1/inspections`
- `GET /api/v1/inspections/{job_id}`
- `GET /api/v1/inspections/{job_id}/detections`
- `GET /api/v1/inspections/{job_id}/summary`
- `DELETE /api/v1/inspections/{job_id}`
