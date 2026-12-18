"""YOLO model wrapper for road-damage detection.

This module only loads the checkpoint and turns frames into raw detections.
It contains no database, scoring, or HTTP logic.

Run a quick check on one video from the backend directory:
    py -m ml.detection path/to/video.mp4
"""

import logging
import sys
import threading
from typing import Any, Optional

import numpy as np

from app.config import get_settings
from app.utils.errors import InvalidVideoError, ModelError

try:  # Keep the app importable even if the optional model runtime is broken.
    from ultralytics import YOLO
except Exception:  # pragma: no cover - exercised only when the runtime is absent
    YOLO = None  # type: ignore[assignment]

logger = logging.getLogger("ps08.model")

_model: Optional[Any] = None
_model_lock = threading.Lock()


def reset_model_cache() -> None:
    """Clear the cached model instance (useful in tests)."""
    global _model
    with _model_lock:
        _model = None


def get_model() -> Any:
    """Load and cache the checkpoint from MODEL_PATH exactly once."""
    global _model
    if _model is not None:
        return _model
    with _model_lock:
        if _model is not None:
            return _model
        if YOLO is None:
            logger.error("YOLO runtime is not available.")
            raise ModelError("Detection model is unavailable.")
        settings = get_settings()
        checkpoint = settings.model_path
        if not checkpoint.is_file():
            logger.error("Model checkpoint is missing.")
            raise ModelError("Detection model checkpoint is unavailable.")
        try:
            model = YOLO(str(checkpoint))
        except Exception as exc:
            logger.error("Model checkpoint failed to load (%s).", type(exc).__name__)
            raise ModelError("Detection model could not be loaded.") from exc
        _model = model
        return _model


def _to_list(value: Any) -> list:
    """Convert a tensor/ndarray/list-like value into a plain Python list."""
    if value is None:
        return []
    if hasattr(value, "detach"):
        value = value.detach()
    if hasattr(value, "cpu"):
        value = value.cpu()
    if hasattr(value, "numpy"):
        value = value.numpy()
    if hasattr(value, "tolist"):
        result = value.tolist()
        return result if isinstance(result, list) else [result]
    return list(value)


def _resolve_class_name(names: Any, class_id: int) -> str:
    if isinstance(names, dict):
        if class_id in names:
            return str(names[class_id])
        if str(class_id) in names:
            return str(names[str(class_id)])
    elif isinstance(names, (list, tuple)) and 0 <= class_id < len(names):
        return str(names[class_id])
    return str(class_id)


def predict(frame: np.ndarray) -> list[dict]:
    """Run the cached model on one frame and return raw detections.

    Each detection is a dict with keys: class_code, confidence, x1, y1, x2, y2.
    Boxes are clamped to the frame bounds. Inference failures raise ModelError.
    """
    settings = get_settings()
    model = get_model()

    height, width = frame.shape[:2]
    if height <= 0 or width <= 0:
        raise ModelError("Detection model could not process an empty frame.")

    try:
        results = model.predict(
            source=frame,
            conf=settings.CONF_THRESHOLD,
            imgsz=settings.INFERENCE_IMGSZ,
            verbose=False,
        )
    except Exception as exc:
        logger.error("Model inference failed (%s).", type(exc).__name__)
        raise ModelError("Detection model failed while processing a frame.") from exc

    model_names = getattr(model, "names", None) or {}
    detections: list[dict] = []

    for result in results or []:
        boxes = getattr(result, "boxes", None)
        if boxes is None:
            continue
        names = getattr(result, "names", None) or model_names
        xyxy = _to_list(getattr(boxes, "xyxy", None))
        confidences = _to_list(getattr(boxes, "conf", None))
        classes = _to_list(getattr(boxes, "cls", None))

        for coords, confidence, class_id in zip(xyxy, confidences, classes):
            conf = float(confidence)
            if conf < settings.CONF_THRESHOLD:
                continue
            conf = min(1.0, max(0.0, conf))
            raw_x1, raw_y1, raw_x2, raw_y2 = (float(v) for v in coords[:4])

            x1 = min(max(raw_x1, 0.0), float(width))
            y1 = min(max(raw_y1, 0.0), float(height))
            x2 = min(max(raw_x2, 0.0), float(width))
            y2 = min(max(raw_y2, 0.0), float(height))
            if x2 <= x1 or y2 <= y1:
                continue

            class_code = _resolve_class_name(names, int(class_id))
            detections.append(
                {
                    "class_code": class_code,
                    "confidence": conf,
                    "x1": x1,
                    "y1": y1,
                    "x2": x2,
                    "y2": y2,
                }
            )

    return detections


def run_on_video(video_path: str) -> dict:
    """Run the model on sampled frames of one video and return counts."""
    from app.services.video_service import iter_sampled_frames

    frames_processed = 0
    total_detections = 0
    for _frame_index, _timestamp_ms, frame in iter_sampled_frames(video_path):
        detections = predict(frame)
        frames_processed += 1
        total_detections += len(detections)
    return {"frames_processed": frames_processed, "detections": total_detections}


def _main(argv: Optional[list[str]] = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if len(args) != 1:
        print("Usage: py -m ml.detection <video_path>")
        return 2
    try:
        counts = run_on_video(args[0])
    except InvalidVideoError as exc:
        print(f"error: {exc.code}: {exc.message}")
        return 1
    except ModelError as exc:
        print(f"error: {exc.code}: {exc.message}")
        return 1
    print(
        f"frames_processed={counts['frames_processed']} "
        f"detections={counts['detections']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
