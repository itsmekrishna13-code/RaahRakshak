"""Detection pipeline orchestration for one inspection job.

Runs one job at a time (process-wide lock), in this order:
    processing -> sample frames -> YOLO predict -> skip unknown classes ->
    save evidence image -> score -> deduplicate -> map cluster ids to UUIDs ->
    insert detections -> completed

Any failure marks the job as failed with a safe error code; the real exception
is written only to the server log. The uploaded video file is always removed.
"""

import logging
import threading
import uuid
from pathlib import Path

import cv2

from app.config import get_settings
from app.services.supabase_service import repository
from app.services.video_service import iter_sampled_frames
from app.services.severity_service import detection_score, priority_band
from app.utils.deduplication import deduplicate_detections
from app.utils.errors import InvalidVideoError, ModelError
from app.utils.request_context import reset_job_id, set_job_id
from app.utils.retention import purge_expired_outputs
from ml.detection import predict

logger = logging.getLogger("ps08.detection")

# Only one job runs at a time; other scheduled jobs wait for the lock.
_JOB_LOCK = threading.Lock()

_ERROR_CODE_INVALID_VIDEO = "INVALID_VIDEO"
_ERROR_CODE_MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
_ERROR_CODE_INTERNAL = "INTERNAL_ERROR"


def _mark_failed(job_id: str, error_code: str) -> None:
    try:
        repository.update_status(job_id, "failed", error_code=error_code)
    except Exception:
        logger.exception("Could not mark job %s as failed", job_id)


def _store_evidence(job_id: str, frame, frame_index: int) -> str:
    """Save a JPEG evidence image under outputs/{job_id}/ and upload it."""
    settings = get_settings()
    filename = f"frame_{frame_index}.jpg"
    ok, encoded = cv2.imencode(".jpg", frame)
    if not ok:
        raise RuntimeError("Evidence image could not be encoded.")
    content = encoded.tobytes()

    local_dir = settings.output_dir / job_id
    local_dir.mkdir(parents=True, exist_ok=True)
    (local_dir / filename).write_bytes(content)

    return repository.upload_evidence(
        job_id, filename, content, content_type="image/jpeg"
    )


def _build_detection_row(detection: dict, cluster_uuid: str) -> dict:
    return {
        "class_code": detection["class_code"],
        "confidence": detection["confidence"],
        "frame_index": detection["frame_index"],
        "video_timestamp_ms": detection["video_timestamp_ms"],
        "bbox_x1": detection["bbox_x1"],
        "bbox_y1": detection["bbox_y1"],
        "bbox_x2": detection["bbox_x2"],
        "bbox_y2": detection["bbox_y2"],
        "evidence_storage_path": detection.get("evidence_storage_path"),
        "cluster_id": cluster_uuid,
        "latitude": None,
        "longitude": None,
        "gps_accuracy_m": None,
        "score": detection["score"],
        "priority": detection["priority"],
    }


def _run_pipeline(job_id: str, video_path: Path) -> None:
    settings = get_settings()
    safe_job_id = str(uuid.UUID(str(job_id)))
    class_weights = settings.class_weights

    repository.update_status(
        job_id,
        "processing",
        model_version=settings.MODEL_VERSION,
        frame_sampling_fps=settings.SAMPLING_FPS,
    )

    raw_detections: list[dict] = []
    for sample_index, (frame_index, timestamp_ms, frame) in enumerate(
        iter_sampled_frames(video_path)
    ):
        frame_height, frame_width = frame.shape[:2]
        predictions = predict(frame)

        kept: list[dict] = []
        for pred in predictions or []:
            class_code = str(pred["class_code"])
            if class_code not in class_weights:
                logger.warning(
                    "Skipping detection with unknown class code '%s' on frame %d",
                    class_code,
                    frame_index,
                )
                continue

            x1 = float(pred["x1"])
            y1 = float(pred["y1"])
            x2 = float(pred["x2"])
            y2 = float(pred["y2"])
            confidence = float(pred["confidence"])
            score = detection_score(
                class_code,
                confidence,
                x1,
                y1,
                x2,
                y2,
                frame_width,
                frame_height,
            )
            kept.append(
                {
                    "class_code": class_code,
                    "confidence": confidence,
                    "frame_index": int(frame_index),
                    "video_timestamp_ms": int(timestamp_ms),
                    "bbox_x1": x1,
                    "bbox_y1": y1,
                    "bbox_x2": x2,
                    "bbox_y2": y2,
                    "sample_index": int(sample_index),
                    "score": score,
                    "priority": priority_band(score),
                    "evidence_storage_path": None,
                }
            )

        if kept:
            evidence_path = _store_evidence(safe_job_id, frame, int(frame_index))
            for detection in kept:
                detection["evidence_storage_path"] = evidence_path
            raw_detections.extend(kept)

    clustered = deduplicate_detections(raw_detections)
    cluster_id_to_uuid: dict[str, str] = {}
    rows: list[dict] = []
    for detection in clustered["detections"]:
        cluster_key = str(detection["cluster_id"])
        if cluster_key not in cluster_id_to_uuid:
            cluster_id_to_uuid[cluster_key] = str(uuid.uuid4())
        rows.append(_build_detection_row(detection, cluster_id_to_uuid[cluster_key]))

    repository.insert_detections(job_id, rows)
    repository.update_status(job_id, "completed")


def run_job(job_id: str, video_path: str | Path) -> None:
    """Process one inspection job end to end. Never raises; always cleans up."""
    job_id_text = str(job_id)
    path = Path(video_path)

    with _JOB_LOCK:
        job_token = set_job_id(job_id_text)
        try:
            _run_pipeline(job_id_text, path)
            logger.info("Job %s completed", job_id_text)
        except InvalidVideoError as exc:
            logger.warning(
                "Job %s failed: invalid video (%s)", job_id_text, type(exc).__name__
            )
            _mark_failed(job_id_text, _ERROR_CODE_INVALID_VIDEO)
        except ModelError as exc:
            logger.error(
                "Job %s failed: model unavailable (%s)",
                job_id_text,
                type(exc).__name__,
            )
            _mark_failed(job_id_text, _ERROR_CODE_MODEL_UNAVAILABLE)
        except Exception:
            logger.exception("Job %s failed with an unexpected error", job_id_text)
            _mark_failed(job_id_text, _ERROR_CODE_INTERNAL)
        finally:
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.warning("Uploaded video cleanup failed for job %s", job_id_text)
            reset_job_id(job_token)
            purge_expired_outputs()
