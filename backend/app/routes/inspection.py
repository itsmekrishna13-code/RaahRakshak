"""Inspection job routes: POST /api/v1/inspections/{job_id}/gps-track.

Remaining inspection routes (status, summary, delete) are added in Phase 7.
"""

from fastapi import APIRouter

from app.models.schemas import GpsTrackIn
from app.services.gps_service import attach_gps_track

router = APIRouter()


@router.post("/inspections/{job_id}/gps-track")
async def add_gps_track(job_id: str, payload: GpsTrackIn) -> dict:
    """Validate, store, and apply a GPS track to the job's detections."""
    samples = [sample.model_dump() for sample in payload.samples]
    return attach_gps_track(job_id, samples)
