"""
RAAHRAKSHAK Road Damage Detection Pipeline (Dummy Backend CV Analyzer).
Uses OpenCV + NumPy + Pillow to inspect uploaded road images and videos,
detect candidate distress regions, classify road damage, draw annotated media,
and return structured detection payloads.
"""

from __future__ import annotations

import time
import uuid
from pathlib import Path
from typing import Any

import cv2
import numpy as np

DAMAGE_CLASSES = [
    "Pothole",
    "Alligator Crack",
    "Longitudinal Crack",
    "Transverse Crack",
    "Edge Break",
    "Surface Ravelling",
    "Manhole Subsidence",
]

SEVERITY_COLORS_BGR = {
    "Low": (138, 201, 53),       # #35C98A
    "Medium": (91, 196, 242),    # #F2C45B
    "High": (77, 145, 255),      # #FF914D
    "Critical": (99, 82, 255),   # #FF5263
}

SEVERITY_RANK = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}


def _classify_region(
    aspect_ratio: float,
    area_ratio: float,
    mean_intensity: float,
    edge_density: float,
    cy_norm: float,
    cx_norm: float,
) -> tuple[str, str, float]:
    """Deterministically classify a candidate contour region into a road damage class."""
    if cx_norm < 0.14 or cx_norm > 0.86:
        damage_type = "Edge Break"
    elif aspect_ratio > 2.6:
        damage_type = "Transverse Crack"
    elif aspect_ratio < 0.48:
        damage_type = "Longitudinal Crack"
    elif mean_intensity < 95 and area_ratio > 0.012:
        damage_type = "Pothole"
    elif edge_density > 0.22 and area_ratio > 0.018:
        damage_type = "Alligator Crack"
    elif mean_intensity < 115 and 0.72 <= aspect_ratio <= 1.38 and area_ratio < 0.03:
        damage_type = "Manhole Subsidence"
    else:
        damage_type = "Surface Ravelling"

    # Compute realistic confidence score from visual signal strength
    raw_conf = 0.62 + min(0.24, edge_density * 0.55) + min(0.11, (130 - min(mean_intensity, 130)) / 900.0)
    confidence = round(float(np.clip(raw_conf, 0.54, 0.97)), 3)

    # Severity calculation based on class + area + road placement (lower frame = closer/vehicle path)
    severity_score = area_ratio * 22.0 + edge_density * 2.1 + (0.4 if damage_type in ("Pothole", "Alligator Crack") else 0.15)
    if cy_norm > 0.55:
        severity_score += 0.25

    if severity_score >= 1.25 or (damage_type == "Pothole" and area_ratio > 0.025):
        severity = "Critical"
    elif severity_score >= 0.85:
        severity = "High"
    elif severity_score >= 0.52:
        severity = "Medium"
    else:
        severity = "Low"

    return damage_type, severity, confidence


