"""Inspection job routes under /api/v1:

    POST   /inspections/{job_id}/gps-track   (Phase 6)
    GET    /inspections/{job_id}             (Phase 7)
    GET    /inspections/{job_id}/summary     (Phase 7)
    DELETE /inspections/{job_id}             (Phase 7)
"""

from fastapi import APIRouter

from app.models.schemas import GpsTrackIn, JobStatus, Summary
from app.services.gps_service import attach_gps_track
from app.services.supabase_service import repository

router = APIRouter()


@router.post("/inspections/{job_id}/gps-track")
async def add_gps_track(job_id: str, payload: GpsTrackIn) -> dict:
    """Validate, store, and apply a GPS track to the job's detections."""
    samples = [sample.model_dump() for sample in payload.samples]
    return attach_gps_track(job_id, samples)


@router.get("/inspections/{job_id}", response_model=JobStatus)
async def get_inspection(job_id: str) -> JobStatus:
    """Return job status plus model/sampling metadata and safe error code."""
    job = repository.get_job(job_id)
    created_at = job.get("created_at")
    if created_at is not None and not isinstance(created_at, str):
        created_at = str(created_at)
    sampling_fps = job.get("frame_sampling_fps")
    return JobStatus(
        job_id=str(job.get("id") or job_id),
        status=job["status"],
        created_at=created_at,
        original_filename=job.get("original_filename"),
        model_version=job.get("model_version"),
        frame_sampling_fps=float(sampling_fps) if sampling_fps is not None else None,
        error_code=job.get("error_code"),
    )


@router.get("/inspections/{job_id}/summary", response_model=Summary)
async def get_summary(job_id: str) -> Summary:
    """Return raw/unique counts, class counts, HIGH count, and priority note."""
    return Summary(**repository.summary(job_id))


@router.delete("/inspections/{job_id}")
async def delete_inspection(job_id: str) -> dict:
    """Delete the job's database rows, stored evidence objects, and local files."""
    job = repository.get_job(job_id)
    repository.delete_job(job_id)
    return {"job_id": str(job.get("id") or job_id), "deleted": True}
