"""YOLO model wrapper for road-damage detection.

This module only loads the checkpoint and turns frames into raw detections.
It contains no database, scoring, or HTTP logic.

Run a quick check on one video from the backend directory:
    py -m ml.detection path/to/video.mp4
"""

import logging
import os
import sys
import threading
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np

from app.config import BASE_DIR, get_settings
from app.utils.errors import InvalidVideoError, ModelError

# Keep Ultralytics settings inside backend/.ultralytics so sandboxed or locked
# environments never fail trying to write to /tmp or system directories.
os.environ.setdefault("YOLO_CONFIG_DIR", str(BASE_DIR / ".ultralytics"))

try:
    import torch
except Exception:  # pragma: no cover
    torch = None  # type: ignore[assignment]

try:  # Keep the app importable even if the optional model runtime is broken.
    import ultralytics
    from ultralytics import YOLO
except Exception:  # pragma: no cover - exercised only when the runtime is absent
    ultralytics = None  # type: ignore[assignment]
    YOLO = None  # type: ignore[assignment]

try:  # Lightweight CPU fallback used in memory-constrained cloud deployments (Render Free).
    import onnxruntime as ort
except Exception:  # pragma: no cover
    ort = None  # type: ignore[assignment]

_ONNX_MODEL_PATH = BASE_DIR / "ml" / "onnx" / "best.onnx"
_ONNX_CLASS_NAMES: dict[int, str] = {0: "D00", 1: "D10", 2: "D20", 3: "D40"}
_onnx_session: Optional[Any] = None

logger = logging.getLogger("ps08.model")

CLASS_LABELS: dict[str, str] = {
    "D00": "Longitudinal Crack",
    "D10": "Transverse Crack",
    "D20": "Alligator Crack",
    "D40": "Pothole",
}

_SEVERITY_BY_CLASS: dict[str, str] = {
    "D40": "Critical",
    "D20": "High",
    "D00": "Medium",
    "D10": "Medium",
}

_SEVERITY_COLORS_BGR: dict[str, tuple[int, int, int]] = {
    "Critical": (99, 82, 255),  # #FF5263
    "High": (77, 145, 255),     # #FF914D
    "Medium": (91, 196, 242),   # #F2C45B
    "Low": (138, 201, 53),      # #35C98A
}

_model: Optional[Any] = None
_model_lock = threading.Lock()


def get_inference_device() -> str:
    """Resolve the active PyTorch inference device ('cuda' when available, else 'cpu')."""
    settings = get_settings()
    configured = (settings.YOLO_DEVICE or "auto").strip().lower()
    if configured != "auto":
        if configured.startswith("cuda") and (torch is None or not torch.cuda.is_available()):
            return "cpu"
        return configured
    if torch is not None:
        try:
            if torch.cuda.is_available():
                return "cuda"
        except Exception:
            pass
    return "cpu"


def _use_onnx_backend() -> bool:
    """Return True when PyTorch/YOLO is absent (cloud slim runtime) or MODEL_PATH points to ONNX."""
    settings = get_settings()
    if ort is None or not _ONNX_MODEL_PATH.is_file():
        return False
    if settings.model_path.suffix.lower() == ".onnx":
        return True
    return YOLO is None


def get_ai_status() -> dict[str, Any]:
    """Return safe, non-sensitive AI runtime and model availability diagnostics."""
    settings = get_settings()
    checkpoint = settings.model_path
    checkpoint_present = checkpoint.is_file()
    onnx_present = _ONNX_MODEL_PATH.is_file()
    cuda_available = False
    gpu_name: Optional[str] = None
    torch_version = getattr(torch, "__version__", "unavailable") if torch is not None else "unavailable"
    ultralytics_version = (
        getattr(ultralytics, "__version__", "unavailable")
        if ultralytics is not None
        else "unavailable"
    )
    onnxruntime_version = (
        getattr(ort, "__version__", "unavailable") if ort is not None else "unavailable"
    )
    if torch is not None:
        try:
            cuda_available = bool(torch.cuda.is_available())
            if cuda_available:
                gpu_name = str(torch.cuda.get_device_name(0))
        except Exception:
            cuda_available = False

    device = get_inference_device()
    model_loaded = _model is not None or _onnx_session is not None
    supported_classes = list(CLASS_LABELS.keys())
    error_message: Optional[str] = None
    backend_engine = "pytorch"

    if _use_onnx_backend():
        available = True
        backend_engine = "onnxruntime"
        device = "cpu"
    elif YOLO is not None and checkpoint_present:
        available = True
        if _model is not None and isinstance(getattr(_model, "names", None), dict):
            supported_classes = [str(v) for v in _model.names.values()]
    elif YOLO is None and ort is None:
        available = False
        error_message = "YOLO runtime package is unavailable."
    else:
        available = False
        error_message = "Detection model checkpoint is not installed."

    return {
        "available": available,
        "status": "ready" if available else "unavailable",
        "model_loaded": model_loaded,
        "model_name": settings.AI_MODEL_NAME,
        "architecture": settings.AI_MODEL_ARCHITECTURE,
        "model_version": settings.MODEL_VERSION,
        "checkpoint_present": checkpoint_present or _use_onnx_backend(),
        "inference_engine": backend_engine,
        "device": device,
        "cuda_available": cuda_available,
        "gpu_name": gpu_name,
        "torch_version": torch_version,
        "ultralytics_version": ultralytics_version,
        "onnxruntime_version": onnxruntime_version,
        "supported_classes": supported_classes,
        "class_labels": dict(CLASS_LABELS),
        "default_confidence_threshold": settings.CONF_THRESHOLD,
        "inference_imgsz": settings.INFERENCE_IMGSZ,
        "max_image_mb": settings.MAX_IMAGE_MB,
        "max_video_mb": settings.MAX_VIDEO_MB,
        "supports_video": True,
        "supports_confidence_threshold": True,
        "error": error_message,
    }


