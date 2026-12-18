"""API integration tests: upload validation, jobs, schemas, and deletion."""

import json
import uuid
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.config import get_settings
from app.models.schemas import Detection
from app.services.supabase_service import SupabaseService, repository


def assert_error_shape(response, status_code, code):
    assert response.status_code == status_code
    body = response.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message"}
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]
    for leaked in (
        "Traceback",
        "C:\\",
        "D:\\",
        "/app/",
        "SUPABASE_",
        "sb_secret",
        "hunter2",
    ):
        assert leaked not in response.text
    return body


def upload(client, video_bytes, filename="road.mp4", headers=None):
    return client.post(
        "/api/v1/inspections",
        headers=headers or {},
        files={"file": (filename, video_bytes, "video/mp4")},
    )


def base_detection_kwargs(**overrides):
    kwargs = {
        "class_code": "D40",
        "confidence": 0.5,
        "frame_index": 0,
        "video_timestamp_ms": 0,
        "bbox_x1": 0.0,
        "bbox_y1": 0.0,
        "bbox_x2": 10.0,
        "bbox_y2": 10.0,
        "priority": "MEDIUM",
        "score": 1.5,
    }
    kwargs.update(overrides)
    return kwargs


# ------------------------------------------------------------- upload validation


def test_valid_upload_returns_queued_job_and_completes(
    client, predict_stub, sample_video_bytes
):
    predict_stub.returns([])
    response = upload(
        client,
        sample_video_bytes,
        filename="road clip.mp4",
        headers={"X-Request-Id": "phase9-valid-upload"},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body) == {"job_id", "status"}
    assert body["status"] == "queued"
    job_id = body["job_id"]
    uuid.UUID(job_id)
    assert response.headers.get("X-Request-Id") == "phase9-valid-upload"

    detail = client.get(f"/api/v1/inspections/{job_id}")
    assert detail.status_code == 200
    job = detail.json()
    assert job["job_id"] == job_id
    assert job["status"] == "completed"
    assert job["original_filename"] == "road clip.mp4"
    assert job["model_version"] == "prototype"
    assert job["frame_sampling_fps"] == 5.0
    assert job["error_code"] is None
    assert isinstance(job["created_at"], str) and job["created_at"]

    summary = client.get(f"/api/v1/inspections/{job_id}/summary").json()
    assert summary == {
        "job_id": job_id,
        "total_detections": 0,
        "unique_defects": 0,
        "class_counts": {},
        "high_priority_count": 0,
        "priority_is_provisional": True,
        "priority_note": summary["priority_note"],
    }
    assert isinstance(summary["priority_note"], str)

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert detections == {"job_id": job_id, "count": 0, "detections": []}

    settings = get_settings()
    assert list(settings.upload_dir.iterdir()) == []
    results_path = settings.output_dir / job_id / "results.json"
    stored = json.loads(results_path.read_text(encoding="utf-8"))
    assert stored["fallback"] is True
    assert stored["job"]["status"] == "completed"


def test_upload_requires_a_file_part(client):
    response = client.post("/api/v1/inspections")
    assert_error_shape(response, 422, "VALIDATION_ERROR")
    assert list(get_settings().upload_dir.iterdir()) == []


@pytest.mark.parametrize("filename", ["road.txt", "road", "archive.zip", "clip.mp4.exe"])
def test_upload_rejects_wrong_or_missing_extension(
    client, sample_video_bytes, filename
):
    response = upload(client, sample_video_bytes, filename=filename)
    assert_error_shape(response, 400, "INVALID_VIDEO")
    assert "extension" in response.json()["error"]["message"].lower()
    assert list(get_settings().upload_dir.iterdir()) == []


def test_upload_rejects_empty_file(client):
    response = upload(client, b"", filename="empty.mp4")
    assert_error_shape(response, 400, "INVALID_VIDEO")
    assert "empty" in response.json()["error"]["message"].lower()
    assert list(get_settings().upload_dir.iterdir()) == []


def test_upload_rejects_corrupt_video_content(client):
    response = upload(client, b"this is not a valid video stream", filename="fake.mp4")
    assert_error_shape(response, 400, "INVALID_VIDEO")
    assert list(get_settings().upload_dir.iterdir()) == []


