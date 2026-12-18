"""Provisional severity scoring, priority banding, and segment scores.

Pure logic only: no I/O, database, or HTTP calls. All thresholds and weights
come from application configuration. Priority scores are a prototype triage
aid, never an engineering standard.
"""

import logging
import math
from typing import Mapping, Optional

from app.config import get_settings

logger = logging.getLogger("ps08.severity")

PRIORITY_HIGH = "HIGH"
PRIORITY_MEDIUM = "MEDIUM"
PRIORITY_LOW = "LOW"


def bbox_area_ratio(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    frame_width: float,
    frame_height: float,
) -> float:
    """Return bbox area divided by frame area.

    Inverted or zero-size boxes have zero area. Raises ValueError for an empty
    frame because the ratio would be undefined.
    """
    width = float(frame_width)
    height = float(frame_height)
    if width <= 0 or height <= 0:
        raise ValueError("frame dimensions must be positive")
    bbox_width = max(0.0, float(x2) - float(x1))
    bbox_height = max(0.0, float(y2) - float(y1))
    return (bbox_width * bbox_height) / (width * height)


def _class_weight(
    class_code: str, class_weights: Optional[Mapping[str, float]] = None
) -> float:
    weights = get_settings().class_weights if class_weights is None else class_weights
    if class_code not in weights:
        logger.warning(
            "Unknown class code '%s' has no scoring weight; using weight 0.", class_code
        )
        return 0.0
    return float(weights[class_code])


def detection_score(
    class_code: str,
    confidence: float,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    frame_width: float,
    frame_height: float,
    class_weights: Optional[Mapping[str, float]] = None,
) -> float:
    """Compute class_weight * confidence * (1 + bbox_area / frame_area)."""
    weight = _class_weight(class_code, class_weights)
    ratio = bbox_area_ratio(x1, y1, x2, y2, frame_width, frame_height)
    return weight * float(confidence) * (1.0 + ratio)


def priority_band(
    score: float,
    high_threshold: Optional[float] = None,
    medium_threshold: Optional[float] = None,
) -> str:
    """Map a score to HIGH / MEDIUM / LOW using configured thresholds.

    HIGH is score >= high_threshold, MEDIUM is medium_threshold <= score <
    high_threshold, and LOW is everything below medium_threshold.
    """
    settings = get_settings()
    high = settings.PRIORITY_HIGH if high_threshold is None else high_threshold
    medium = settings.PRIORITY_MEDIUM if medium_threshold is None else medium_threshold
    value = float(score)
    if value >= high:
        return PRIORITY_HIGH
    if value >= medium:
        return PRIORITY_MEDIUM
    return PRIORITY_LOW


def segment_index(
    video_timestamp_ms: float, window_s: Optional[float] = None
) -> int:
    """Return the fixed-window segment index for a video timestamp.

    ASSUMPTION: when no GPS track is available, a segment is a fixed time
    window of SEGMENT_WINDOW_S seconds starting at timestamp 0.
    """
    settings = get_settings()
    window = settings.SEGMENT_WINDOW_S if window_s is None else float(window_s)
    if window <= 0:
        raise ValueError("segment window must be positive")
    return int(math.floor(float(video_timestamp_ms) / (window * 1000.0)))


def segment_scores(
    detections: list[dict], window_s: Optional[float] = None
) -> dict[int, float]:
    """Return segment scores as the sum of unique cluster scores per segment.

    Each input detection must contain ``cluster_id``, ``video_timestamp_ms``,
    and ``score``. A cluster's score is the MAX of its detections' scores.
    ASSUMPTION: a cluster belongs to the fixed SEGMENT_WINDOW_S segment that
    contains its earliest detection, so every unique defect is counted once.
    """
    clusters: dict[object, dict] = {}
    for position, detection in enumerate(detections or []):
        cluster_key = detection.get("cluster_id")
        if cluster_key is None:
            cluster_key = ("unclustered", position)
        score = float(detection.get("score", 0.0) or 0.0)
        timestamp_ms = float(detection.get("video_timestamp_ms", 0) or 0)
        entry = clusters.get(cluster_key)
        if entry is None:
            clusters[cluster_key] = {"first_ms": timestamp_ms, "score": score}
        else:
            entry["first_ms"] = min(entry["first_ms"], timestamp_ms)
            entry["score"] = max(entry["score"], score)

    totals: dict[int, float] = {}
    for entry in clusters.values():
        index = segment_index(entry["first_ms"], window_s)
        totals[index] = totals.get(index, 0.0) + float(entry["score"])
    return dict(sorted(totals.items()))
