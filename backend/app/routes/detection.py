"""Detection listing route: GET /api/v1/inspections/{job_id}/detections."""

from typing import Optional

from fastapi import APIRouter

from app.models.schemas import Detection, DetectionList
from app.services.supabase_service import repository

router = APIRouter()


def _location_status(row: dict) -> str:
    if row.get("latitude") is not None and row.get("longitude") is not None:
        return "matched"
    return "unavailable"


def _as_optional_float(value) -> Optional[float]:
    return None if value is None else float(value)


@router.get("/inspections/{job_id}/detections", response_model=DetectionList)
async def list_inspection_detections(job_id: str) -> DetectionList:
    """List detections for a job with location status and signed evidence URL."""
    job = repository.get_job(job_id)
    safe_job_id = str(job.get("id") or job_id)
    rows = repository.list_detections(safe_job_id)

    url_cache: dict[str, Optional[str]] = {}
    detections: list[Detection] = []
    for row in rows:
        evidence_path = row.get("evidence_storage_path")
        evidence_url: Optional[str] = None
        if evidence_path:
            path_key = str(evidence_path)
            if path_key not in url_cache:
                url_cache[path_key] = repository.signed_url(path_key)
            evidence_url = url_cache[path_key]

        detections.append(
            Detection(
                id=None if row.get("id") is None else str(row["id"]),
                job_id=str(row.get("job_id") or safe_job_id),
                class_code=str(row["class_code"]),
                confidence=float(row["confidence"]),
                frame_index=int(row["frame_index"]),
                video_timestamp_ms=int(row["video_timestamp_ms"]),
                bbox_x1=float(row["bbox_x1"]),
                bbox_y1=float(row["bbox_y1"]),
                bbox_x2=float(row["bbox_x2"]),
                bbox_y2=float(row["bbox_y2"]),
                cluster_id=None if row.get("cluster_id") is None else str(row["cluster_id"]),
                latitude=_as_optional_float(row.get("latitude")),
                longitude=_as_optional_float(row.get("longitude")),
                gps_accuracy_m=_as_optional_float(row.get("gps_accuracy_m")),
                location_status=_location_status(row),
                score=float(row.get("score", 0.0)),
                priority=row["priority"],
                evidence_storage_path=None
                if evidence_path is None
                else str(evidence_path),
                evidence_url=evidence_url,
            )
        )

    return DetectionList(job_id=safe_job_id, count=len(detections), detections=detections)
