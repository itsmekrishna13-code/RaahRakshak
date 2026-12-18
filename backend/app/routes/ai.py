"""AI status and synchronous road-damage image/video detection routes."""

import time
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

import ml.detection as ml_detection
from app.config import get_settings
from app.routes.portal import portal_summary_meta
from app.services.ai_service import ai_output_dir, detect_image, detect_video
from app.utils.errors import InvalidVideoError, UploadTooLargeError
from app.utils.file_validator import (
    InvalidImageError,
    validate_ai_video_extension,
    validate_image_extension,
)

router = APIRouter()

_CHUNK_SIZE = 1024 * 1024
_PROCESS_STARTED_AT = time.monotonic()


async def _stream_upload_to_temp(
    upload: UploadFile, suffix: str, max_bytes: int
) -> Path:
    settings = get_settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    temp_path = settings.upload_dir / f"ai-tmp-{uuid.uuid4()}{suffix}"
    written = 0
    try:
        with temp_path.open("wb") as handle:
            while True:
                chunk = await upload.read(_CHUNK_SIZE)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    raise UploadTooLargeError()
                handle.write(chunk)
        return temp_path
    except Exception:
        temp_path.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()


def _parse_optional_float(value: Optional[float]) -> Optional[float]:
    return None if value is None else float(value)


def _location_dict(
    location_name: Optional[str],
    corridor: Optional[str],
    city: Optional[str],
    latitude: Optional[float],
    longitude: Optional[float],
) -> dict:
    return {
        "location_name": (location_name or "Uploaded Corridor Inspection").strip(),
        "corridor": (corridor or "Field Upload").strip(),
        "city": (city or "Unspecified").strip(),
        "latitude": 28.4595 if latitude is None else float(latitude),
        "longitude": 77.0266 if longitude is None else float(longitude),
    }


@router.get("/api/health")
def api_health() -> dict:
    """Detailed health payload including AI model readiness and inference limits."""
    settings = get_settings()
    status = ml_detection.get_ai_status()
    total_records, last_sync = portal_summary_meta()
    return {
        "status": "healthy" if status["available"] else "degraded",
        "service": "RAAHRAKSHAK AI Backend",
        "version": settings.MODEL_VERSION,
        "uptime_seconds": round(time.monotonic() - _PROCESS_STARTED_AT, 2),
        "last_sync": last_sync,
        "total_records": total_records,
        "model": {
            "name": status["model_name"],
            "architecture": status["architecture"],
            "supported_classes": status["supported_classes"],
            "supports_confidence_threshold": True,
            "supports_video": True,
            "max_image_mb": status["max_image_mb"],
            "max_video_mb": status["max_video_mb"],
            "inference_device": status["device"],
        },
    }


@router.get("/api/ai/status")
def ai_status() -> dict:
    """Return YOLO checkpoint availability, CUDA GPU status, and supported classes."""
    return ml_detection.get_ai_status()


@router.post("/api/detect/image")
async def detect_image_endpoint(
    file: UploadFile = File(...),
    confidence_threshold: Optional[float] = Form(default=None),
    location_name: Optional[str] = Form(default=None),
    corridor: Optional[str] = Form(default=None),
    city: Optional[str] = Form(default=None),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
) -> dict:
    """Run YOLO road-damage inference on a single uploaded road image."""
    settings = get_settings()
    filename = (file.filename or "").strip()
    suffix = validate_image_extension(filename)

    temp_path = await _stream_upload_to_temp(file, suffix, settings.max_image_bytes)
    try:
        return await run_in_threadpool(
            detect_image,
            temp_path,
            filename,
            conf_threshold=_parse_optional_float(confidence_threshold),
            location=_location_dict(location_name, corridor, city, latitude, longitude),
        )
    finally:
        temp_path.unlink(missing_ok=True)


@router.post("/api/detect/video")
async def detect_video_endpoint(
    file: UploadFile = File(...),
    confidence_threshold: Optional[float] = Form(default=None),
    location_name: Optional[str] = Form(default=None),
    corridor: Optional[str] = Form(default=None),
    city: Optional[str] = Form(default=None),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
) -> dict:
    """Run YOLO road-damage inference across sampled frames of an uploaded video."""
    settings = get_settings()
    filename = (file.filename or "").strip()
    suffix = validate_ai_video_extension(filename)

    temp_path = await _stream_upload_to_temp(file, suffix, settings.max_video_bytes)
    try:
        return await run_in_threadpool(
            detect_video,
            temp_path,
            filename,
            conf_threshold=_parse_optional_float(confidence_threshold),
            location=_location_dict(location_name, corridor, city, latitude, longitude),
        )
    finally:
        temp_path.unlink(missing_ok=True)


@router.post("/api/detect")
async def detect_auto_endpoint(
    file: UploadFile = File(...),
    confidence_threshold: Optional[float] = Form(default=None),
    location_name: Optional[str] = Form(default=None),
    corridor: Optional[str] = Form(default=None),
    city: Optional[str] = Form(default=None),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
) -> dict:
    """Unified image/video detection endpoint compatible with the frontend client."""
    settings = get_settings()
    filename = (file.filename or "").strip()
    suffix = Path(filename).suffix.lower()

    if suffix in settings.allowed_image_extensions:
        return await detect_image_endpoint(
            file=file,
            confidence_threshold=confidence_threshold,
            location_name=location_name,
            corridor=corridor,
            city=city,
            latitude=latitude,
            longitude=longitude,
        )
    if suffix in settings.allowed_video_extensions:
        return await detect_video_endpoint(
            file=file,
            confidence_threshold=confidence_threshold,
            location_name=location_name,
            corridor=corridor,
            city=city,
            latitude=latitude,
            longitude=longitude,
        )

    await file.close()
    raise InvalidImageError(
        "Unsupported file type. Upload a supported image (.jpg, .png, .webp) or video (.mp4, .avi, .mov, .mkv, .webm)."
    )


def _resolve_media_file(filename: str) -> Path:
    safe_name = Path(filename).name
    if safe_name != filename or not safe_name:
        raise HTTPException(status_code=404, detail="Media file not found.")
    root = ai_output_dir().resolve()
    target = (root / safe_name).resolve()
    if root not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")
    return target


@router.get("/media/ai/{filename}")
@router.get("/api/ai/media/{filename}")
def get_ai_media(filename: str) -> FileResponse:
    """Serve sanitized annotated images and videos produced by AI detection."""
    target = _resolve_media_file(filename)
    return FileResponse(path=str(target))