def test_upload_rejects_oversize_file(client, sample_video_bytes, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 0.0001)
    assert settings.max_upload_bytes == 104
    assert len(sample_video_bytes) > settings.max_upload_bytes

    response = upload(client, sample_video_bytes, filename="big.mp4")

    assert_error_shape(response, 413, "UPLOAD_TOO_LARGE")
    assert list(settings.upload_dir.iterdir()) == []


def test_upload_rejects_video_longer_than_configured_duration(
    client, sample_video_bytes, monkeypatch
):
    monkeypatch.setattr(get_settings(), "MAX_DURATION_S", 0.5)
    response = upload(client, sample_video_bytes, filename="long.mp4")
    assert_error_shape(response, 400, "INVALID_VIDEO")
    assert list(get_settings().upload_dir.iterdir()) == []


# --------------------------------------------------------------- unknown job 404


def test_unknown_job_returns_404_on_all_endpoints(client):
    unknown = str(uuid.uuid4())
    gps_payload = {
        "samples": [
            {"timestamp_ms": 0, "latitude": 12.9, "longitude": 77.6, "accuracy_m": 5.0},
            {"timestamp_ms": 1000, "latitude": 12.95, "longitude": 77.65, "accuracy_m": 5.0},
        ]
    }

    for response in (
        client.get(f"/api/v1/inspections/{unknown}"),
        client.get(f"/api/v1/inspections/{unknown}/summary"),
        client.get(f"/api/v1/inspections/{unknown}/detections"),
        client.delete(f"/api/v1/inspections/{unknown}"),
        client.post(f"/api/v1/inspections/{unknown}/gps-track", json=gps_payload),
    ):
        assert_error_shape(response, 404, "JOB_NOT_FOUND")

    malformed = client.get("/api/v1/inspections/not-a-uuid")
    assert_error_shape(malformed, 404, "JOB_NOT_FOUND")


# --------------------------------------------------------------- schema validation


def test_detection_schema_enforces_confidence_zero_to_one():
    assert Detection(**base_detection_kwargs(confidence=0.0)).confidence == 0.0
    assert Detection(**base_detection_kwargs(confidence=1.0)).confidence == 1.0

    for bad_confidence in (-0.001, 1.001, 2.0):
        with pytest.raises(ValidationError):
            Detection(**base_detection_kwargs(confidence=bad_confidence))


def test_detection_schema_enforces_bbox_order_and_coordinate_ranges():
    for overrides in (
        {"bbox_x1": 10.0, "bbox_x2": 10.0},
        {"bbox_y1": 10.0, "bbox_y2": 10.0},
        {"bbox_x1": 12.0, "bbox_x2": 10.0},
        {"bbox_y1": 12.0, "bbox_y2": 10.0},
        {"latitude": 90.1},
        {"latitude": -90.1},
        {"longitude": 180.1},
        {"longitude": -180.1},
        {"frame_index": -1},
        {"video_timestamp_ms": -1},
        {"score": -1.0},
        {"priority": "CRITICAL"},
    ):
        with pytest.raises(ValidationError):
            Detection(**base_detection_kwargs(**overrides))


# ------------------------------------------------------------------ delete data


