"""Supabase repository with an automatic LOCAL JSON FALLBACK.

Every method talks to Supabase when a client is configured and reachable.
If Supabase is not configured or any call fails, the method logs a clearly
labelled "fallback" warning and reads/writes a local file instead:

    outputs/{job_id}/results.json

Fallback JSON shape:
    {
      "fallback": true,
      "job": {...},
      "detections": [...],
      "gps_samples": [...]
    }

The fallback is a prototype reliability measure, not a replacement for the
database: it is local to one server instance and labelled "fallback": true.
"""

import json
import logging
import re
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional

from app.config import get_settings
from app.models.database import get_supabase_client
from app.utils.errors import JobNotFoundError

logger = logging.getLogger("ps08.repository")

JOBS_TABLE = "inspection_jobs"
DETECTIONS_TABLE = "detections"
GPS_TABLE = "gps_samples"
EVIDENCE_BUCKET = "evidence"

VALID_JOB_STATES = ("queued", "processing", "completed", "failed")

PRIORITY_NOTE = (
    "Priority is a provisional prototype triage score, not an engineering "
    "standard. A human inspector makes final decisions."
)

_DETECTION_COLUMNS = (
    "id",
    "job_id",
    "class_code",
    "confidence",
    "frame_index",
    "video_timestamp_ms",
    "bbox_x1",
    "bbox_y1",
    "bbox_x2",
    "bbox_y2",
    "evidence_storage_path",
    "cluster_id",
    "latitude",
    "longitude",
    "gps_accuracy_m",
    "score",
    "priority",
)

_UPLOAD_FILENAME_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$"
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_job_id(job_id: Any) -> str:
    """Validate the job id as a UUID before using it anywhere (e.g. paths)."""
    try:
        return str(uuid.UUID(str(job_id)))
    except (ValueError, AttributeError, TypeError):
        raise JobNotFoundError("Inspection job was not found.")


def _safe_evidence_name(filename: str) -> str:
    name = Path(str(filename)).name
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return name or "evidence.jpg"


_UPLOAD_STORAGE_RE = re.compile(r"^uploads/([^/\\]+)$")


def _safe_upload_file_path(storage_path: Any) -> Optional[Path]:
    """Return the local uploads/ path for a server-generated upload reference.

    Only the exact server-generated ``uploads/{uuid}.mp4`` reference is
    accepted. Parent traversal, absolute paths, extra directories, and
    unexpected names are ignored.
    """
    if not isinstance(storage_path, str):
        return None
    match = _UPLOAD_STORAGE_RE.fullmatch(storage_path)
    if not match or not _UPLOAD_FILENAME_RE.fullmatch(match.group(1)):
        return None
    return get_settings().upload_dir / match.group(1)


