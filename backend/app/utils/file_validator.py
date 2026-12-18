"""Upload validation helpers for inspection videos.

Validation order: extension allow-list, non-empty, size limit, then an
OpenCV decode check (first frame readable, FPS > 0, frame count > 0,
duration <= MAX_DURATION_S). Validity is decided by decoding, never by
file extension or MIME type alone.
"""

import math
from pathlib import Path
from typing import Optional

import cv2

from app.config import get_settings
from app.utils.errors import AppError, InvalidVideoError, UploadTooLargeError


class InvalidImageError(AppError):
    """Uploaded image failed validation or image decoding."""

    status_code = 400
    code = "INVALID_IMAGE"
    default_message = "The uploaded file is not a valid image."


def validate_extension(filename: Optional[str]) -> str:
    """Check the filename against ALLOWED_EXTENSIONS; return lowercase suffix."""
    settings = get_settings()
    suffix = Path(filename or "").suffix.lower()
    if not suffix or suffix not in settings.allowed_extensions:
        raise InvalidVideoError("Unsupported or missing video file extension.")
    return suffix


def validate_size(size_bytes: int) -> None:
    """Reject empty files and files above MAX_UPLOAD_MB."""
    settings = get_settings()
    if size_bytes <= 0:
        raise InvalidVideoError("Uploaded file is empty.")
    if size_bytes > settings.max_upload_bytes:
        raise UploadTooLargeError()


def probe_video(path: Path) -> dict:
    """Decode with OpenCV and check FPS, frame count, and duration limit."""
    settings = get_settings()
    capture = cv2.VideoCapture(str(path))
    try:
        if not capture.isOpened():
            raise InvalidVideoError("Uploaded file could not be decoded as a video.")
        ok, frame = capture.read()
        if not ok or frame is None:
            raise InvalidVideoError("Uploaded file could not be decoded as a video.")
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    finally:
        capture.release()

    if not math.isfinite(fps) or fps <= 0:
        raise InvalidVideoError("Video has an invalid frame rate.")
    if frame_count <= 0:
        raise InvalidVideoError("Video contains no readable frames.")
    duration_s = frame_count / fps
    if duration_s <= 0:
        raise InvalidVideoError("Video has an invalid duration.")
    if duration_s > settings.MAX_DURATION_S:
        raise InvalidVideoError("Video duration exceeds the maximum allowed duration.")

    return {
        "fps": fps,
        "frame_count": frame_count,
        "duration_s": duration_s,
        "width": width,
        "height": height,
    }


def validate_video_file(path: Path, original_filename: Optional[str] = None) -> dict:
    """Run every validation step on a saved upload and return metadata."""
    if original_filename is not None:
        validate_extension(original_filename)
    try:
        size_bytes = path.stat().st_size
    except OSError:
        raise InvalidVideoError("Uploaded file could not be read.")
    validate_size(size_bytes)
    return probe_video(path)


def validate_image_extension(filename: Optional[str]) -> str:
    """Check the filename against ALLOWED_IMAGE_EXTENSIONS; return lowercase suffix."""
    settings = get_settings()
    suffix = Path(filename or "").suffix.lower()
    if not suffix or suffix not in settings.allowed_image_extensions:
        raise InvalidImageError(
            "Unsupported or missing image file extension. Supported: .jpg, .jpeg, .png, .webp."
        )
    return suffix


def validate_ai_video_extension(filename: Optional[str]) -> str:
    """Check the filename against ALLOWED_VIDEO_EXTENSIONS; return lowercase suffix."""
    settings = get_settings()
    suffix = Path(filename or "").suffix.lower()
    if not suffix or suffix not in settings.allowed_video_extensions:
        raise InvalidVideoError(
            "Unsupported or missing video file extension. Supported: .mp4, .avi, .mov, .mkv, .webm."
        )
    return suffix


def validate_image_file(path: Path, original_filename: Optional[str] = None) -> dict:
    """Validate image extension, byte size, and OpenCV image decoding."""
    settings = get_settings()
    if original_filename is not None:
        validate_image_extension(original_filename)
    try:
        size_bytes = path.stat().st_size
    except OSError:
        raise InvalidImageError("Uploaded image could not be read.")
    if size_bytes <= 0:
        raise InvalidImageError("Uploaded image is empty.")
    if size_bytes > settings.max_image_bytes:
        raise UploadTooLargeError(
            f"Uploaded image exceeds the maximum size of {settings.MAX_IMAGE_MB:.0f} MB."
        )

    image = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise InvalidImageError("Uploaded file could not be decoded as a valid image.")
    height, width = image.shape[:2]
    if height <= 0 or width <= 0:
        raise InvalidImageError("Uploaded image has invalid dimensions.")
    return {"width": int(width), "height": int(height), "size_bytes": int(size_bytes)}


def validate_ai_video_file(path: Path, original_filename: Optional[str] = None) -> dict:
    """Validate AI endpoint video extension, byte size, and OpenCV decoding."""
    settings = get_settings()
    if original_filename is not None:
        validate_ai_video_extension(original_filename)
    try:
        size_bytes = path.stat().st_size
    except OSError:
        raise InvalidVideoError("Uploaded video could not be read.")
    if size_bytes <= 0:
        raise InvalidVideoError("Uploaded file is empty.")
    if size_bytes > settings.max_video_bytes:
        raise UploadTooLargeError(
            f"Uploaded video exceeds the maximum size of {settings.MAX_VIDEO_MB:.0f} MB."
        )
    return probe_video(path)
