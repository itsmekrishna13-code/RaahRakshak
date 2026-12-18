"""Health check endpoint. Mounted at /health (outside /api/v1)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}
