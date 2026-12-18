"""Synchronous road-damage AI detection service for images and videos."""

import subprocess
import time
import uuid
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np

try:
    import imageio_ffmpeg
except Exception:  # pragma: no cover
    imageio_ffmpeg = None  # type: ignore[assignment]

import ml.detection as ml_detection
from app.config import get_settings
from app.services.video_service import compute_step, frame_timestamp_ms
from app.utils.errors import InvalidVideoError, ModelError
from app.utils.file_validator import (
    InvalidImageError,
    validate_ai_video_file,
    validate_image_file,
)

_SEVERITY_ORDER = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}


def ai_output_dir() -> Path:
    """Directory inside backend outputs/ where annotated AI media artifacts live."""
    path = get_settings().output_dir / "ai"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _safe_filename(original_filename: Optional[str], fallback: str) -> str:
    name = Path((original_filename or "").strip()).name
    return (name or fallback)[:255]


def _clamp_threshold(conf_threshold: Optional[float]) -> float:
    settings = get_settings()
    if conf_threshold is None:
        return float(settings.CONF_THRESHOLD)
    return round(min(0.95, max(0.05, float(conf_threshold))), 4)


def _format_detection_item(
    raw: dict[str, Any],
    width: int,
    height: int,
    *,
    frame_index: Optional[int] = None,
    timestamp_sec: Optional[float] = None,
) -> dict[str, Any]:
    x1 = float(raw["x1"])
    y1 = float(raw["y1"])
    x2 = float(raw["x2"])
    y2 = float(raw["y2"])
    box_w = max(0.0, x2 - x1)
    box_h = max(0.0, y2 - y1)
    area_pct = (
        round((box_w * box_h) / float(width * height) * 100.0, 2)
        if width > 0 and height > 0
        else 0.0
    )

    class_code = str(raw["class_code"])
    class_name = ml_detection.CLASS_LABELS.get(class_code, class_code)
    label = ml_detection.format_class_label(class_code)
    conf = round(float(raw["confidence"]), 4)
    severity = ml_detection.classify_severity(class_code, conf, area_pct)

    item: dict[str, Any] = {
        "id": f"det-{uuid.uuid4().hex[:10]}",
        "class_code": class_code,
        "class_name": class_name,
        "label": label,
        "severity": severity,
        "confidence": conf,
        "confidence_percent": round(conf * 100.0, 1),
        "bbox": {
            "x": round(x1 / width, 4) if width > 0 else 0.0,
            "y": round(y1 / height, 4) if height > 0 else 0.0,
            "width": round(box_w / width, 4) if width > 0 else 0.0,
            "height": round(box_h / height, 4) if height > 0 else 0.0,
        },
        "pixel_bbox": {
            "x": int(round(x1)),
            "y": int(round(y1)),
            "width": int(round(box_w)),
            "height": int(round(box_h)),
        },
        "bbox_xyxy": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
        "area_percentage": area_pct,
    }
    if frame_index is not None:
        item["frame_index"] = int(frame_index)
    if timestamp_sec is not None:
        item["timestamp_sec"] = round(float(timestamp_sec), 3)
    return item


def _summarize_detections(
    detections: list[dict[str, Any]],
) -> tuple[str, dict[str, int], dict[str, int]]:
    category_breakdown: dict[str, int] = {}
    severity_breakdown: dict[str, int] = {
        "Low": 0,
        "Medium": 0,
        "High": 0,
        "Critical": 0,
    }
    highest = "Low"
    for item in detections:
        label = str(item["label"])
        sev = str(item["severity"])
        category_breakdown[label] = category_breakdown.get(label, 0) + 1
        severity_breakdown[sev] = severity_breakdown.get(sev, 0) + 1
        if _SEVERITY_ORDER.get(sev, 0) > _SEVERITY_ORDER.get(highest, 0):
            highest = sev
    return highest, category_breakdown, severity_breakdown


