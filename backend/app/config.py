"""Application configuration loaded from environment variables.

All thresholds and limits live here, never hard-coded in feature modules.
ASSUMPTION: default values below are prototype defaults chosen because no
official PS08 configuration was supplied.
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ directory (this file is backend/app/config.py)
BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    # --- Supabase (server-side only) ---
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""

    # --- Model ---
    MODEL_PATH: str = "ml/weights/best.pt"
    MODEL_VERSION: str = "prototype"
    AI_MODEL_NAME: str = "Solenvo/yolo11n-rdd2022"
    AI_MODEL_ARCHITECTURE: str = "YOLO11n"
    YOLO_DEVICE: str = "auto"
    CONF_THRESHOLD: float = 0.25
    INFERENCE_IMGSZ: int = 640

    # --- Video & image processing ---
    SAMPLING_FPS: float = 5.0
    MAX_UPLOAD_MB: float = 200.0
    MAX_IMAGE_MB: float = 20.0
    MAX_VIDEO_MB: float = 200.0
    MAX_DURATION_S: float = 300.0
    ALLOWED_EXTENSIONS: str = ".mp4,.avi,.mov,.mkv"
    ALLOWED_IMAGE_EXTENSIONS: str = ".jpg,.jpeg,.png,.webp"
    ALLOWED_VIDEO_EXTENSIONS: str = ".mp4,.avi,.mov,.mkv,.webm"

    # --- Scoring / priority (provisional) ---
    CLASS_WEIGHTS: str = "D40:3.0,D20:2.0,D00:1.0,D10:1.0"
    PRIORITY_HIGH: float = 7.0
    PRIORITY_MEDIUM: float = 3.5
    SEGMENT_WINDOW_S: float = 10.0

    # --- Deduplication ---
    DEDUP_IOU: float = 0.3
    DEDUP_MAX_GAP_FRAMES: int = 2

    # --- GPS matching ---
    GPS_MATCH_TOLERANCE_MS: int = 1000
    GPS_MAX_ACCURACY_M: float = 25.0

    # --- Output retention (local outputs/ directory) ---
    # ASSUMPTION: 7-day default retention for local job output folders.
    # Values <= 0 disable the sweep.
    OUTPUT_RETENTION_DAYS: float = 7.0

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # --- Derived values (not environment variables) ---

    @property
    def allowed_extensions(self) -> list[str]:
        """Allow-list of lowercase file extensions, e.g. ['.mp4', '.mov']."""
        return [
            ext.strip().lower()
            for ext in self.ALLOWED_EXTENSIONS.split(",")
            if ext.strip()
        ]

    @property
    def allowed_image_extensions(self) -> list[str]:
        """Allow-list of lowercase image extensions for /api/detect/image."""
        return [
            ext.strip().lower()
            for ext in self.ALLOWED_IMAGE_EXTENSIONS.split(",")
            if ext.strip()
        ]

    @property
    def allowed_video_extensions(self) -> list[str]:
        """Allow-list of lowercase video extensions for /api/detect/video."""
        return [
            ext.strip().lower()
            for ext in self.ALLOWED_VIDEO_EXTENSIONS.split(",")
            if ext.strip()
        ]

    @property
    def class_weights(self) -> dict[str, float]:
        """Mapping of class code to scoring weight, e.g. {'D40': 3.0}."""
        weights: dict[str, float] = {}
        for part in self.CLASS_WEIGHTS.split(","):
            part = part.strip()
            if not part or ":" not in part:
                continue
            code, value = part.split(":", 1)
            weights[code.strip()] = float(value.strip())
        return weights

    @property
    def cors_origins(self) -> list[str]:
        """Explicit list of allowed frontend origins."""
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return int(self.MAX_UPLOAD_MB * 1024 * 1024)

    @property
    def max_image_bytes(self) -> int:
        return int(self.MAX_IMAGE_MB * 1024 * 1024)

    @property
    def max_video_bytes(self) -> int:
        return int(self.MAX_VIDEO_MB * 1024 * 1024)

    @property
    def model_path(self) -> Path:
        """Resolve MODEL_PATH relative to the backend/ directory."""
        path = Path(self.MODEL_PATH)
        return path if path.is_absolute() else (BASE_DIR / path)

    @property
    def upload_dir(self) -> Path:
        return BASE_DIR / "uploads"

    @property
    def output_dir(self) -> Path:
        return BASE_DIR / "outputs"

    @property
    def output_retention_seconds(self) -> float:
        """Retention window for outputs/ entries, in seconds."""
        return float(self.OUTPUT_RETENTION_DAYS) * 86400.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
