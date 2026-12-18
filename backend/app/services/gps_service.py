"""GPS track validation and detection location matching.

A GPS track is a list of timestamped samples supplied with the inspection
video. This module validates the track, matches each detection to the nearest
sample within the configured tolerance, and never invents coordinates.

ASSUMPTION: the official PS08 GPS track input format is not specified in the
problem statement. This backend accepts JSON samples shaped as
``{"timestamp_ms", "latitude", "longitude", "accuracy_m"}`` in time order.
"""

import logging
import math
from pathlib import Path
from typing import Any, Mapping, Optional, Sequence

import cv2

from app.config import get_settings
from app.services.supabase_service import repository
from app.utils.errors import AppError

logger = logging.getLogger("ps08.gps")

LOCATION_MATCHED = "matched"
LOCATION_UNAVAILABLE = "unavailable"


class GpsTrackError(AppError):
    """GPS track payload is structurally valid but semantically rejected."""

    status_code = 422
    code = "VALIDATION_ERROR"
    default_message = "Invalid GPS track."


def _as_finite_number(value: Any) -> Optional[float]:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    if not math.isfinite(number):
        return None
    return number


def validate_track(
    samples: Sequence[Mapping[str, Any]],
    video_duration_ms: Optional[float] = None,
) -> list[dict]:
    """Validate and normalize a GPS track, or raise ``GpsTrackError``.

    Rules:
      * at least 2 samples
      * strictly increasing timestamps
      * valid ranges: timestamp >= 0, latitude in [-90, 90], longitude in
        [-180, 180], accuracy in [0, GPS_MAX_ACCURACY_M]
      * the track overlaps the video duration when that duration is known
        (the first sample is not after the end of the video)
    """
    settings = get_settings()
    max_accuracy = float(settings.GPS_MAX_ACCURACY_M)

    if not samples or len(samples) < 2:
        raise GpsTrackError("GPS track requires at least 2 samples.")

    normalized: list[dict] = []
    previous_timestamp: Optional[float] = None
    for sample in samples:
        if not isinstance(sample, Mapping):
            raise GpsTrackError("GPS sample is malformed.")

        raw_timestamp = _as_finite_number(sample.get("timestamp_ms"))
        if raw_timestamp is None or raw_timestamp < 0 or raw_timestamp != int(raw_timestamp):
            raise GpsTrackError("GPS sample timestamp must be a non-negative integer.")
        timestamp_ms = int(raw_timestamp)

        latitude = _as_finite_number(sample.get("latitude"))
        longitude = _as_finite_number(sample.get("longitude"))
        accuracy_m = _as_finite_number(sample.get("accuracy_m"))
        if latitude is None or not (-90.0 <= latitude <= 90.0):
            raise GpsTrackError("GPS sample latitude is out of range.")
        if longitude is None or not (-180.0 <= longitude <= 180.0):
            raise GpsTrackError("GPS sample longitude is out of range.")
        if accuracy_m is None or accuracy_m < 0.0:
            raise GpsTrackError("GPS sample accuracy is out of range.")
        if accuracy_m > max_accuracy:
            raise GpsTrackError(
                "GPS sample accuracy exceeds the allowed maximum."
            )

        if previous_timestamp is not None and timestamp_ms <= previous_timestamp:
            raise GpsTrackError(
                "GPS sample timestamps must be strictly increasing."
            )

        normalized.append(
            {
                "timestamp_ms": timestamp_ms,
                "latitude": latitude,
                "longitude": longitude,
                "accuracy_m": accuracy_m,
            }
        )
        previous_timestamp = timestamp_ms

    if video_duration_ms is not None:
        duration_ms = _as_finite_number(video_duration_ms)
        if duration_ms is not None and duration_ms >= 0.0:
            if float(normalized[0]["timestamp_ms"]) > duration_ms:
                raise GpsTrackError("GPS track does not overlap the video duration.")

    return normalized


def _usable_samples(
    samples: Optional[Sequence[Mapping[str, Any]]], max_accuracy_m: float
) -> list[dict]:
    usable: list[dict] = []
    for sample in samples or []:
        if not isinstance(sample, Mapping):
            continue
        timestamp = _as_finite_number(sample.get("timestamp_ms"))
        latitude = _as_finite_number(sample.get("latitude"))
        longitude = _as_finite_number(sample.get("longitude"))
        accuracy = _as_finite_number(sample.get("accuracy_m"))
        if timestamp is None or timestamp < 0:
            continue
        if latitude is None or not (-90.0 <= latitude <= 90.0):
            continue
        if longitude is None or not (-180.0 <= longitude <= 180.0):
            continue
        if accuracy is None or accuracy < 0.0 or accuracy > max_accuracy_m:
            continue
        usable.append(
            {
                "timestamp_ms": timestamp,
                "latitude": latitude,
                "longitude": longitude,
                "accuracy_m": accuracy,
            }
        )
    usable.sort(key=lambda s: s["timestamp_ms"])
    return usable


