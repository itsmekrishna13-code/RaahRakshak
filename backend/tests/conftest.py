"""Shared fixtures for the PS08 backend test suite.

Every test runs with Supabase credentials blanked before application settings
load, isolated temporary uploads/outputs directories, and the shared
repository pinned to the local JSON fallback. Tests therefore cannot create
live database rows or storage objects.
"""

import os
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

# Blank credentials before app.config loads (environment overrides backend/.env).
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_SERVICE_ROLE_KEY"] = ""

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient  # noqa: E402

import ml.detection as ml_detection  # noqa: E402
from app.config import Settings, get_settings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import detection_service  # noqa: E402
from app.services.supabase_service import repository  # noqa: E402


def pytest_configure(config):
    config.addinivalue_line(
        "markers", "real_model: optional test that uses the real checkpoint if present"
    )


def write_test_video(path, *, frames=10, fps=10.0, width=64, height=64):
    """Write a tiny valid MP4 clip using OpenCV and return its path."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(
        str(path), fourcc, float(fps), (int(width), int(height))
    )
    if not writer.isOpened():
        raise RuntimeError("OpenCV could not open a test VideoWriter")
    try:
        for index in range(int(frames)):
            value = (index * 17 + 32) % 256
            frame = np.full((int(height), int(width), 3), value, dtype=np.uint8)
            writer.write(frame)
    finally:
        writer.release()
    if not path.is_file() or path.stat().st_size == 0:
        raise RuntimeError("Test video could not be written")
    return path


@pytest.fixture(autouse=True)
def isolated_environment(tmp_path, monkeypatch, request):
    """Isolate settings, filesystem, repository, and model cache per test."""
    settings = get_settings()
    monkeypatch.setattr(settings, "SUPABASE_URL", "")
    monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "")
    monkeypatch.setattr(settings, "MODEL_PATH", str(tmp_path / "missing-best.pt"))

    upload_dir = tmp_path / "uploads"
    output_dir = tmp_path / "outputs"
    upload_dir.mkdir()
    output_dir.mkdir()
    monkeypatch.setattr(Settings, "upload_dir", property(lambda self: upload_dir))
    monkeypatch.setattr(Settings, "output_dir", property(lambda self: output_dir))

    # The shared repository always uses the local fallback unless a test
    # explicitly creates its own SupabaseService with a fake client factory.
    monkeypatch.setattr(repository, "_client", None)
    monkeypatch.setattr(repository, "_client_factory", lambda: None)
    monkeypatch.setattr(repository, "_client_resolved", True)

    ml_detection.reset_model_cache()

    # Never load a real checkpoint by accident. The real get_model() still runs
    # for the missing-checkpoint error path and when a test replaces YOLO with
    # a fake class; only an existing checkpoint with the real YOLO is blocked.
    if request.node.get_closest_marker("real_model") is None:
        real_get_model = ml_detection.get_model
        real_yolo = ml_detection.YOLO

        def guarded_get_model():
            if settings.model_path.is_file() and ml_detection.YOLO is real_yolo:
                raise AssertionError(
                    "Test tried to load a real model; use predict_stub or a fake model."
                )
            return real_get_model()

        monkeypatch.setattr(ml_detection, "get_model", guarded_get_model)

    yield settings
    ml_detection.reset_model_cache()


@pytest.fixture
def client(isolated_environment):
    """FastAPI TestClient with lifespan and safe handling of server errors."""
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def sample_video_bytes(tmp_path_factory):
    """Bytes of a small valid video clip (10 frames, 10 fps, 64x64)."""
    video_path = write_test_video(
        tmp_path_factory.mktemp("videos") / "sample.mp4"
    )
    return video_path.read_bytes()


@pytest.fixture
def video_factory(tmp_path):
    """Return a helper that writes custom valid test videos into tmp_path."""

    def _make(name="clip.mp4", **kwargs):
        return write_test_video(tmp_path / name, **kwargs)

    return _make


class PredictStub:
    """Configurable stand-in for ml.detection.predict in pipeline tests."""

    def __init__(self, monkeypatch):
        self.calls = []
        self._responder = lambda frame, index: []
        monkeypatch.setattr(detection_service, "predict", self._predict)

    def set(self, responder):
        self._responder = responder
        return self

    def returns(self, detections):
        fixed = [dict(item) for item in detections]
        return self.set(lambda frame, index: [dict(item) for item in fixed])

    def _predict(self, frame):
        index = len(self.calls)
        self.calls.append(frame.copy())
        return list(self._responder(frame, index))


@pytest.fixture
def predict_stub(monkeypatch):
    """Mock model predictions used by the detection pipeline."""
    return PredictStub(monkeypatch)
