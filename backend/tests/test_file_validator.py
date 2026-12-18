"""Unit tests for upload extension, size, and OpenCV decode validation."""

import pytest

from app.config import get_settings
from app.utils.errors import InvalidVideoError, UploadTooLargeError
from app.utils.file_validator import (
    probe_video,
    validate_extension,
    validate_size,
    validate_video_file,
)


@pytest.mark.parametrize("filename", ["road.mp4", "ROAD.MP4", "clip.avi", "x.Mov", "y.mkv"])
def test_validate_extension_accepts_allowed_extensions(filename):
    suffix = validate_extension(filename)
    assert suffix in get_settings().allowed_extensions


@pytest.mark.parametrize(
    "filename",
    [None, "", "video", "video.txt", "video.exe", "video.mp4.zip", "archive.tar"],
)
def test_validate_extension_rejects_missing_or_unknown_extension(filename):
    with pytest.raises(InvalidVideoError) as excinfo:
        validate_extension(filename)
    assert "extension" in excinfo.value.message.lower()


def test_validate_size_enforces_empty_and_max_limits(monkeypatch):
    settings = get_settings()
    limit = settings.max_upload_bytes

    validate_size(1)
    validate_size(limit)

    with pytest.raises(InvalidVideoError):
        validate_size(0)
    with pytest.raises(InvalidVideoError):
        validate_size(-5)
    with pytest.raises(UploadTooLargeError):
        validate_size(limit + 1)


def test_validate_size_reads_limit_from_config(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 0.5)

    assert settings.max_upload_bytes == 524288
    validate_size(524288)
    with pytest.raises(UploadTooLargeError):
        validate_size(524289)


def test_probe_video_reads_metadata(video_factory):
    path = video_factory("ok.mp4", frames=10, fps=10.0, width=64, height=48)
    meta = probe_video(path)

    assert meta["fps"] == pytest.approx(10.0, abs=0.5)
    assert meta["frame_count"] == 10
    assert meta["duration_s"] == pytest.approx(1.0, abs=0.1)
    assert meta["width"] == 64
    assert meta["height"] == 48


def test_probe_video_rejects_undecodable_file(tmp_path):
    random_file = tmp_path / "random.mp4"
    random_file.write_bytes(b"definitely not a video stream")
    with pytest.raises(InvalidVideoError):
        probe_video(random_file)

    empty_file = tmp_path / "empty.mp4"
    empty_file.write_bytes(b"")
    with pytest.raises(InvalidVideoError):
        probe_video(empty_file)


def test_probe_video_rejects_duration_over_limit(video_factory, monkeypatch):
    settings = get_settings()
    path = video_factory("long.mp4", frames=10, fps=10.0)

    monkeypatch.setattr(settings, "MAX_DURATION_S", 0.5)
    with pytest.raises(InvalidVideoError) as excinfo:
        probe_video(path)
    assert "duration" in excinfo.value.message.lower()

    monkeypatch.setattr(settings, "MAX_DURATION_S", 1.0)
    meta = probe_video(path)
    assert meta["duration_s"] <= 1.0


def test_validate_video_file_checks_extension_before_decode(video_factory, tmp_path):
    path = video_factory("valid_for_dat.mp4", frames=5, fps=10.0)
    disguised = tmp_path / "actually_valid.dat"
    path.rename(disguised)

    with pytest.raises(InvalidVideoError):
        validate_video_file(disguised, original_filename="actually_valid.dat")

    meta = validate_video_file(disguised, original_filename="valid_for_dat.mp4")
    assert meta["frame_count"] == 5


def test_validate_video_file_rejects_empty_and_corrupt_files(tmp_path):
    empty = tmp_path / "empty.mp4"
    empty.write_bytes(b"")
    with pytest.raises(InvalidVideoError):
        validate_video_file(empty, original_filename="empty.mp4")

    corrupt = tmp_path / "corrupt.mp4"
    corrupt.write_bytes(b"\x00\x01\x02not-a-video")
    with pytest.raises(InvalidVideoError):
        validate_video_file(corrupt, original_filename="corrupt.mp4")


def test_validate_video_file_rejects_missing_path(tmp_path):
    missing = tmp_path / "missing.mp4"
    with pytest.raises(InvalidVideoError):
        validate_video_file(missing)


def test_validate_video_file_accepts_valid_clip(video_factory):
    path = video_factory("good.mov", frames=8, fps=8.0, width=32, height=32)
    meta = validate_video_file(path, original_filename="good.MOV")

    assert meta["frame_count"] == 8
    assert meta["fps"] == pytest.approx(8.0, abs=0.5)
    assert meta["duration_s"] == pytest.approx(1.0, abs=0.1)
