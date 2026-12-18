"""Detection model wrapper and pipeline tests (no real checkpoint required)."""

import json
import uuid
from pathlib import Path

import numpy as np
import pytest

import ml.detection as ml_detection
from app.config import get_settings
from app.services.supabase_service import SupabaseService, repository
from app.services.severity_service import priority_band
from app.utils.errors import JobNotFoundError, ModelError

REAL_WEIGHTS_PATH = (
    Path(__file__).resolve().parent.parent / "ml" / "weights" / "best.pt"
)


class FakeBoxes:
    def __init__(self, xyxy, conf, cls):
        self.xyxy = xyxy
        self.conf = conf
        self.cls = cls


class FakeResult:
    def __init__(self, boxes, names=None):
        self.boxes = boxes
        if names is not None:
            self.names = names


class FakeModel:
    def __init__(self, results, names=None, error=None):
        self._results = results
        self.names = names or {}
        self._error = error
        self.calls = []

    def predict(self, **kwargs):
        self.calls.append(kwargs)
        if self._error is not None:
            raise self._error
        return self._results


def make_frame(height=40, width=50):
    return np.zeros((height, width, 3), dtype=np.uint8)


# ------------------------------------------------------------- ml.detection.predict


def test_predict_clamps_boxes_to_frame_and_filters_low_confidence(monkeypatch):
    model = FakeModel(
        [
            FakeResult(
                FakeBoxes(
                    xyxy=[[-10, -5, 80, 100], [30, 30, 100, 100], [10, 10, 20, 20]],
                    conf=[0.9, 0.8, 0.1],
                    cls=[0, 1, 0],
                )
            )
        ],
        names={0: "D40", 1: "D20"},
    )
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)
    frame = make_frame()

    detections = ml_detection.predict(frame)

    assert len(detections) == 2
    first, second = detections
    assert first == {
        "class_code": "D40",
        "confidence": 0.9,
        "x1": 0.0,
        "y1": 0.0,
        "x2": 50.0,
        "y2": 40.0,
    }
    assert second["class_code"] == "D20"
    assert second["confidence"] == 0.8
    assert second["x1"] == 30.0 and second["y1"] == 30.0
    assert second["x2"] == 50.0 and second["y2"] == 40.0
    for det in detections:
        assert 0.0 <= det["x1"] < det["x2"] <= 50.0
        assert 0.0 <= det["y1"] < det["y2"] <= 40.0

    call = model.calls[0]
    assert call["source"] is frame
    assert call["conf"] == get_settings().CONF_THRESHOLD
    assert call["imgsz"] == get_settings().INFERENCE_IMGSZ
    assert call["verbose"] is False


def test_predict_clamps_confidence_range_and_keeps_exact_threshold(monkeypatch):
    model = FakeModel(
        [
            FakeResult(
                FakeBoxes(
                    xyxy=[[1, 1, 5, 5], [2, 2, 6, 6], [3, 3, 7, 7]],
                    conf=[1.5, 0.25, 0.2499],
                    cls=[0, 0, 0],
                )
            )
        ],
        names={0: "D40"},
    )
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)

    detections = ml_detection.predict(make_frame())

    assert [d["confidence"] for d in detections] == [1.0, 0.25]
    assert all(0.0 <= d["confidence"] <= 1.0 for d in detections)


def test_predict_drops_boxes_that_clip_to_zero_area(monkeypatch):
    model = FakeModel(
        [
            FakeResult(
                FakeBoxes(
                    xyxy=[[60, 60, 70, 70], [5, 5, 5, 20], [20, 20, 10, 10], [1, 1, 2, 2]],
                    conf=[0.9, 0.9, 0.9, 0.9],
                    cls=[0, 0, 0, 0],
                )
            )
        ],
        names={0: "D40"},
    )
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)

    detections = ml_detection.predict(make_frame())

    assert len(detections) == 1
    assert (detections[0]["x1"], detections[0]["y1"]) == (1.0, 1.0)
    assert (detections[0]["x2"], detections[0]["y2"]) == (2.0, 2.0)