def classify_severity(class_code: str, confidence: float, area_percentage: float = 0.0) -> str:
    """Map an RDD2022 class code and confidence/area to severity."""
    base = _SEVERITY_BY_CLASS.get(class_code, "Medium")
    if class_code == "D40" and (confidence >= 0.45 or area_percentage >= 1.5):
        return "Critical"
    if class_code == "D40":
        return "High"
    if class_code == "D20" and confidence >= 0.45:
        return "High"
    if base in ("Medium", "High") and confidence < 0.30 and area_percentage < 0.4:
        return "Low"
    return base


def format_class_label(class_code: str) -> str:
    """Format an RDD2022 code into a user-facing label without dropping the code."""
    human = CLASS_LABELS.get(class_code)
    return f"{class_code} — {human}" if human else class_code


def annotate_frame(frame: np.ndarray, detections: list[dict[str, Any]]) -> np.ndarray:
    """Draw readable bounding boxes, class names, and confidences on a frame copy."""
    canvas = frame.copy()
    height, width = canvas.shape[:2]
    thickness = max(2, min(4, int(round(max(width, height) / 480))))
    font_scale = max(0.5, min(0.85, max(width, height) / 1400.0))

    for det in detections:
        x1 = int(round(float(det["x1"])))
        y1 = int(round(float(det["y1"])))
        x2 = int(round(float(det["x2"])))
        y2 = int(round(float(det["y2"])))
        class_code = str(det["class_code"])
        conf = float(det["confidence"])
        area_pct = (
            max(0.0, (x2 - x1) * (y2 - y1)) / float(width * height) * 100.0
            if width > 0 and height > 0
            else 0.0
        )
        severity = str(det.get("severity") or classify_severity(class_code, conf, area_pct))
        color = _SEVERITY_COLORS_BGR.get(severity, (255, 184, 40))

        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, thickness)
        text = f"{format_class_label(class_code)} {conf * 100:.1f}%"
        (tw, th), baseline = cv2.getTextSize(
            text, cv2.FONT_HERSHEY_SIMPLEX, font_scale, max(1, thickness - 1)
        )
        label_y2 = y1 if y1 - th - baseline - 8 >= 0 else min(height, y1 + th + baseline + 8)
        label_y1 = max(0, label_y2 - th - baseline - 8)
        label_x2 = min(width, x1 + tw + 12)
        cv2.rectangle(canvas, (x1, label_y1), (label_x2, label_y2), color, -1)
        cv2.putText(
            canvas,
            text,
            (x1 + 6, label_y2 - baseline - 4),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            (12, 18, 28),
            max(1, thickness - 1),
            cv2.LINE_AA,
        )

    return canvas


def reset_model_cache() -> None:
    """Clear the cached model instance (useful in tests)."""
    global _model, _onnx_session
    with _model_lock:
        _model = None
        _onnx_session = None


def is_onnx_cpu_mode() -> bool:
    """Public helper indicating whether inference is using the single-threaded ONNX CPU fallback."""
    return _use_onnx_backend()


_onnx_infer_lock = threading.Lock()


def _get_onnx_session() -> Any:
    """Load and cache the lightweight ONNX Runtime CPU session once."""
    global _onnx_session
    if _onnx_session is not None:
        return _onnx_session
    with _model_lock:
        if _onnx_session is not None:
            return _onnx_session
        if ort is None or not _ONNX_MODEL_PATH.is_file():
            raise ModelError("ONNX detection model is unavailable.")
        try:
            cv2.setNumThreads(1)
            sess_opts = ort.SessionOptions()
            sess_opts.intra_op_num_threads = 1
            sess_opts.inter_op_num_threads = 1
            sess_opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
            sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            _onnx_session = ort.InferenceSession(
                str(_ONNX_MODEL_PATH),
                sess_options=sess_opts,
                providers=["CPUExecutionProvider"],
            )
        except Exception as exc:
            logger.error("ONNX model failed to load (%s).", type(exc).__name__)
            raise ModelError("ONNX detection model could not be loaded.") from exc
        return _onnx_session