def test_delete_removes_job_outputs_and_subsequent_reads_are_404(
    client, predict_stub, sample_video_bytes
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
    response = upload(client, sample_video_bytes)
    assert response.status_code == 200
    job_id = response.json()["job_id"]

    settings = get_settings()
    job_dir = settings.output_dir / job_id
    assert (job_dir / "results.json").is_file()
    assert (job_dir / "evidence" / "frame_0.jpg").read_bytes()[:2] == b"\xff\xd8"

    deleted = client.delete(f"/api/v1/inspections/{job_id}")
    assert deleted.status_code == 200
    assert deleted.json() == {"job_id": job_id, "deleted": True}

    assert not job_dir.exists()
    assert list(settings.upload_dir.iterdir()) == []
    for response in (
        client.get(f"/api/v1/inspections/{job_id}"),
        client.get(f"/api/v1/inspections/{job_id}/summary"),
        client.get(f"/api/v1/inspections/{job_id}/detections"),
        client.delete(f"/api/v1/inspections/{job_id}"),
    ):
        assert_error_shape(response, 404, "JOB_NOT_FOUND")


def test_delete_removes_queued_upload_and_rejects_traversal_path(client):
    settings = get_settings()
    upload_uuid = str(uuid.uuid4())
    upload_path = settings.upload_dir / f"{upload_uuid}.mp4"
    upload_path.write_bytes(b"queued upload bytes")
    safe_job = repository.create_job(
        "queued.mp4", f"uploads/{upload_uuid}.mp4"
    )

    response = client.delete(f"/api/v1/inspections/{safe_job['id']}")
    assert response.status_code == 200
    assert response.json() == {"job_id": safe_job["id"], "deleted": True}
    assert not upload_path.exists()
    assert not (settings.output_dir / safe_job["id"]).exists()

    # An unsafe storage reference must never delete files outside uploads/.
    outside = settings.upload_dir.parent / "outside.mp4"
    outside.write_bytes(b"keep me")
    tricky_job = repository.create_job(
        "tricky.mp4", "uploads/../outside.mp4"
    )
    response = client.delete(f"/api/v1/inspections/{tricky_job['id']}")
    assert response.status_code == 200
    assert outside.exists() and outside.read_bytes() == b"keep me"
    assert not (settings.output_dir / tricky_job["id"]).exists()


def test_delete_job_with_fake_client_removes_row_storage_and_upload():
    job_id = str(uuid.uuid4())
    upload_uuid = str(uuid.uuid4())
    settings = get_settings()
    upload_path = settings.upload_dir / f"{upload_uuid}.mp4"
    upload_path.write_bytes(b"upload")
    job_dir = settings.output_dir / job_id
    (job_dir / "evidence").mkdir(parents=True)
    (job_dir / "evidence" / "frame_0.jpg").write_bytes(b"\xff\xd8x")

    class FakeQuery:
        def __init__(self, table, action="select"):
            self.table = table
            self.action = action

        def select(self, *args):
            self.action = "select"
            return self

        def delete(self):
            self.action = "delete"
            return self

        def eq(self, column, value):
            return self

        def limit(self, count):
            return self

        def execute(self):
            if self.action == "select":
                rows = [dict(self.table.row)] if self.table.row else []
                return SimpleNamespace(data=rows)
            self.table.row = None
            self.table.deleted = True
            return SimpleNamespace(data=[])

    class FakeTable:
        def __init__(self, row):
            self.row = row
            self.deleted = False

        def select(self, *args):
            return FakeQuery(self, "select")

        def delete(self):
            return FakeQuery(self, "delete")

    class FakeBucket:
        def __init__(self):
            self.prefix = f"{job_id}/evidence"
            self.objects = [f"frame_{i}.jpg" for i in range(5)]
            self.remove_batches = []

        def list(self, prefix, options=None):
            assert prefix == self.prefix
            options = options or {}
            offset = int(options.get("offset", 0))
            limit = min(int(options.get("limit", 100)), 2)  # simulated page cap
            names = self.objects[offset : offset + limit]
            return [{"name": name} for name in names]

        def remove(self, paths):
            self.remove_batches.append(list(paths))
            keys = set(paths)
            self.objects = [
                name
                for name in self.objects
                if f"{self.prefix}/{name}" not in keys
            ]
            return []

    class FakeStorage:
        def __init__(self, bucket):
            self.bucket = bucket

        def from_(self, bucket_name):
            assert bucket_name == "evidence"
            return self.bucket

    class FakeClient:
        def __init__(self):
            self.job_table = FakeTable(
                {"id": job_id, "video_storage_path": f"uploads/{upload_uuid}.mp4"}
            )
            self.bucket = FakeBucket()
            self.storage = FakeStorage(self.bucket)

        def table(self, name):
            assert name == "inspection_jobs"
            return self.job_table

    fake_client = FakeClient()
    service = SupabaseService(client_factory=lambda: fake_client)

    service.delete_job(job_id)

    assert fake_client.job_table.deleted is True
    assert fake_client.job_table.row is None
    assert fake_client.bucket.objects == []
    removed = [path for batch in fake_client.bucket.remove_batches for path in batch]
    assert sorted(removed) == sorted(
        f"{job_id}/evidence/frame_{i}.jpg" for i in range(5)
    )
    assert not upload_path.exists()
    assert not job_dir.exists()


def test_health_endpoint_echoes_safe_request_id_and_generates_one(client):
    response = client.get("/health", headers={"X-Request-Id": "phase9.health_1"})
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers.get("X-Request-Id") == "phase9.health_1"

    generated = client.get("/health", headers={"X-Request-Id": "bad id with spaces!"})
    assert generated.status_code == 200
    request_id = generated.headers.get("X-Request-Id")
    assert request_id and request_id != "bad id with spaces!"
    assert len(request_id) == 32
    int(request_id, 16)