def test_predict_resolves_unknown_and_string_mapped_labels(monkeypatch):
    boxes = FakeBoxes(
        xyxy=[[1, 1, 5, 5], [2, 2, 6, 6]],
        conf=[0.9, 0.8],
        cls=[3, 4],
    )
    model = FakeModel([FakeResult(boxes)], names={"3": "D00"})
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)

    first = ml_detection.predict(make_frame())
    assert [d["class_code"] for d in first] == ["D00", "4"]

    mapped_model = FakeModel(
        [FakeResult(boxes, names={"4": "D20"})], names={"3": "D00"}
    )
    monkeypatch.setattr(ml_detection, "get_model", lambda: mapped_model)

    second = ml_detection.predict(make_frame())
    assert [d["class_code"] for d in second] == ["3", "D20"]


def test_predict_wraps_inference_failure_as_safe_model_error(monkeypatch):
    model = FakeModel(
        [], error=RuntimeError("secret token at C:/weights/internal.pt")
    )
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)

    with pytest.raises(ModelError) as excinfo:
        ml_detection.predict(make_frame())

    message = excinfo.value.message
    assert "secret" not in message.lower()
    assert "C:/weights" not in message
    assert "internal.pt" not in message


def test_predict_rejects_empty_frame_before_calling_model(monkeypatch):
    model = FakeModel([], names={0: "D40"})
    monkeypatch.setattr(ml_detection, "get_model", lambda: model)

    with pytest.raises(ModelError):
        ml_detection.predict(np.zeros((0, 0, 3), dtype=np.uint8))
    assert model.calls == []


# ------------------------------------------------------------------- get_model


def test_get_model_missing_checkpoint_raises_model_error():
    settings = get_settings()
    ml_detection.reset_model_cache()
    assert not settings.model_path.is_file()

    with pytest.raises(ModelError):
        ml_detection.get_model()


def test_get_model_raises_when_yolo_runtime_is_absent(monkeypatch):
    monkeypatch.setattr(ml_detection, "YOLO", None)
    ml_detection.reset_model_cache()

    with pytest.raises(ModelError) as excinfo:
        ml_detection.get_model()
    assert "unavailable" in excinfo.value.message.lower()


def test_get_model_wraps_checkpoint_load_failure_without_leaking(
    tmp_path, monkeypatch
):
    checkpoint = tmp_path / "best.pt"
    checkpoint.write_bytes(b"not-real-weights")
    settings = get_settings()
    monkeypatch.setattr(settings, "MODEL_PATH", str(checkpoint))

    class FailingYOLO:
        def __init__(self, path):
            raise RuntimeError("secret-yolo-library-error C:/private/weights")

    monkeypatch.setattr(ml_detection, "YOLO", FailingYOLO)
    ml_detection.reset_model_cache()

    with pytest.raises(ModelError) as excinfo:
        ml_detection.get_model()
    message = excinfo.value.message
    assert "secret" not in message.lower()
    assert "C:/private" not in message
    assert "failed" in message.lower() or "could not" in message.lower()


def test_get_model_loads_checkpoint_only_once_until_cache_reset(
    tmp_path, monkeypatch
):
    checkpoint = tmp_path / "best.pt"
    checkpoint.write_bytes(b"fake weights for cache test")
    monkeypatch.setattr(get_settings(), "MODEL_PATH", str(checkpoint))
    loads = []

    class FakeYOLO:
        def __init__(self, path):
            loads.append(path)
            self.names = {0: "D40"}
            self.path = path

    monkeypatch.setattr(ml_detection, "YOLO", FakeYOLO)
    ml_detection.reset_model_cache()

    first = ml_detection.get_model()
    second = ml_detection.get_model()
    assert first is second
    assert loads == [str(checkpoint)]

    ml_detection.reset_model_cache()
    third = ml_detection.get_model()
    assert third is not first
    assert loads == [str(checkpoint), str(checkpoint)]


@pytest.mark.real_model
def test_real_model_predict_optional(monkeypatch):
    """Runs only when the real checkpoint exists at ml/weights/best.pt."""
    checkpoint = REAL_WEIGHTS_PATH
    if not checkpoint.is_file():
        pytest.skip("Real weights not present at backend/ml/weights/best.pt")

    monkeypatch.setattr(get_settings(), "MODEL_PATH", str(checkpoint))
    ml_detection.reset_model_cache()
    try:
        detections = ml_detection.predict(
            np.zeros((64, 64, 3), dtype=np.uint8)
        )
    finally:
        ml_detection.reset_model_cache()

    assert isinstance(detections, list)


# ----------------------------------------------------------- pipeline behavior