def _format_timestamp(seconds: float) -> str:
    mins = int(seconds // 60)
    secs = seconds % 60.0
    return f"{mins:02d}:{secs:05.2f}"


def detect_image(
    upload_path: Path,
    original_filename: Optional[str],
    *,
    conf_threshold: Optional[float] = None,
    location: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Validate an uploaded image, run YOLO inference, and write annotated PNG outputs."""
    meta = validate_image_file(upload_path, original_filename=original_filename)
    threshold = _clamp_threshold(conf_threshold)

    image = cv2.imread(str(upload_path), cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise InvalidImageError("Uploaded image could not be decoded.")

    started = time.perf_counter()
    raw_detections = ml_detection.predict(image, conf_threshold=threshold)
    processing_ms = round((time.perf_counter() - started) * 1000.0, 2)

    width = int(meta["width"])
    height = int(meta["height"])
    items = [_format_detection_item(raw, width, height) for raw in raw_detections]

    annotated_input = [
        {**raw, "severity": item["severity"]}
        for raw, item in zip(raw_detections, items)
    ]
    annotated = ml_detection.annotate_frame(image, annotated_input)

    detection_id = f"DET-{uuid.uuid4().hex[:8].upper()}"
    out_dir = ai_output_dir()
    orig_name = f"{detection_id}_original.png"
    ann_name = f"{detection_id}_annotated.png"
    if not cv2.imwrite(str(out_dir / orig_name), image):
        raise ModelError("Failed to persist original image output.")
    if not cv2.imwrite(str(out_dir / ann_name), annotated):
        raise ModelError("Failed to persist annotated image output.")

    highest_severity, category_breakdown, severity_breakdown = _summarize_detections(items)
    ai_status = ml_detection.get_ai_status()

    return {
        "detection_id": detection_id,
        "status": "success",
        "model_status": ai_status["status"],
        "model_name": ai_status["model_name"],
        "device": ai_status["device"],
        "media_type": "image",
        "filename": _safe_filename(original_filename, "road-image.png"),
        "width": width,
        "height": height,
        "processing_ms": processing_ms,
        "processing_time_ms": processing_ms,
        "confidence_threshold": threshold,
        "original_url": f"/media/ai/{orig_name}",
        "annotated_url": f"/media/ai/{ann_name}",
        "annotated_video_url": None,
        "total_detections": len(items),
        "highest_severity": highest_severity,
        "category_breakdown": category_breakdown,
        "severity_breakdown": severity_breakdown,
        "detections": items,
        "location": location
        or {
            "location_name": "Uploaded Corridor Inspection",
            "corridor": "Field Upload",
            "city": "Unspecified",
            "latitude": 28.4595,
            "longitude": 77.0266,
        },
    }


def _open_browser_mp4_writer(
    out_path: Path, fps: float, width: int, height: int, *, fast_cloud: bool = False
) -> tuple[Any, str]:
    """Create a browser-compatible H.264 MP4 writer via imageio-ffmpeg, or fall back to mp4v."""
    if imageio_ffmpeg is not None:
        try:
            ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
            vf = (
                "scale='min(640,iw)':-2,scale=trunc(iw/2)*2:trunc(ih/2)*2"
                if fast_cloud
                else "scale=trunc(iw/2)*2:trunc(ih/2)*2"
            )
            cmd = [
                ffmpeg_exe,
                "-y",
                "-f",
                "rawvideo",
                "-vcodec",
                "rawvideo",
                "-s",
                f"{width}x{height}",
                "-pix_fmt",
                "bgr24",
                "-r",
                f"{fps:.3f}",
                "-i",
                "-",
                "-an",
                "-vcodec",
                "libx264",
                "-preset",
                "ultrafast" if fast_cloud else "veryfast",
                "-crf",
                "26" if fast_cloud else "22",
                "-threads",
                "1" if fast_cloud else "0",
                "-vf",
                vf,
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(out_path),
            ]
            proc = subprocess.Popen(
                cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            return proc, "ffmpeg"
        except Exception:
            pass

    writer = cv2.VideoWriter(
        str(out_path),
        cv2.VideoWriter_fourcc(*"mp4v"),
        fps,
        (width, height),
    )
    return (writer if writer.isOpened() else None), "cv2"


def detect_video(
    upload_path: Path,
    original_filename: Optional[str],
    *,
    conf_threshold: Optional[float] = None,
    location: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Validate an uploaded video, run smooth YOLO inference across frames, and write H.264 MP4."""
    meta = validate_ai_video_file(upload_path, original_filename=original_filename)
    threshold = _clamp_threshold(conf_threshold)

    native_fps = float(meta["fps"])
    width = int(meta["width"])
    height = int(meta["height"])
    total_frame_count = int(meta.get("frame_count") or 0)
    duration_sec = round(float(meta["duration_s"]), 2)
    # Run smooth per-frame inference on GPU/PyTorch; use faster adaptive sampling + lightweight
    # H.264 encoding on CPU-only ONNX cloud tiers (Render Free 0.1 vCPU).
    fast_cloud = ml_detection.is_onnx_cpu_mode()
    if fast_cloud:
        step = max(1, total_frame_count // 12) if total_frame_count > 0 else max(1, int(round(native_fps)))
    elif 0 < total_frame_count <= 900:
        step = 1
    elif total_frame_count > 900:
        step = max(1, total_frame_count // 600)
    else:
        step = compute_step(native_fps)

    detection_id = f"DET-{uuid.uuid4().hex[:8].upper()}"
    out_dir = ai_output_dir()
    preview_orig_name = f"{detection_id}_original.png"
    preview_ann_name = f"{detection_id}_annotated.png"
    video_out_name = f"{detection_id}_annotated.mp4"
    video_out_path = out_dir / video_out_name

    capture = cv2.VideoCapture(str(upload_path))
    if not capture.isOpened():
        raise InvalidVideoError("Uploaded file could not be decoded as a video.")

    writer, writer_kind = _open_browser_mp4_writer(
        video_out_path, native_fps, width, height, fast_cloud=fast_cloud
    )

    started = time.perf_counter()
    all_items: list[dict[str, Any]] = []
    frame_results: list[dict[str, Any]] = []
    frames_processed = 0
    best_preview_orig: Optional[np.ndarray] = None
    best_preview_ann: Optional[np.ndarray] = None
    best_preview_score = -1

    latest_raw: list[dict[str, Any]] = []
    latest_annotated_input: list[dict[str, Any]] = []
    frame_index = 0
    next_sample_index = 0
    keyframe_stride = max(1, (total_frame_count // max(1, step)) // 20) if total_frame_count > 0 else 1

    completed_ok = False
    try:
        while True:
            ok, frame = capture.read()
            if not ok or frame is None:
                break

            if frame_index == next_sample_index:
                ts_ms = frame_timestamp_ms(frame_index, native_fps)
                ts_sec = ts_ms / 1000.0
                latest_raw = ml_detection.predict(frame, conf_threshold=threshold)
                frames_processed += 1
                next_sample_index += step

                frame_items = [
                    _format_detection_item(
                        raw,
                        width,
                        height,
                        frame_index=frame_index,
                        timestamp_sec=ts_sec,
                    )
                    for raw in latest_raw
                ]
                latest_annotated_input = [
                    {**raw, "severity": item["severity"]}
                    for raw, item in zip(latest_raw, frame_items)
                ]
                all_items.extend(frame_items)

                annotated_frame = (
                    ml_detection.annotate_frame(frame, latest_annotated_input)
                    if latest_annotated_input
                    else frame.copy()
                )

                if frame_index == 0 or len(frame_items) > best_preview_score:
                    best_preview_orig = frame.copy()
                    best_preview_ann = annotated_frame.copy()
                    best_preview_score = len(frame_items)

                should_capture_thumb = (
                    len(frame_items) > 0
                    and len(frame_results) < 24
                    and (
                        len(frame_results) == 0
                        or frames_processed % keyframe_stride == 0
                        or len(frame_items) >= best_preview_score
                    )
                )
                if should_capture_thumb:
                    thumb_name = f"{detection_id}_f{frame_index:04d}.png"
                    cv2.imwrite(str(out_dir / thumb_name), annotated_frame)
                    frame_results.append(
                        {
                            "frame_index": frame_index,
                            "timestamp_sec": round(ts_sec, 2),
                            "timestamp_formatted": _format_timestamp(ts_sec),
                            "detection_count": len(frame_items),
                            "thumbnail_url": f"/media/ai/{thumb_name}",
                            "detections": frame_items,
                        }
                    )
            else:
                annotated_frame = (
                    ml_detection.annotate_frame(frame, latest_annotated_input)
                    if latest_annotated_input
                    else frame
                )

            if writer is not None:
                if writer_kind == "ffmpeg" and writer.stdin is not None:
                    try:
                        writer.stdin.write(annotated_frame.tobytes())
                    except BrokenPipeError:
                        writer_kind = "failed"
                elif writer_kind == "cv2":
                    writer.write(annotated_frame)
            frame_index += 1
        completed_ok = True
    finally:
        capture.release()
        if writer is not None:
            if writer_kind in ("ffmpeg", "failed"):
                try:
                    if writer.stdin is not None:
                        writer.stdin.close()
                except Exception:
                    pass
                try:
                    writer.wait(timeout=30)
                except Exception:
                    writer.kill()
            elif writer_kind == "cv2":
                writer.release()
        if not completed_ok:
            video_out_path.unlink(missing_ok=True)

    if frames_processed == 0:
        video_out_path.unlink(missing_ok=True)
        raise InvalidVideoError("No readable frames were found in the uploaded video.")

    processing_ms = round((time.perf_counter() - started) * 1000.0, 2)

    if best_preview_orig is not None:
        cv2.imwrite(str(out_dir / preview_orig_name), best_preview_orig)
    if best_preview_ann is not None:
        cv2.imwrite(str(out_dir / preview_ann_name), best_preview_ann)

    video_url: Optional[str] = None
    if video_out_path.is_file() and video_out_path.stat().st_size > 0:
        video_url = f"/media/ai/{video_out_name}"
    else:
        video_out_path.unlink(missing_ok=True)

    highest_severity, category_breakdown, severity_breakdown = _summarize_detections(all_items)
    ai_status = ml_detection.get_ai_status()

    return {
        "detection_id": detection_id,
        "status": "success",
        "model_status": ai_status["status"],
        "model_name": ai_status["model_name"],
        "device": ai_status["device"],
        "media_type": "video",
        "filename": _safe_filename(original_filename, "road-video.mp4"),
        "width": width,
        "height": height,
        "duration_sec": duration_sec,
        "frames_processed": frames_processed,
        "total_frames": frame_index,
        "processing_ms": processing_ms,
        "processing_time_ms": processing_ms,
        "confidence_threshold": threshold,
        "original_url": f"/media/ai/{preview_orig_name}",
        "annotated_url": f"/media/ai/{preview_ann_name}",
        "annotated_video_url": video_url,
        "total_detections": len(all_items),
        "highest_severity": highest_severity,
        "category_breakdown": category_breakdown,
        "severity_breakdown": severity_breakdown,
        "detections": all_items,
        "frames": frame_results,
        "location": location
        or {
            "location_name": "Uploaded Corridor Video",
            "corridor": "Field Dashcam",
            "city": "Unspecified",
            "latitude": 28.4595,
            "longitude": 77.0266,
        },
    }
