"""
Seed data & synthetic road-surface sample media generator for RAAHRAKSHAK dummy backend.
Generates realistic road surface images and a short dashcam video using OpenCV so every
seeded inspection and sample test file has real images, bounding boxes, and annotated media.
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from detector import analyze_frame_bgr, summarize_detections

ROAD_CORRIDORS = [
    {
        "location_name": "NH-48 Hero Honda Chowk Flyover",
        "corridor": "NH-48 Delhi–Gurugram Expressway",
        "city": "Gurugram",
        "state": "Haryana",
        "lat": 28.4421,
        "lng": 77.0185,
        "roads_count": 4,
    },
    {
        "location_name": "Western Express Hwy Jogeshwari Junction",
        "corridor": "Western Express Highway (WEH)",
        "city": "Mumbai",
        "state": "Maharashtra",
        "lat": 19.1363,
        "lng": 72.8559,
        "roads_count": 5,
    },
    {
        "location_name": "Outer Ring Road Marathahalli Bridge",
        "corridor": "Bengaluru Outer Ring Road",
        "city": "Bengaluru",
        "state": "Karnataka",
        "lat": 12.9569,
        "lng": 77.7011,
        "roads_count": 4,
    },
    {
        "location_name": "Mumbai–Pune Expressway Khalapur Toll",
        "corridor": "Yashwantrao Chavan Expressway",
        "city": "Khalapur",
        "state": "Maharashtra",
        "lat": 18.8312,
        "lng": 73.2856,
        "roads_count": 3,
    },
    {
        "location_name": "Delhi Ring Road Ashram Underpass",
        "corridor": "Mahatma Gandhi Marg (Ring Road)",
        "city": "New Delhi",
        "state": "Delhi",
        "lat": 28.5714,
        "lng": 77.2591,
        "roads_count": 4,
    },
    {
        "location_name": "OMR Sholinganallur IT Corridor",
        "corridor": "Old Mahabalipuram Road (SH-49A)",
        "city": "Chennai",
        "state": "Tamil Nadu",
        "lat": 12.9010,
        "lng": 80.2279,
        "roads_count": 3,
    },
    {
        "location_name": "Hyderabad ORR Gachibowli Interchange",
        "corridor": "Nehru Outer Ring Road",
        "city": "Hyderabad",
        "state": "Telangana",
        "lat": 17.4401,
        "lng": 78.3489,
        "roads_count": 4,
    },
    {
        "location_name": "SG Highway Thaltej Cross Road",
        "corridor": "Sarkhej–Gandhinagar Highway",
        "city": "Ahmedabad",
        "state": "Gujarat",
        "lat": 23.0496,
        "lng": 72.5173,
        "roads_count": 3,
    },
    {
        "location_name": "EM Bypass Science City Sector",
        "corridor": "Eastern Metropolitan Bypass",
        "city": "Kolkata",
        "state": "West Bengal",
        "lat": 22.5407,
        "lng": 88.3965,
        "roads_count": 3,
    },
    {
        "location_name": "NH-52 Sikar Road Flyover",
        "corridor": "NH-52 Jaipur–Sikar Corridor",
        "city": "Jaipur",
        "state": "Rajasthan",
        "lat": 26.9762,
        "lng": 75.7712,
        "roads_count": 3,
    },
    {
        "location_name": "NH-44 Attibele Border Stretch",
        "corridor": "NH-44 Bengaluru–Hosur",
        "city": "Bengaluru",
        "state": "Karnataka",
        "lat": 12.7795,
        "lng": 77.7719,
        "roads_count": 3,
    },
    {
        "location_name": "Eastern Freeway Chembur Ramp",
        "corridor": "Eastern Freeway Corridor",
        "city": "Mumbai",
        "state": "Maharashtra",
        "lat": 19.0522,
        "lng": 72.8995,
        "roads_count": 3,
    },
]


def _make_road_canvas(seed: int, width: int = 960, height: int = 540, variant: str = "pothole") -> np.ndarray:
    """Create a realistic asphalt road scene with lane lines and specific damage defects."""
    rng = np.random.default_rng(seed)
    # Asphalt base gradient (sky horizon at top 14%, road below)
    img = np.zeros((height, width, 3), dtype=np.uint8)
    horizon = int(height * 0.14)
    img[:horizon, :] = (46, 38, 30)  # dusk/overcast sky
    img[horizon:, :] = (58, 60, 64)

    # Asphalt speckle noise
    noise = rng.integers(-14, 15, size=(height - horizon, width, 1), dtype=np.int16)
    road_slice = img[horizon:, :].astype(np.int16) + noise
    img[horizon:, :] = np.clip(road_slice, 20, 120).astype(np.uint8)

    # Perspective road shoulders & dashed center lane line
    cv2.line(img, (int(width * 0.18), horizon), (int(width * 0.03), height), (195, 200, 205), 4)
    cv2.line(img, (int(width * 0.82), horizon), (int(width * 0.97), height), (195, 200, 205), 4)
    for step in range(5):
        y1 = horizon + int((height - horizon) * (step * 0.2 + 0.03))
        y2 = horizon + int((height - horizon) * (step * 0.2 + 0.13))
        cv2.line(img, (width // 2, y1), (width // 2, y2), (210, 185, 85), 5)

    # Draw distinct road defects so OpenCV contour detector picks them up accurately
    if variant in ("pothole", "mixed"):
        cx = int(width * rng.uniform(0.32, 0.68))
        cy = int(height * rng.uniform(0.52, 0.78))
        rx = int(rng.integers(45, 88))
        ry = int(rng.integers(28, 52))
        cv2.ellipse(img, (cx, cy), (rx + 10, ry + 8), 8, 0, 360, (34, 34, 36), -1)
        cv2.ellipse(img, (cx, cy), (rx, ry), 8, 0, 360, (16, 16, 18), -1)
        cv2.ellipse(img, (cx, cy), (rx + 4, ry + 4), 8, 0, 360, (125, 125, 130), 2)

    if variant in ("alligator", "mixed"):
        bx = int(width * rng.uniform(0.22, 0.55))
        by = int(height * rng.uniform(0.42, 0.72))
        for _ in range(18):
            x1 = bx + int(rng.integers(-65, 65))
            y1 = by + int(rng.integers(-40, 40))
            x2 = x1 + int(rng.integers(-45, 45))
            y2 = y1 + int(rng.integers(-30, 30))
            cv2.line(img, (x1, y1), (x2, y2), (18, 18, 20), 3)

    if variant in ("transverse", "longitudinal", "mixed"):
        if variant == "longitudinal":
            x0 = int(width * rng.uniform(0.30, 0.72))
            pts = np.array(
                [[x0 + int(rng.integers(-12, 12)), int(height * (0.28 + i * 0.12))] for i in range(6)],
                dtype=np.int32,
            )
            cv2.polylines(img, [pts], False, (14, 14, 16), 4)
        else:
            y0 = int(height * rng.uniform(0.46, 0.76))
            pts = np.array(
                [[int(width * (0.22 + i * 0.11)), y0 + int(rng.integers(-10, 10))] for i in range(6)],
                dtype=np.int32,
            )
            cv2.polylines(img, [pts], False, (14, 14, 16), 4)

    if variant == "edge":
        pts = np.array(
            [
                [int(width * 0.04), int(height * 0.52)],
                [int(width * 0.16), int(height * 0.58)],
                [int(width * 0.12), int(height * 0.74)],
                [int(width * 0.03), int(height * 0.80)],
            ],
            dtype=np.int32,
        )
        cv2.fillPoly(img, [pts], (22, 22, 24))
        cv2.polylines(img, [pts], True, (130, 126, 118), 2)

    return img


def ensure_seed_data(media_dir: Path, data_dir: Path) -> Path:
    """Create sample road media and seed inspections DB if not already initialized."""
    samples_dir = media_dir / "samples"
    uploads_dir = media_dir / "uploads"
    samples_dir.mkdir(parents=True, exist_ok=True)
    uploads_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)

    db_path = data_dir / "inspections.json"
    if db_path.exists():
        return db_path

    # 1. Generate 4 downloadable/testable sample images + 1 sample dashcam video
    sample_specs = [
        ("sample-nh48-pothole.png", "NH-48 Severe Pothole & Cracking", "mixed", 101),
        ("sample-orr-alligator.png", "Bengaluru ORR Alligator Fatigue", "alligator", 202),
        ("sample-weh-longitudinal.png", "Mumbai WEH Longitudinal Fissure", "longitudinal", 303),
        ("sample-edge-break.png", "Highway Shoulder Edge Break", "edge", 404),
    ]
    samples_meta: list[dict[str, Any]] = []
    for fname, title, variant, seed_num in sample_specs:
        canvas = _make_road_canvas(seed_num, variant=variant)
        cv2.imwrite(str(samples_dir / fname), canvas)
        samples_meta.append(
            {
                "filename": fname,
                "title": title,
                "media_type": "image",
                "url": f"/media/samples/{fname}",
            }
        )

    # Create sample short dashcam video (4 seconds @ 12 fps)
    sample_video_name = "sample-highway-dashcam.webm"
    sample_video_path = samples_dir / sample_video_name
    vw = cv2.VideoWriter(str(sample_video_path), cv2.VideoWriter_fourcc(*"VP80"), 12.0, (640, 360))
    if not vw.isOpened():
        vw.release()
        if sample_video_path.exists():
            sample_video_path.unlink(missing_ok=True)
        sample_video_name = "sample-highway-dashcam.mp4"
        sample_video_path = samples_dir / sample_video_name
        vw = cv2.VideoWriter(str(sample_video_path), cv2.VideoWriter_fourcc(*"mp4v"), 12.0, (640, 360))
    if vw.isOpened():
        variants = ["pothole", "alligator", "transverse", "mixed"]
        for i in range(48):
            v_kind = variants[(i // 12) % len(variants)]
            frame = _make_road_canvas(700 + (i // 6), width=640, height=360, variant=v_kind)
            vw.write(frame)
        vw.release()
        samples_meta.append(
            {
                "filename": sample_video_name,
                "title": "NH-48 Dashcam Survey Clip (4s)",
                "media_type": "video",
                "url": f"/media/samples/{sample_video_name}",
            }
        )

    # 2. Seed 18 realistic inspection records over the last 21 days
    rng = random.Random(42)
    now = datetime.now(timezone.utc)
    variants_cycle = ["mixed", "pothole", "alligator", "longitudinal", "transverse", "edge"]
    statuses = ["Verified", "Pending Review", "Dispatched", "Resolved", "Pending Review", "Verified"]

    inspections: list[dict[str, Any]] = []
    for i in range(18):
        corridor = ROAD_CORRIDORS[i % len(ROAD_CORRIDORS)]
        variant = variants_cycle[i % len(variants_cycle)]
        insp_id = f"INSP-{202600 + i + 1}"
        days_ago = i * 1 + (i // 3)
        created_at = (now - timedelta(days=days_ago, hours=rng.randint(1, 14))).isoformat()

        img = _make_road_canvas(5000 + i, variant=variant)
        detections, annotated = analyze_frame_bgr(img, confidence_threshold=0.45)

        orig_file = f"{insp_id}_orig.png"
        ann_file = f"{insp_id}_annotated.png"
        cv2.imwrite(str(uploads_dir / orig_file), img)
        cv2.imwrite(str(uploads_dir / ann_file), annotated)

        highest, category_breakdown, severity_breakdown = summarize_detections(detections)
        primary_category = (
            max(category_breakdown.items(), key=lambda x: x[1])[0]
            if category_breakdown
            else "Surface Ravelling"
        )
        avg_conf = (
            round(sum(d["confidence"] for d in detections) / len(detections), 3)
            if detections
            else 0.72
        )

        # Slight jitter for secondary markers in same city
        lat = round(corridor["lat"] + rng.uniform(-0.012, 0.012), 5)
        lng = round(corridor["lng"] + rng.uniform(-0.012, 0.012), 5)

        inspections.append(
            {
                "id": insp_id,
                "created_at": created_at,
                "location_name": corridor["location_name"],
                "corridor": corridor["corridor"],
                "city": corridor["city"],
                "state": corridor["state"],
                "latitude": lat,
                "longitude": lng,
                "media_type": "video" if i in (2, 9) else "image",
                "source_filename": f"survey_{corridor['city'].lower()}_{i+1:02d}.{'mp4' if i in (2, 9) else 'png'}",
                "original_url": f"/media/uploads/{orig_file}",
                "annotated_url": f"/media/uploads/{ann_file}",
                "primary_category": primary_category,
                "severity": highest,
                "confidence": avg_conf,
                "total_detections": len(detections),
                "category_breakdown": category_breakdown,
                "severity_breakdown": severity_breakdown,
                "detections": detections,
                "review_status": statuses[i % len(statuses)],
                "notes": f"Automated survey segment #{i+1:02d} on {corridor['corridor']}.",
                "inspector": "AI Autonomous Patrol Unit" if i % 2 == 0 else "Field Drone Alpha-04",
            }
        )

    notifications = [
        {
            "id": "NOTIF-01",
            "title": "Critical pothole cluster flagged on NH-48",
            "message": f"{inspections[0]['location_name']} recorded {inspections[0]['total_detections']} defects requiring priority dispatch.",
            "severity": "Critical",
            "created_at": inspections[0]["created_at"],
            "read": False,
            "inspection_id": inspections[0]["id"],
        },
        {
            "id": "NOTIF-02",
            "title": "Pending verification on Western Express Hwy",
            "message": f"{inspections[1]['id']} awaiting structural engineer sign-off.",
            "severity": "High",
            "created_at": inspections[1]["created_at"],
            "read": False,
            "inspection_id": inspections[1]["id"],
        },
        {
            "id": "NOTIF-03",
            "title": "Dashcam survey batch completed",
            "message": "Video pipeline finished scanning 1080p corridor footage on Bengaluru ORR.",
            "severity": "Medium",
            "created_at": inspections[2]["created_at"],
            "read": True,
            "inspection_id": inspections[2]["id"],
        },
    ]

    settings = {
        "default_confidence_threshold": 0.45,
        "auto_save_inspections": False,
        "default_map_layer": "markers",
        "table_density": "comfortable",
        "theme_high_contrast_grid": False,
        "reduce_motion": False,
        "notify_critical_alerts": True,
        "notify_sound_enabled": False,
        "confidence_alert_cutoff": 0.75,
        "app_version": "1.0.0",
    }

    payload = {
        "inspections": inspections,
        "notifications": notifications,
        "settings": settings,
        "samples": samples_meta,
        "last_sync": now.isoformat(),
    }
    db_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return db_path