def test_missing_weights_marks_job_failed_model_unavailable(
    client, sample_video_bytes
):
    response = client.post(
        "/api/v1/inspections",
        files={"file": ("road.mp4", sample_video_bytes, "video/mp4")},
    )
    assert response.status_code == 200, response.text
    job_id = response.json()["job_id"]

    detail = client.get(f"/api/v1/inspections/{job_id}")
    assert detail.status_code == 200
    assert detail.json()["status"] == "failed"
    assert detail.json()["error_code"] == "MODEL_UNAVAILABLE"

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert detections["count"] == 0
    assert list(get_settings().upload_dir.iterdir()) == []


def test_pipeline_persists_known_detections_skips_unknown_and_dedups(
    client, predict_stub, sample_video_bytes
):
    def responder(frame, index):
        return [
            {
                "class_code": "D40",
                "confidence": 0.9,
                "x1": 5,
                "y1": 5,
                "x2": 45,
                "y2": 45,
            },
            {
                "class_code": "D99",
                "confidence": 0.8,
                "x1": 5,
                "y1": 5,
                "x2": 45,
                "y2": 45,
            },
        ]

    predict_stub.set(responder)
    response = client.post(
        "/api/v1/inspections",
        files={"file": ("road.mp4", sample_video_bytes, "video/mp4")},
    )
    assert response.status_code == 200, response.text
    job_id = response.json()["job_id"]

    # One prediction per sampled frame (10 native frames at 5 fps sampling -> 5).
    assert len(predict_stub.calls) == 5
    detail = client.get(f"/api/v1/inspections/{job_id}").json()
    assert detail["status"] == "completed"
    assert detail["original_filename"] == "road.mp4"
    assert detail["model_version"] == "prototype"
    assert detail["frame_sampling_fps"] == 5.0
    assert detail["error_code"] is None

    settings = get_settings()
    results_path = settings.output_dir / job_id / "results.json"
    stored = json.loads(results_path.read_text(encoding="utf-8"))
    assert stored["fallback"] is True
    assert stored["job"]["status"] == "completed"
    rows = stored["detections"]
    assert len(rows) == 5
    assert all(row["class_code"] == "D40" for row in rows)
    assert all("D99" not in json.dumps(row) for row in rows)

    # Adjacent-frame duplicates share one cluster and are scored as MEDIUM.
    assert len({row["cluster_id"] for row in rows}) == 1
    expected_score = 3.0 * 0.9 * (1.0 + (40.0 * 40.0) / (64.0 * 64.0))
    assert expected_score == pytest.approx(3.7546875)
    assert priority_band(expected_score) == "MEDIUM"
    for row in rows:
        assert row["score"] == pytest.approx(expected_score)
        assert row["priority"] == "MEDIUM"
        assert row["class_code"] in {"D40"}
        assert 0.0 <= row["confidence"] <= 1.0

    expected_frame_indices = [0, 2, 4, 6, 8]
    assert [row["frame_index"] for row in rows] == expected_frame_indices
    assert [row["video_timestamp_ms"] for row in rows] == [0, 200, 400, 600, 800]

    evidence_dir = settings.output_dir / job_id / "evidence"
    evidence_files = sorted(p.name for p in evidence_dir.iterdir())
    assert evidence_files == [f"frame_{i}.jpg" for i in expected_frame_indices]
    for name in evidence_files:
        assert (evidence_dir / name).read_bytes()[:2] == b"\xff\xd8"
    for row in rows:
        assert row["evidence_storage_path"] == (
            f"{job_id}/evidence/frame_{row['frame_index']}.jpg"
        )

    summary = client.get(f"/api/v1/inspections/{job_id}/summary").json()
    assert summary["total_detections"] == 5
    assert summary["unique_defects"] == 1
    assert summary["class_counts"] == {"D40": 1}
    assert summary["high_priority_count"] == 0
    assert summary["priority_is_provisional"] is True
    assert isinstance(summary["priority_note"], str)

    listed = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert listed["count"] == 5
    for detection in listed["detections"]:
        assert 0.0 <= detection["confidence"] <= 1.0
        assert 0.0 <= detection["bbox_x1"] < detection["bbox_x2"] <= 64.0
        assert 0.0 <= detection["bbox_y1"] < detection["bbox_y2"] <= 64.0
        assert detection["location_status"] == "unavailable"

    assert list(settings.upload_dir.iterdir()) == []