class SupabaseService:
    """Repository for jobs, detections, GPS samples, and evidence files."""

    def __init__(self, client_factory: Callable[[], Optional[Any]] = get_supabase_client):
        self._client_factory = client_factory
        self._client: Optional[Any] = None
        self._client_resolved = False

    # ------------------------------------------------------------------ infra

    def _get_client(self) -> Optional[Any]:
        if not self._client_resolved:
            self._client = self._client_factory()
            self._client_resolved = True
        return self._client

    def _log_fallback(self, operation: str, exc: Optional[Exception] = None) -> None:
        reason = type(exc).__name__ if exc is not None else "not configured"
        logger.warning(
            "Supabase %s unavailable (%s) — using LOCAL JSON FALLBACK at "
            "outputs/{job_id}/results.json",
            operation,
            reason,
        )

    # -------------------------------------------------------- fallback storage

    def _fallback_path(self, job_id: Any) -> Path:
        safe_id = _safe_job_id(job_id)
        return get_settings().output_dir / safe_id / "results.json"

    def _fallback_load(self, job_id: Any) -> dict:
        path = self._fallback_path(job_id)
        if not path.is_file():
            raise JobNotFoundError("Inspection job was not found.")
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        data.setdefault("job", {})
        data.setdefault("detections", [])
        data.setdefault("gps_samples", [])
        return data

    def _fallback_save(self, job_id: Any, data: dict) -> None:
        path = self._fallback_path(job_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        data["fallback"] = True
        tmp = path.with_suffix(".json.tmp")
        with tmp.open("w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, default=str)
        tmp.replace(path)

    def _local_job_dir(self, job_id: Any) -> Path:
        return get_settings().output_dir / _safe_job_id(job_id)

    # ----------------------------------------------------------- job lifecycle

    def create_job(
        self,
        original_filename: str,
        video_storage_path: Optional[str] = None,
        model_version: Optional[str] = None,
        frame_sampling_fps: Optional[float] = None,
    ) -> dict:
        settings = get_settings()
        job = {
            "id": str(uuid.uuid4()),
            "created_at": _utc_now_iso(),
            "status": "queued",
            "original_filename": original_filename,
            "video_storage_path": video_storage_path,
            "model_version": model_version or settings.MODEL_VERSION,
            "frame_sampling_fps": frame_sampling_fps,
            "error_code": None,
        }

        client = self._get_client()
        if client is not None:
            try:
                row = {
                    key: job[key]
                    for key in (
                        "id",
                        "status",
                        "original_filename",
                        "video_storage_path",
                        "model_version",
                        "frame_sampling_fps",
                        "error_code",
                    )
                }
                res = client.table(JOBS_TABLE).insert(row).execute()
                if res.data:
                    return res.data[0]
                return job
            except Exception as exc:
                self._log_fallback("create_job", exc)
        else:
            self._log_fallback("create_job")

        self._fallback_save(
            job["id"], {"job": job, "detections": [], "gps_samples": []}
        )
        return job

    def update_status(
        self,
        job_id: str,
        status: str,
        error_code: Optional[str] = None,
        model_version: Optional[str] = None,
        frame_sampling_fps: Optional[float] = None,
    ) -> dict:
        if status not in VALID_JOB_STATES:
            raise ValueError(f"invalid job status: {status}")
        safe_id = _safe_job_id(job_id)

        updates: dict[str, Any] = {"status": status, "error_code": error_code}
        if model_version is not None:
            updates["model_version"] = model_version
        if frame_sampling_fps is not None:
            updates["frame_sampling_fps"] = frame_sampling_fps

        client = self._get_client()
        if client is not None:
            try:
                existing = (
                    client.table(JOBS_TABLE)
                    .select("id")
                    .eq("id", safe_id)
                    .limit(1)
                    .execute()
                )
                if not existing.data:
                    raise JobNotFoundError("Inspection job was not found.")
                res = (
                    client.table(JOBS_TABLE)
                    .update(updates)
                    .eq("id", safe_id)
                    .execute()
                )
                if res.data:
                    return res.data[0]
                raise JobNotFoundError("Inspection job was not found.")
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("update_status", exc)
        else:
            self._log_fallback("update_status")

        data = self._fallback_load(safe_id)
        data["job"].update(updates)
        self._fallback_save(safe_id, data)
        return data["job"]

    def get_job(self, job_id: str) -> dict:
        safe_id = _safe_job_id(job_id)

        client = self._get_client()
        if client is not None:
            try:
                res = (
                    client.table(JOBS_TABLE)
                    .select("*")
                    .eq("id", safe_id)
                    .limit(1)
                    .execute()
                )
                if not res.data:
                    raise JobNotFoundError("Inspection job was not found.")
                return res.data[0]
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("get_job", exc)
        else:
            self._log_fallback("get_job")

        return self._fallback_load(safe_id)["job"]

    def _job_exists(self, client: Any, safe_id: str) -> None:
        res = (
            client.table(JOBS_TABLE)
            .select("id")
            .eq("id", safe_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            raise JobNotFoundError("Inspection job was not found.")

    # -------------------------------------------------------------- detections

    @staticmethod
    def _detection_row(job_id: str, detection: dict) -> dict:
        row = {key: detection.get(key) for key in _DETECTION_COLUMNS}
        row["id"] = str(detection.get("id") or uuid.uuid4())
        row["job_id"] = job_id
        return row

    def insert_detections(self, job_id: str, detections: list[dict]) -> list[dict]:
        safe_id = _safe_job_id(job_id)
        rows = [self._detection_row(safe_id, d) for d in (detections or [])]

        client = self._get_client()
        if client is not None:
            try:
                self._job_exists(client, safe_id)
                if not rows:
                    return []
                res = client.table(DETECTIONS_TABLE).insert(rows).execute()
                return res.data or rows
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("insert_detections", exc)
        else:
            self._log_fallback("insert_detections")

        data = self._fallback_load(safe_id)
        if rows:
            data["detections"].extend(rows)
            self._fallback_save(safe_id, data)
        return rows

    def list_detections(self, job_id: str) -> list[dict]:
        safe_id = _safe_job_id(job_id)

        client = self._get_client()
        if client is not None:
            try:
                self._job_exists(client, safe_id)
                res = (
                    client.table(DETECTIONS_TABLE)
                    .select("*")
                    .eq("job_id", safe_id)
                    .order("video_timestamp_ms")
                    .execute()
                )
                return res.data or []
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("list_detections", exc)
        else:
            self._log_fallback("list_detections")

        data = self._fallback_load(safe_id)
        return sorted(
            data["detections"],
            key=lambda d: (d.get("video_timestamp_ms") or 0, d.get("frame_index") or 0),
        )

    def summary(self, job_id: str) -> dict:
        safe_id = _safe_job_id(job_id)
        detections = self.list_detections(safe_id)

        clusters: dict[str, dict] = {}
        for det in detections:
            key = det.get("cluster_id") or f"row:{det.get('id')}"
            entry = clusters.setdefault(
                key, {"class_code": det.get("class_code"), "high": False}
            )
            if det.get("priority") == "HIGH":
                entry["high"] = True

        class_counts: dict[str, int] = {}
        for entry in clusters.values():
            code = str(entry["class_code"])
            class_counts[code] = class_counts.get(code, 0) + 1

        return {
            "job_id": safe_id,
            "total_detections": len(detections),
            "unique_defects": len(clusters),
            "class_counts": class_counts,
            "high_priority_count": sum(1 for e in clusters.values() if e["high"]),
            "priority_is_provisional": True,
            "priority_note": PRIORITY_NOTE,
        }

    # ------------------------------------------------------------- gps samples

    def insert_gps_samples(self, job_id: str, samples: list[dict]) -> list[dict]:
        safe_id = _safe_job_id(job_id)
        rows = []
        for sample in samples or []:
            rows.append(
                {
                    "id": str(uuid.uuid4()),
                    "job_id": safe_id,
                    "timestamp_ms": sample.get("timestamp_ms"),
                    "latitude": sample.get("latitude"),
                    "longitude": sample.get("longitude"),
                    "accuracy_m": sample.get("accuracy_m"),
                }
            )

        client = self._get_client()
        if client is not None:
            try:
                self._job_exists(client, safe_id)
                if not rows:
                    return []
                res = client.table(GPS_TABLE).insert(rows).execute()
                return res.data or rows
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("insert_gps_samples", exc)
        else:
            self._log_fallback("insert_gps_samples")

        data = self._fallback_load(safe_id)
        if rows:
            data["gps_samples"].extend(rows)
            self._fallback_save(safe_id, data)
        return rows

    def update_detection_locations(
        self, job_id: str, updates: list[dict]
    ) -> list[dict]:
        """Set latitude/longitude/gps_accuracy_m on existing detections."""
        safe_id = _safe_job_id(job_id)
        normalized: list[dict] = []
        for update in updates or []:
            detection_id = update.get("id")
            if not detection_id:
                continue
            normalized.append(
                {
                    "id": str(detection_id),
                    "latitude": update.get("latitude"),
                    "longitude": update.get("longitude"),
                    "gps_accuracy_m": update.get("gps_accuracy_m"),
                }
            )
        if not normalized:
            return []

        client = self._get_client()
        if client is not None:
            try:
                self._job_exists(client, safe_id)
                updated_rows: list[dict] = []
                for update in normalized:
                    res = (
                        client.table(DETECTIONS_TABLE)
                        .update(
                            {
                                "latitude": update["latitude"],
                                "longitude": update["longitude"],
                                "gps_accuracy_m": update["gps_accuracy_m"],
                            }
                        )
                        .eq("id", update["id"])
                        .eq("job_id", safe_id)
                        .execute()
                    )
                    updated_rows.extend(res.data or [])
                return updated_rows
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("update_detection_locations", exc)
        else:
            self._log_fallback("update_detection_locations")

        data = self._fallback_load(safe_id)
        by_id = {update["id"]: update for update in normalized}
        updated_rows = []
        for detection in data["detections"]:
            update = by_id.get(str(detection.get("id")))
            if update is None:
                continue
            detection["latitude"] = update["latitude"]
            detection["longitude"] = update["longitude"]
            detection["gps_accuracy_m"] = update["gps_accuracy_m"]
            updated_rows.append(detection)
        self._fallback_save(safe_id, data)
        return updated_rows

    # ---------------------------------------------------------------- evidence

    def upload_evidence(
        self,
        job_id: str,
        filename: str,
        content: bytes,
        content_type: str = "image/jpeg",
    ) -> str:
        """Store an evidence image and return its storage path/key."""
        safe_id = _safe_job_id(job_id)
        safe_name = _safe_evidence_name(filename)
        storage_path = f"{safe_id}/evidence/{safe_name}"

        client = self._get_client()
        if client is not None:
            try:
                client.storage.from_(EVIDENCE_BUCKET).upload(
                    storage_path,
                    content,
                    {"content-type": content_type, "upsert": "true"},
                )
                return storage_path
            except Exception as exc:
                self._log_fallback("upload_evidence", exc)
        else:
            self._log_fallback("upload_evidence")

        local_path = self._local_job_dir(safe_id) / "evidence" / safe_name
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_bytes(content)
        return storage_path

    def signed_url(self, storage_path: Optional[str], expires_in: int = 3600) -> Optional[str]:
        """Create a signed URL for an evidence object; None when unavailable."""
        if not storage_path:
            return None

        client = self._get_client()
        if client is not None:
            try:
                res = client.storage.from_(EVIDENCE_BUCKET).create_signed_url(
                    storage_path, expires_in
                )
                if isinstance(res, dict):
                    return res.get("signedURL") or res.get("signedUrl")
                return None
            except Exception as exc:
                self._log_fallback("signed_url", exc)
        else:
            logger.info("signed_url unavailable in LOCAL JSON FALLBACK; returning None")

        return None

    # ------------------------------------------------------------------ delete

    def _remove_uploaded_video(self, storage_path: Any, job_id: str) -> None:
        """Best-effort removal of the job's local uploads/{uuid}.mp4 file."""
        upload_path = _safe_upload_file_path(storage_path)
        if upload_path is None:
            return
        try:
            upload_path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Uploaded video cleanup failed for job %s", job_id)

    def delete_job(self, job_id: str) -> None:
        safe_id = _safe_job_id(job_id)

        client = self._get_client()
        if client is not None:
            try:
                existing = (
                    client.table(JOBS_TABLE)
                    .select("id, video_storage_path")
                    .eq("id", safe_id)
                    .limit(1)
                    .execute()
                )
                if not existing.data:
                    raise JobNotFoundError("Inspection job was not found.")
                video_storage_path = (existing.data[0] or {}).get(
                    "video_storage_path"
                )
                # Best-effort removal of ALL stored evidence objects (paged).
                try:
                    prefix = f"{safe_id}/evidence"
                    bucket = client.storage.from_(EVIDENCE_BUCKET)
                    paths: list[str] = []
                    seen: set[str] = set()
                    offset = 0
                    while True:
                        page = bucket.list(
                            prefix, {"limit": 1000, "offset": offset}
                        )
                        page_paths = [
                            f"{prefix}/{item['name']}"
                            for item in (page or [])
                            if isinstance(item, dict) and item.get("name")
                        ]
                        new_paths = [p for p in page_paths if p not in seen]
                        if not new_paths:
                            break
                        seen.update(new_paths)
                        paths.extend(new_paths)
                        offset += len(page_paths)
                    for start in range(0, len(paths), 100):
                        bucket.remove(paths[start : start + 100])
                except Exception as exc:
                    logger.warning(
                        "Evidence cleanup failed for job (type: %s); "
                        "continuing delete",
                        type(exc).__name__,
                    )
                client.table(JOBS_TABLE).delete().eq("id", safe_id).execute()
                shutil.rmtree(self._local_job_dir(safe_id), ignore_errors=True)
                self._remove_uploaded_video(video_storage_path, safe_id)
                return
            except JobNotFoundError:
                raise
            except Exception as exc:
                self._log_fallback("delete_job", exc)
        else:
            self._log_fallback("delete_job")

        data = self._fallback_load(safe_id)  # raises JobNotFoundError if absent
        video_storage_path = data["job"].get("video_storage_path")
        shutil.rmtree(self._local_job_dir(safe_id), ignore_errors=True)
        self._remove_uploaded_video(video_storage_path, safe_id)


# Shared repository instance used by routes/services.
repository = SupabaseService()