def _predict_onnx(frame: np.ndarray, threshold: float, imgsz: int = 640) -> list[dict]:
    """Run YOLO11n inference via ONNX Runtime CPU with exact Ultralytics letterbox + NMS."""
    height, width = frame.shape[:2]
    sess = _get_onnx_session()
    size = int(imgsz)
    ratio = min(size / float(height), size / float(width))
    nh, nw = int(round(height * ratio)), int(round(width * ratio))
    resized = cv2.resize(frame, (nw, nh), interpolation=cv2.INTER_LINEAR)
    dw, dh = (size - nw) / 2.0, (size - nh) / 2.0
    top, bottom = int(round(dh - 0.1)), int(round(dh + 0.1))
    left, right = int(round(dw - 0.1)), int(round(dw + 0.1))
    padded = cv2.copyMakeBorder(
        resized, top, bottom, left, right, cv2.BORDER_CONSTANT, value=(114, 114, 114)
    )
    blob = padded[:, :, ::-1].transpose(2, 0, 1).astype(np.float32) / 255.0
    blob = np.expand_dims(blob, axis=0)

    try:
        input_name = sess.get_inputs()[0].name
        with _onnx_infer_lock:
            output = sess.run(None, {input_name: blob})[0]
    except Exception as exc:
        logger.error("ONNX inference failed (%s).", type(exc).__name__)
        raise ModelError("Detection model failed while processing a frame.") from exc

    preds = np.squeeze(output, axis=0).T  # (N, 4 + num_classes)
    if preds.ndim != 2 or preds.shape[1] < 5:
        return []
    boxes_cxcywh = preds[:, :4]
    scores = preds[:, 4:]
    cls_ids = np.argmax(scores, axis=1)
    confs = scores[np.arange(len(scores)), cls_ids]
    keep_mask = confs >= threshold
    if not np.any(keep_mask):
        return []

    boxes_cxcywh = boxes_cxcywh[keep_mask]
    confs = confs[keep_mask]
    cls_ids = cls_ids[keep_mask]

    bx = boxes_cxcywh[:, 0] - boxes_cxcywh[:, 2] / 2.0
    by = boxes_cxcywh[:, 1] - boxes_cxcywh[:, 3] / 2.0
    bw = boxes_cxcywh[:, 2]
    bh = boxes_cxcywh[:, 3]
    nms_boxes = np.stack([bx, by, bw, bh], axis=1).tolist()
    kept = cv2.dnn.NMSBoxes(nms_boxes, confs.tolist(), float(threshold), 0.45)
    if len(kept) == 0:
        return []

    detections: list[dict] = []
    for idx in np.array(kept).flatten():
        cid = int(cls_ids[idx])
        conf = min(1.0, max(0.0, float(confs[idx])))
        x1 = min(max((float(bx[idx]) - dw) / ratio, 0.0), float(width))
        y1 = min(max((float(by[idx]) - dh) / ratio, 0.0), float(height))
        x2 = min(max((float(bx[idx] + bw[idx]) - dw) / ratio, 0.0), float(width))
        y2 = min(max((float(by[idx] + bh[idx]) - dh) / ratio, 0.0), float(height))
        if x2 <= x1 or y2 <= y1:
            continue
        detections.append(
            {
                "class_code": _ONNX_CLASS_NAMES.get(cid, str(cid)),
                "confidence": conf,
                "x1": x1,
                "y1": y1,
                "x2": x2,
                "y2": y2,
            }
        )
    return detections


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


def predict(
    frame: np.ndarray, conf_threshold: Optional[float] = None
) -> list[dict]:
    """Run the cached model on one frame and return raw detections.

    Each detection is a dict with keys: class_code, confidence, x1, y1, x2, y2.
    Boxes are clamped to the frame bounds. Inference failures raise ModelError.
    """
    settings = get_settings()
    threshold = (
        settings.CONF_THRESHOLD
        if conf_threshold is None
        else min(0.99, max(0.01, float(conf_threshold)))
    )

    height, width = frame.shape[:2]
    if height <= 0 or width <= 0:
        raise ModelError("Detection model could not process an empty frame.")

    if _use_onnx_backend():
        return _predict_onnx(frame, threshold, settings.INFERENCE_IMGSZ)

    model = get_model()

    try:
        predict_kwargs: dict[str, Any] = {
            "source": frame,
            "conf": threshold,
            "imgsz": settings.INFERENCE_IMGSZ,
            "verbose": False,
        }
        if YOLO is not None and isinstance(model, YOLO):
            predict_kwargs["device"] = get_inference_device()
        results = model.predict(**predict_kwargs)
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
            if conf < threshold:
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