def test_pipeline_failure_marks_job_failed_without_leaking_details(
    client, predict_stub, sample_video_bytes, monkeypatch
):
    predict_stub.returns(
        [
            {
                "class_code": "D40",
                "confidence": 0.9,
                "x1": 5,
                "y1": 5,
                "x2": 45,
                "y2": 45,
            }
        ]
    )

    def failing_insert(job_id, rows):
        raise RuntimeError("db password=hunter2 at C:/internal/queue.db")

    monkeypatch.setattr(repository, "insert_detections", failing_insert)

    response = client.post(
        "/api/v1/inspections",
        files={"file": ("road.mp4", sample_video_bytes, "video/mp4")},
    )
    assert response.status_code == 200
    job_id = response.json()["job_id"]

    detail = client.get(f"/api/v1/inspections/{job_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["status"] == "failed"
    assert body["error_code"] == "INTERNAL_ERROR"
    for leaked in ("hunter2", "queue.db", "RuntimeError", "Traceback"):
        assert leaked not in detail.text

    settings = get_settings()
    stored_text = (settings.output_dir / job_id / "results.json").read_text(
        encoding="utf-8"
    )
    assert "hunter2" not in stored_text
    assert "queue.db" not in stored_text
    assert json.loads(stored_text)["job"]["error_code"] == "INTERNAL_ERROR"

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert detections["count"] == 0
    assert list(settings.upload_dir.iterdir()) == []


def test_fallback_repository_handles_client_failures_without_leaking(tmp_path):
    class BrokenClient:
        def table(self, name):
            raise RuntimeError("password=hunter2 at 10.0.0.5")

    service = SupabaseService(client_factory=lambda: BrokenClient())
    settings = get_settings()
    upload_name = f"uploads/{uuid.uuid4()}.mp4"

    job = service.create_job("road.mp4", upload_name)
    results_path = settings.output_dir / job["id"] / "results.json"
    assert results_path.is_file()
    stored_text = results_path.read_text(encoding="utf-8")
    assert "hunter2" not in stored_text
    assert "10.0.0.5" not in stored_text
    stored = json.loads(stored_text)
    assert stored["fallback"] is True
    assert stored["job"]["status"] == "queued"
    assert stored["job"]["id"] == job["id"]

    assert service.get_job(job["id"])["id"] == job["id"]
    assert service.list_detections(job["id"]) == []

    evidence_key = service.upload_evidence(
        job["id"], "frame_0.jpg", b"\xff\xd8fake-jpeg"
    )
    assert evidence_key == f"{job['id']}/evidence/frame_0.jpg"
    assert (
        settings.output_dir / job["id"] / "evidence" / "frame_0.jpg"
    ).read_bytes() == b"\xff\xd8fake-jpeg"

    inserted = service.insert_detections(
        job["id"],
        [
            {
                "class_code": "D40",
                "confidence": 0.9,
                "frame_index": 0,
                "video_timestamp_ms": 0,
                "bbox_x1": 0,
                "bbox_y1": 0,
                "bbox_x2": 10,
                "bbox_y2": 10,
                "score": 3.0,
                "priority": "MEDIUM",
            }
        ],
    )
    assert len(inserted) == 1
    assert len(service.list_detections(job["id"])) == 1
    updated = service.update_status(job["id"], "completed")
    assert updated["status"] == "completed"

    service.delete_job(job["id"])
    assert not (settings.output_dir / job["id"]).exists()
    with pytest.raises(JobNotFoundError):
        service.get_job(job["id"])


def test_upload_endpoint_cleans_up_and_returns_safe_error_when_repository_fails(
    client, sample_video_bytes, monkeypatch
):
    def failing_create_job(*args, **kwargs):
        raise RuntimeError("password=supersecret at C:/internal/database.db")

    monkeypatch.setattr(repository, "create_job", failing_create_job)

    response = client.post(
        "/api/v1/inspections",
        headers={"X-Request-Id": "phase9-repo-fail"},
        files={"file": ("road.mp4", sample_video_bytes, "video/mp4")},
    )

    assert response.status_code == 500
    assert response.json() == {
        "error": {"code": "INTERNAL_ERROR", "message": "Unexpected server error."}
    }
    assert response.headers.get("X-Request-Id") == "phase9-repo-fail"
    for leaked in ("supersecret", "database.db", "RuntimeError", "Traceback"):
        assert leaked not in response.text
    assert list(get_settings().upload_dir.iterdir()) == []
