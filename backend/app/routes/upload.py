"""Inspection upload route: POST /api/v1/inspections.

Streams the uploaded video to uploads/{uuid}.mp4 in chunks (never using the
client filename as a path), validates it, and creates a queued job.
Pipeline execution is intentionally NOT wired here yet (Phase 5 hook below).
"""

import logging
import uuid

from fastapi import APIRouter, File, UploadFile

from app.config import get_settings
from app.models.schemas import JobCreated
from app.services.supabase_service import repository
from app.utils.errors import UploadTooLargeError
from app.utils.file_validator import validate_extension, validate_video_file

logger = logging.getLogger("ps08.upload")

router = APIRouter()

_CHUNK_SIZE = 1024 * 1024  # 1 MiB streaming chunks
_MAX_FILENAME_METADATA_LEN = 255


@router.post("/inspections", response_model=JobCreated)
async def create_inspection(file: UploadFile = File(...)) -> JobCreated:
    settings = get_settings()
    filename = (file.filename or "").strip()
    validate_extension(filename)

    # Server-generated upload filename; never derived from the client filename.
    # The repository assigns the job id separately and stores the path to this file.
    upload_uuid = str(uuid.uuid4())
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    video_path = settings.upload_dir / f"{upload_uuid}.mp4"
    storage_path = f"uploads/{upload_uuid}.mp4"

    try:
        # Stream to disk in chunks; enforce the size limit while streaming.
        written = 0
        with video_path.open("wb") as out:
            while True:
                chunk = await file.read(_CHUNK_SIZE)
                if not chunk:
                    break
                written += len(chunk)
                if written > settings.max_upload_bytes:
                    raise UploadTooLargeError()
                out.write(chunk)

        # Decode-based validation: rejects empty/renamed files, bad fps/duration.
        validate_video_file(video_path, original_filename=filename)

        job = repository.create_job(
            original_filename=filename[:_MAX_FILENAME_METADATA_LEN],
            video_storage_path=storage_path,
        )
    except Exception:
        # Never leave an uploaded file behind on any failure.
        video_path.unlink(missing_ok=True)
        raise
    finally:
        await file.close()

    # PHASE 5 HOOK: schedule detection_service.run_job(job["id"], video_path)
    # here via FastAPI BackgroundTasks so the response returns immediately.

    logger.info("Queued inspection job %s", job["id"])
    return JobCreated(job_id=job["id"], status=job["status"])