def analyze_frame_bgr(
    frame_bgr: np.ndarray,
    confidence_threshold: float = 0.45,
) -> tuple[list[dict[str, Any]], np.ndarray]:
    """
    Analyze a BGR image frame for road damage regions and produce an annotated BGR image.
    """
    h, w = frame_bgr.shape[:2]
    gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)

    # Detect dark depressions + high-frequency crack textures
    edges = cv2.Canny(blurred, 48, 135)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
    dilated = cv2.dilate(edges, kernel, iterations=2)

    # Also detect dark patches (potholes/manholes) via adaptive threshold
    dark_thresh = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 10
    )
    combined = cv2.bitwise_or(dilated, cv2.morphologyEx(dark_thresh, cv2.MORPH_OPEN, kernel))

    contours, _ = cv2.findContours(combined, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    img_area = float(w * h)

    candidates: list[tuple[float, int, int, int, int]] = []
    for cnt in contours:
        x, y, bw, bh = cv2.boundingRect(cnt)
        box_area = float(bw * bh)
        area_ratio = box_area / img_area
        if area_ratio < 0.0028 or area_ratio > 0.42:
            continue
        if bw < 18 or bh < 14:
            continue
        # Focus primarily on road surface (lower 88% unless strong)
        if (y + bh * 0.5) / h < 0.12:
            continue
        candidates.append((box_area, x, y, bw, bh))

    # Sort largest/most prominent first and cap detections cleanly
    candidates.sort(key=lambda item: item[0], reverse=True)

    # Non-maximum-like filtering to avoid heavily overlapping duplicate boxes
    selected: list[tuple[int, int, int, int]] = []
    for _, x, y, bw, bh in candidates:
        overlaps = False
        for sx, sy, sw, sh in selected:
            ix1 = max(x, sx)
            iy1 = max(y, sy)
            ix2 = min(x + bw, sx + sw)
            iy2 = min(y + bh, sy + sh)
            if ix2 > ix1 and iy2 > iy1:
                inter = (ix2 - ix1) * (iy2 - iy1)
                if inter / float(min(bw * bh, sw * sh)) > 0.45:
                    overlaps = True
                    break
        if not overlaps:
            selected.append((x, y, bw, bh))
        if len(selected) >= 7:
            break

    detections: list[dict[str, Any]] = []
    annotated = frame_bgr.copy()

    for idx, (x, y, bw, bh) in enumerate(selected, start=1):
        roi_gray = gray[y : y + bh, x : x + bw]
        roi_edges = edges[y : y + bh, x : x + bw]
        mean_intensity = float(np.mean(roi_gray)) if roi_gray.size else 128.0
        edge_density = float(np.count_nonzero(roi_edges)) / float(max(1, roi_edges.size))
        aspect_ratio = float(bw) / float(max(1, bh))
        area_ratio = float(bw * bh) / img_area
        cx_norm = (x + bw * 0.5) / float(w)
        cy_norm = (y + bh * 0.5) / float(h)

        label, severity, confidence = _classify_region(
            aspect_ratio, area_ratio, mean_intensity, edge_density, cy_norm, cx_norm
        )

        if confidence < confidence_threshold:
            continue

        det = {
            "id": f"DET-{idx:02d}",
            "label": label,
            "severity": severity,
            "confidence": confidence,
            "bbox": {
                "x": round(x / float(w), 4),
                "y": round(y / float(h), 4),
                "width": round(bw / float(w), 4),
                "height": round(bh / float(h), 4),
            },
            "pixel_bbox": {"x": int(x), "y": int(y), "width": int(bw), "height": int(bh)},
            "area_percentage": round(area_ratio * 100.0, 2),
        }
        detections.append(det)

        color = SEVERITY_COLORS_BGR.get(severity, (255, 184, 40))
        thickness = max(2, int(round(min(w, h) / 280)))
        cv2.rectangle(annotated, (x, y), (x + bw, y + bh), color, thickness)

        # Draw corner accents for precision command-center look
        corner_len = min(18, max(8, bw // 4, bh // 4))
        for cx, cy, dx, dy in [
            (x, y, 1, 1),
            (x + bw, y, -1, 1),
            (x, y + bh, 1, -1),
            (x + bw, y + bh, -1, -1),
        ]:
            cv2.line(annotated, (cx, cy), (cx + dx * corner_len, cy), color, thickness + 1)
            cv2.line(annotated, (cx, cy), (cx, cy + dy * corner_len), color, thickness + 1)

        tag = f"{label} {int(round(confidence * 100))}% [{severity.upper()}]"
        font_scale = max(0.42, min(0.65, w / 1400.0))
        (tw, th), baseline = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, font_scale, 1)
        ty = max(th + 10, y)
        cv2.rectangle(annotated, (x, ty - th - 10), (min(w, x + tw + 12), ty), (12, 20, 34), -1)
        cv2.rectangle(annotated, (x, ty - th - 10), (min(w, x + tw + 12), ty), color, 1)
        cv2.putText(
            annotated,
            tag,
            (x + 6, ty - 5),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (232, 240, 250),
            1,
            cv2.LINE_AA,
        )

    return detections, annotated


def summarize_detections(detections: list[dict[str, Any]]) -> tuple[str, dict[str, int], dict[str, int]]:
    """Compute highest severity, category breakdown, and severity breakdown."""
    category_breakdown: dict[str, int] = {}
    severity_breakdown: dict[str, int] = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    highest = "Low"

    for det in detections:
        lbl = det["label"]
        sev = det["severity"]
        category_breakdown[lbl] = category_breakdown.get(lbl, 0) + 1
        severity_breakdown[sev] = severity_breakdown.get(sev, 0) + 1
        if SEVERITY_RANK.get(sev, 0) > SEVERITY_RANK.get(highest, 0):
            highest = sev

    if not detections:
        highest = "Low"

    return highest, category_breakdown, severity_breakdown


def run_image_detection(
    file_bytes: bytes,
    filename: str,
    upload_dir: Path,
    confidence_threshold: float = 0.45,
) -> dict[str, Any]:
    """Decode uploaded image bytes, analyze for road damage, and save original + annotated images."""
    started = time.perf_counter()
    np_arr = np.frombuffer(file_bytes, np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image file. Upload a valid JPG, PNG, or WebP image.")

    h, w = img.shape[:2]
    det_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"

    detections, annotated = analyze_frame_bgr(img, confidence_threshold=confidence_threshold)

    orig_name = f"{det_id}_orig.png"
    ann_name = f"{det_id}_annotated.png"
    cv2.imwrite(str(upload_dir / orig_name), img)
    cv2.imwrite(str(upload_dir / ann_name), annotated)

    highest, category_breakdown, severity_breakdown = summarize_detections(detections)
    elapsed_ms = int(round((time.perf_counter() - started) * 1000))

    return {
        "detection_id": det_id,
        "media_type": "image",
        "filename": filename,
        "width": int(w),
        "height": int(h),
        "processing_ms": elapsed_ms,
        "confidence_threshold": confidence_threshold,
        "original_url": f"/media/uploads/{orig_name}",
        "annotated_url": f"/media/uploads/{ann_name}",
        "total_detections": len(detections),
        "highest_severity": highest,
        "category_breakdown": category_breakdown,
        "severity_breakdown": severity_breakdown,
        "detections": detections,
    }


def run_video_detection(
    video_path: Path,
    filename: str,
    upload_dir: Path,
    confidence_threshold: float = 0.45,
) -> dict[str, Any]:
    """Sample video frames, detect road damages with timestamps, and render annotated video if supported."""
    started = time.perf_counter()
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError("Unable to decode uploaded video file.")

    fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 640)
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 360)
    duration_sec = round(total_frames / fps, 2) if total_frames > 0 and fps > 0 else 0.0

    det_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
    sample_interval = max(1, int(round(fps * 0.75)))
    if total_frames > 0 and total_frames // sample_interval > 10:
        sample_interval = max(1, total_frames // 10)

    # Try VP8 webm for broad Chrome playback, fallback to mp4v if unavailable
    ann_video_name = f"{det_id}_annotated.webm"
    ann_video_path = upload_dir / ann_video_name
    writer = cv2.VideoWriter(str(ann_video_path), cv2.VideoWriter_fourcc(*"VP80"), min(fps, 15.0), (w, h))
    if not writer.isOpened():
        writer.release()
        if ann_video_path.exists():
            ann_video_path.unlink(missing_ok=True)
        ann_video_name = f"{det_id}_annotated.mp4"
        ann_video_path = upload_dir / ann_video_name
        writer = cv2.VideoWriter(str(ann_video_path), cv2.VideoWriter_fourcc(*"mp4v"), min(fps, 15.0), (w, h))

    has_video_writer = writer.isOpened()
    frame_results: list[dict[str, Any]] = []
    all_detections: list[dict[str, Any]] = []
    first_orig_url: str | None = None
    first_ann_url: str | None = None
    last_detections: list[dict[str, Any]] = []

    frame_idx = 0
    sampled_count = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break

        if frame_idx % sample_interval == 0 and sampled_count < 12:
            sampled_count += 1
            dets, annotated = analyze_frame_bgr(frame, confidence_threshold=confidence_threshold)
            last_detections = dets
            ts_sec = round(frame_idx / fps, 2) if fps > 0 else 0.0
            mins = int(ts_sec // 60)
            secs = ts_sec % 60
            ts_fmt = f"{mins:02d}:{secs:05.2f}"

            keyframe_name = f"{det_id}_f{frame_idx:04d}.png"
            cv2.imwrite(str(upload_dir / keyframe_name), annotated)
            if first_orig_url is None:
                orig_kf = f"{det_id}_f{frame_idx:04d}_orig.png"
                cv2.imwrite(str(upload_dir / orig_kf), frame)
                first_orig_url = f"/media/uploads/{orig_kf}"
                first_ann_url = f"/media/uploads/{keyframe_name}"

            for d in dets:
                all_detections.append({**d, "frame_index": frame_idx, "timestamp_sec": ts_sec})

            frame_results.append(
                {
                    "frame_index": frame_idx,
                    "timestamp_sec": ts_sec,
                    "timestamp_formatted": ts_fmt,
                    "detection_count": len(dets),
                    "thumbnail_url": f"/media/uploads/{keyframe_name}",
                    "detections": dets,
                }
            )
            if has_video_writer:
                writer.write(annotated)
        elif has_video_writer:
            # Reuse last annotations lightly on intermediate frames for smooth playback
            out_frame = frame.copy()
            for d in last_detections:
                pb = d["pixel_bbox"]
                color = SEVERITY_COLORS_BGR.get(d["severity"], (255, 184, 40))
                cv2.rectangle(out_frame, (pb["x"], pb["y"]), (pb["x"] + pb["width"], pb["y"] + pb["height"]), color, 2)
            writer.write(out_frame)

        frame_idx += 1
        if frame_idx > 450:  # Cap demo processing length for snappy hackathon responsiveness
            break

    cap.release()
    if has_video_writer:
        writer.release()

    annotated_video_url = (
        f"/media/uploads/{ann_video_name}"
        if has_video_writer and ann_video_path.exists() and ann_video_path.stat().st_size > 1024
        else None
    )

    highest, category_breakdown, severity_breakdown = summarize_detections(all_detections)
    elapsed_ms = int(round((time.perf_counter() - started) * 1000))

    return {
        "detection_id": det_id,
        "media_type": "video",
        "filename": filename,
        "width": w,
        "height": h,
        "duration_sec": duration_sec,
        "processing_ms": elapsed_ms,
        "confidence_threshold": confidence_threshold,
        "original_url": first_orig_url or "",
        "annotated_url": first_ann_url or "",
        "annotated_video_url": annotated_video_url,
        "total_detections": len(all_detections),
        "highest_severity": highest,
        "category_breakdown": category_breakdown,
        "severity_breakdown": severity_breakdown,
        "detections": all_detections[:30],
        "frames": frame_results,
    }
