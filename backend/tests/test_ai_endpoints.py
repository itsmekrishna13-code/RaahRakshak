"""Integration tests for RAAHRAKSHAK AI endpoints (/api/health, /api/ai/status, /api/detect/*)."""

from pathlib import Path

import cv2
import numpy as np
import pytest

import ml.detection as ml_detection
from app.config import get_settings

REAL_WEIGHTS_PATH = (
    Path(__file__).resolve().parent.parent / "ml" / "weights" / "best.pt"
)


def _make_png_bytes(width: int = 160, height: int = 120) -> bytes:
    image = np.full((height, width, 3), 90, dtype=np.uint8)
    ok, encoded = cv2.imencode(".png", image)
    assert ok
    return encoded.tobytes()


@pytest.fixture
def ai_predict_stub(monkeypatch):
    def _set(detections):
        monkeypatch.setattr(
            ml_detection,
            "predict",
            lambda frame, conf_threshold=None: [dict(d) for d in detections],
        )

    return _set


def test_api_health_and_ai_status_when_checkpoint_missing(client):
    health = client.get("/api/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "degraded"
    assert body["model"]["architecture"] == "YOLO11n"
    assert body["model"]["supported_classes"] == ["D00", "D10", "D20", "D40"]

    status = client.get("/api/ai/status")
    assert status.status_code == 200
    s_body = status.json()
    assert s_body["available"] is False
    assert s_body["status"] == "unavailable"
    assert s_body["checkpoint_present"] is False
    assert "D40" in s_body["class_labels"]
    for leaked in ("C:\\", "D:\\", "/app/", "SUPABASE_"):
        assert leaked not in status.text


def test_detect_image_missing_weights_returns_model_unavailable(client):
    png = _make_png_bytes()
    resp = client.post(
        "/api/detect/image",
        files={"file": ("road.png", png, "image/png")},
    )
    assert resp.status_code == 500
    body = resp.json()
    assert body["error"]["code"] == "MODEL_UNAVAILABLE"
    for leaked in ("C:\\", "D:\\", "Traceback", "missing-best.pt"):
        assert leaked not in resp.text
    assert list(get_settings().upload_dir.iterdir()) == []


def test_detect_image_rejects_invalid_extension_and_corrupt_image(client):
    bad_ext = client.post(
        "/api/detect/image",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "INVALID_IMAGE"

    corrupt = client.post(
        "/api/detect/image",
        files={"file": ("broken.png", b"not-a-valid-png", "image/png")},
    )
    assert corrupt.status_code == 400
    assert corrupt.json()["error"]["code"] == "INVALID_IMAGE"
    assert list(get_settings().upload_dir.iterdir()) == []


def test_detect_image_success_with_stubbed_detections(client, ai_predict_stub):
    ai_predict_stub(
        [
            {
                "class_code": "D40",
                "confidence": 0.87,
                "x1": 20.0,
                "y1": 15.0,
                "x2": 100.0,
                "y2": 85.0,
            }
        ]
    )
    png = _make_png_bytes(160, 120)
    resp = client.post(
        "/api/detect/image",
        files={"file": ("C:/secret/path/pothole.png", png, "image/png")},
        data={"confidence_threshold": "0.35"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "success"
    assert body["media_type"] == "image"
    assert body["filename"] == "pothole.png"
    assert body["total_detections"] == 1
    assert body["highest_severity"] == "Critical"
    assert body["detections"][0]["class_code"] == "D40"
    assert body["detections"][0]["class_name"] == "Pothole"
    assert body["detections"][0]["confidence_percent"] == 87.0
    assert body["detections"][0]["pixel_bbox"] == {
        "x": 20,
        "y": 15,
        "width": 80,
        "height": 70,
    }
    assert body["original_url"].startswith("/media/ai/")
    assert body["annotated_url"].startswith("/media/ai/")
    assert "C:" not in resp.text
    assert list(get_settings().upload_dir.iterdir()) == []

    ann_resp = client.get(body["annotated_url"])
    assert ann_resp.status_code == 200
    assert len(ann_resp.content) > 0


def test_detect_video_success_and_rejects_bad_extension(
    client, ai_predict_stub, sample_video_bytes
):
    bad = client.post(
        "/api/detect/video",
        files={"file": ("bad.png", b"png", "image/png")},
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "INVALID_VIDEO"

    ai_predict_stub(
        [
            {
                "class_code": "D20",
                "confidence": 0.64,
                "x1": 4.0,
                "y1": 4.0,
                "x2": 36.0,
                "y2": 36.0,
            }
        ]
    )
    resp = client.post(
        "/api/detect/video",
        files={"file": ("dashcam.mp4", sample_video_bytes, "video/mp4")},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["status"] == "success"
    assert body["media_type"] == "video"
    assert body["frames_processed"] == 10
    assert body["total_detections"] == 10
    assert body["highest_severity"] == "High"
    assert len(body["frames"]) >= 1
    assert body["annotated_url"].startswith("/media/ai/")
    assert body["annotated_video_url"].startswith("/media/ai/")
    assert list(get_settings().upload_dir.iterdir()) == []

    vid_resp = client.get(body["annotated_video_url"])
    assert vid_resp.status_code == 200
    assert len(vid_resp.content) > 0


def test_detect_auto_dispatch_image(client, ai_predict_stub):
    ai_predict_stub([])
    resp = client.post(
        "/api/detect",
        files={"file": ("clean_road.png", _make_png_bytes(), "image/png")},
    )
    assert resp.status_code == 200
    assert resp.json()["media_type"] == "image"
    assert resp.json()["total_detections"] == 0


@pytest.mark.real_model
def test_real_yolo_checkpoint_end_to_end(client, monkeypatch):
    if not REAL_WEIGHTS_PATH.is_file():
        pytest.skip("Real weights not present at backend/ml/weights/best.pt")

    monkeypatch.setattr(get_settings(), "MODEL_PATH", str(REAL_WEIGHTS_PATH))
    ml_detection.reset_model_cache()
    try:
        status = client.get("/api/ai/status").json()
        assert status["available"] is True
        assert status["supported_classes"] == ["D00", "D10", "D20", "D40"]

        sample_img = (
            Path(__file__).resolve().parent.parent
            / "media"
            / "samples"
            / "sample-orr-alligator.png"
        )
        img_bytes = (
            sample_img.read_bytes() if sample_img.is_file() else _make_png_bytes(640, 480)
        )
        resp = client.post(
            "/api/detect/image",
            files={"file": ("sample-orr-alligator.png", img_bytes, "image/png")},
            data={"confidence_threshold": "0.25"},
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["status"] == "success"
        assert body["processing_time_ms"] > 0
        if sample_img.is_file():
            assert body["total_detections"] >= 1
    finally:
        ml_detection.reset_model_cache()
