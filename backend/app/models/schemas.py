"""Pydantic request/response schemas for the PS08 backend.

Validation rules (confidence 0..1, bbox ordering, latitude/longitude ranges)
live here and are applied to every API payload.
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

JobState = Literal["queued", "processing", "completed", "failed"]
Priority = Literal["HIGH", "MEDIUM", "LOW"]
LocationStatus = Literal["matched", "unavailable"]


class JobCreated(BaseModel):
    job_id: str
    status: JobState = "queued"


class JobStatus(BaseModel):
    job_id: str
    status: JobState
    created_at: Optional[str] = None
    original_filename: Optional[str] = None
    model_version: Optional[str] = None
    frame_sampling_fps: Optional[float] = None
    error_code: Optional[str] = None


class Detection(BaseModel):
    id: Optional[str] = None
    job_id: Optional[str] = None
    class_code: str
    confidence: float = Field(ge=0.0, le=1.0)
    frame_index: int = Field(ge=0)
    video_timestamp_ms: int = Field(ge=0)
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    cluster_id: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    gps_accuracy_m: Optional[float] = Field(default=None, ge=0.0)
    location_status: LocationStatus = "unavailable"
    score: float = Field(ge=0.0)
    priority: Priority
    evidence_storage_path: Optional[str] = None
    evidence_url: Optional[str] = None

    @model_validator(mode="after")
    def _bbox_must_be_ordered(self) -> "Detection":
        if self.bbox_x2 <= self.bbox_x1 or self.bbox_y2 <= self.bbox_y1:
            raise ValueError("bbox must satisfy x1 < x2 and y1 < y2")
        return self


class DetectionList(BaseModel):
    job_id: str
    count: int = Field(ge=0)
    detections: list[Detection]


class Summary(BaseModel):
    job_id: str
    total_detections: int = Field(ge=0)
    unique_defects: int = Field(ge=0)
    class_counts: dict[str, int]
    high_priority_count: int = Field(ge=0)
    priority_is_provisional: bool = True
    priority_note: str


class GpsSample(BaseModel):
    timestamp_ms: int = Field(ge=0)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    accuracy_m: float = Field(ge=0.0)


class GpsTrackIn(BaseModel):
    """GPS track upload body (ASSUMPTION: official PS08 track format unknown)."""

    samples: list[GpsSample]


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