def match_detections(
    detections: Sequence[Mapping[str, Any]],
    samples: Optional[Sequence[Mapping[str, Any]]],
    tolerance_ms: Optional[float] = None,
    max_accuracy_m: Optional[float] = None,
) -> list[dict]:
    """Return location fields for each detection, in input order.

    A detection is matched only when its timestamp lies inside the usable
    track's timestamp range and the nearest sample is within
    ``GPS_MATCH_TOLERANCE_MS``. Otherwise it gets nulls and ``unavailable``.
    Low-accuracy samples are ignored and never used for a match.
    """
    settings = get_settings()
    tolerance = (
        float(settings.GPS_MATCH_TOLERANCE_MS)
        if tolerance_ms is None
        else float(tolerance_ms)
    )
    max_accuracy = (
        float(settings.GPS_MAX_ACCURACY_M)
        if max_accuracy_m is None
        else float(max_accuracy_m)
    )
    usable = _usable_samples(samples, max_accuracy)

    results: list[dict] = []
    for detection in detections or []:
        unavailable = {
            "latitude": None,
            "longitude": None,
            "gps_accuracy_m": None,
            "location_status": LOCATION_UNAVAILABLE,
        }
        if not usable:
            results.append(unavailable)
            continue

        timestamp = _as_finite_number(detection.get("video_timestamp_ms"))
        if timestamp is None or timestamp < 0:
            results.append(unavailable)
            continue

        first_ts = usable[0]["timestamp_ms"]
        last_ts = usable[-1]["timestamp_ms"]
        if timestamp < first_ts or timestamp > last_ts:
            results.append(unavailable)
            continue

        nearest = usable[0]
        nearest_diff = abs(timestamp - float(nearest["timestamp_ms"]))
        for sample in usable[1:]:
            diff = abs(timestamp - float(sample["timestamp_ms"]))
            if diff < nearest_diff:
                nearest = sample
                nearest_diff = diff

        if nearest_diff > tolerance:
            results.append(unavailable)
            continue

        results.append(
            {
                "latitude": float(nearest["latitude"]),
                "longitude": float(nearest["longitude"]),
                "gps_accuracy_m": float(nearest["accuracy_m"]),
                "location_status": LOCATION_MATCHED,
            }
        )

    return results


def _video_duration_ms(
    job: Mapping[str, Any], detections: Sequence[Mapping[str, Any]]
) -> Optional[float]:
    """Best available video duration in milliseconds.

    ASSUMPTION: the uploaded video is deleted after processing (Phase 5), so
    when the file is gone the latest detection timestamp is used as the known
    end of the video timeline. With no detections the duration is unknown and
    the overlap check is skipped rather than guessed.
    """
    settings = get_settings()
    storage_path = job.get("video_storage_path")
    if storage_path:
        candidate = settings.upload_dir / Path(str(storage_path)).name
        if candidate.is_file():
            capture = cv2.VideoCapture(str(candidate))
            try:
                if capture.isOpened():
                    fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0)
                    frame_count = float(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0.0)
                    if (
                        math.isfinite(fps)
                        and fps > 0.0
                        and math.isfinite(frame_count)
                        and frame_count > 0.0
                    ):
                        return (frame_count / fps) * 1000.0
            finally:
                capture.release()

    timestamps = [
        value
        for value in (
            _as_finite_number(det.get("video_timestamp_ms"))
            for det in detections or []
        )
        if value is not None and value >= 0.0
    ]
    if timestamps:
        return max(timestamps)
    return None


def attach_gps_track(
    job_id: str, samples: Sequence[Mapping[str, Any]]
) -> dict[str, Any]:
    """Validate, store, and apply one GPS track to an existing job.

    Raises ``JobNotFoundError`` (404) for an unknown job and
    ``GpsTrackError`` (422) for an invalid track. A rejected track stores
    nothing and leaves detection locations unchanged.
    """
    job = repository.get_job(job_id)
    detections = repository.list_detections(job_id)

    duration_ms = _video_duration_ms(job, detections)
    normalized = validate_track(samples, video_duration_ms=duration_ms)

    stored = repository.insert_gps_samples(job_id, normalized)
    matches = match_detections(detections, normalized)

    updates: list[dict] = []
    matched_count = 0
    for detection, match in zip(detections, matches):
        detection_id = detection.get("id")
        if not detection_id:
            continue
        if match["location_status"] == LOCATION_MATCHED:
            matched_count += 1
        updates.append(
            {
                "id": str(detection_id),
                "latitude": match["latitude"],
                "longitude": match["longitude"],
                "gps_accuracy_m": match["gps_accuracy_m"],
            }
        )

    if updates:
        repository.update_detection_locations(job_id, updates)

    total = len(detections)
    return {
        "job_id": str(job_id),
        "samples_stored": len(stored),
        "total_detections": total,
        "matched_detections": matched_count,
        "unmatched_detections": total - matched_count,
    }
