"""GPS validation, matching, and API integration tests."""

import json

import pytest

from app.config import get_settings
from app.services.gps_service import (
    LOCATION_MATCHED,
    LOCATION_UNAVAILABLE,
    GpsTrackError,
    match_detections,
    validate_track,
)


def make_sample(timestamp_ms=0, latitude=12.9, longitude=77.6, accuracy_m=5.0):
    return {
        "timestamp_ms": timestamp_ms,
        "latitude": latitude,
        "longitude": longitude,
        "accuracy_m": accuracy_m,
    }


def make_detection(timestamp_ms):
    return {"video_timestamp_ms": timestamp_ms}


def assert_error_shape(response, status_code, code):
    assert response.status_code == status_code
    body = response.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message"}
    assert body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]
    return body


def upload_for_detections(client, predict_stub, video_bytes, filename="road.mp4"):
    """Upload a clip; the stub returns one box on every sampled frame."""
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
    response = client.post(
        "/api/v1/inspections",
        files={"file": (filename, video_bytes, "video/mp4")},
    )
    assert response.status_code == 200, response.text
    job_id = response.json()["job_id"]
    detail = client.get(f"/api/v1/inspections/{job_id}").json()
    assert detail["status"] == "completed", detail
    return job_id


# ----------------------------------------------------------------- unit: validate


def test_validate_track_requires_at_least_two_samples():
    for samples in ([], None, [make_sample(0)]):
        with pytest.raises(GpsTrackError) as excinfo:
            validate_track(samples)
        assert excinfo.value.status_code == 422
        assert excinfo.value.code == "VALIDATION_ERROR"


def test_validate_track_normalizes_valid_samples():
    samples = [
        make_sample(0, 12.9, 77.6, 4.0),
        make_sample(1000, 12.95, 77.65, 5.5),
    ]
    normalized = validate_track(samples)

    assert normalized == [
        {"timestamp_ms": 0, "latitude": 12.9, "longitude": 77.6, "accuracy_m": 4.0},
        {"timestamp_ms": 1000, "latitude": 12.95, "longitude": 77.65, "accuracy_m": 5.5},
    ]
    # Input samples are not mutated.
    assert "id" not in samples[0]


@pytest.mark.parametrize(
    "samples",
    [
        [make_sample(100), make_sample(100)],
        [make_sample(200), make_sample(100)],
        [make_sample(-1), make_sample(100)],
        [make_sample(1.5), make_sample(100)],
        [make_sample("100"), make_sample(200)],
        [make_sample(True), make_sample(200)],
        [make_sample(float("nan")), make_sample(200)],
    ],
)
def test_validate_track_rejects_bad_timestamps(samples):
    with pytest.raises(GpsTrackError):
        validate_track(samples)


@pytest.mark.parametrize(
    "first,second",
    [
        (make_sample(0, latitude=90.5), make_sample(100)),
        (make_sample(0, latitude=-90.5), make_sample(100)),
        (make_sample(0, longitude=180.5), make_sample(100)),
        (make_sample(0, longitude=-180.5), make_sample(100)),
        (make_sample(0, latitude=float("inf")), make_sample(100)),
        (make_sample(0, accuracy_m=-0.1), make_sample(100)),
        (make_sample(0, accuracy_m=25.01), make_sample(100)),
        (make_sample(0), make_sample(100, accuracy_m=25.01)),
        (None, make_sample(100)),
        ("bad", make_sample(100)),
    ],
)
def test_validate_track_rejects_out_of_range_or_malformed_samples(first, second):
    with pytest.raises(GpsTrackError):
        validate_track([first, second])


def test_validate_track_accepts_boundary_coordinates_and_accuracy():
    normalized = validate_track(
        [
            make_sample(0, latitude=90.0, longitude=180.0, accuracy_m=25.0),
            make_sample(100, latitude=-90.0, longitude=-180.0, accuracy_m=0.0),
        ]
    )
    assert normalized[0]["accuracy_m"] == 25.0
    assert normalized[1]["accuracy_m"] == 0.0


def test_validate_track_rejects_track_starting_after_video_duration():
    samples = [make_sample(2000), make_sample(3000)]

    with pytest.raises(GpsTrackError) as excinfo:
        validate_track(samples, video_duration_ms=1000.0)
    assert "video" in excinfo.value.message.lower()

    # Exactly at the video end is allowed; unknown duration skips the check.
    assert len(validate_track(samples, video_duration_ms=2000.0)) == 2
    assert len(validate_track(samples, video_duration_ms=None)) == 2


# ------------------------------------------------------------------- unit: match


def test_match_detections_uses_nearest_sample_within_tolerance():
    track = [
        make_sample(1000, 10.0, 20.0, 5.0),
        make_sample(2000, 11.0, 21.0, 6.0),
        make_sample(3000, 12.0, 22.0, 7.0),
    ]

    results = match_detections(
        [make_detection(1200), make_detection(2600)], track
    )

    assert results[0] == {
        "latitude": 10.0,
        "longitude": 20.0,
        "gps_accuracy_m": 5.0,
        "location_status": LOCATION_MATCHED,
    }
    assert results[1] == {
        "latitude": 12.0,
        "longitude": 22.0,
        "gps_accuracy_m": 7.0,
        "location_status": LOCATION_MATCHED,
    }


def test_match_detections_tolerance_boundary_and_tie_goes_to_earlier_sample():
    # Equal distance (500 ms) -> earlier sample wins.
    close_track = [
        make_sample(1000, 10.0, 20.0, 5.0),
        make_sample(2000, 11.0, 21.0, 6.0),
    ]
    tied = match_detections([make_detection(1500)], close_track)[0]
    assert tied["location_status"] == LOCATION_MATCHED
    assert tied["latitude"] == 10.0

    # Default tolerance is 1000 ms: exactly on boundary matches, +1 ms does not.
    wide_track = [
        make_sample(0, 10.0, 20.0, 5.0),
        make_sample(5000, 11.0, 21.0, 6.0),
    ]
    boundary = match_detections(
        [make_detection(1000), make_detection(1001)], wide_track
    )
    assert boundary[0]["location_status"] == LOCATION_MATCHED
    assert boundary[1] == {
        "latitude": None,
        "longitude": None,
        "gps_accuracy_m": None,
        "location_status": LOCATION_UNAVAILABLE,
    }


def test_match_detections_never_matches_outside_track_timestamp_range():
    track = [
        make_sample(1000, 10.0, 20.0, 5.0),
        make_sample(2000, 11.0, 21.0, 6.0),
    ]
    detections = [
        make_detection(0),     # within 1000 ms of first, but before range start
        make_detection(999),
        make_detection(1000),
        make_detection(2000),
        make_detection(2001),
        make_detection(3000),  # within 1000 ms of last, but after range end
    ]
    results = match_detections(detections, track)

    statuses = [r["location_status"] for r in results]
    assert statuses == [
        LOCATION_UNAVAILABLE,
        LOCATION_UNAVAILABLE,
        LOCATION_MATCHED,
        LOCATION_MATCHED,
        LOCATION_UNAVAILABLE,
        LOCATION_UNAVAILABLE,
    ]


def test_match_detections_ignores_low_accuracy_samples():
    # Sample at 2000 has accuracy 30 (> 25 max) and must never be used.
    samples = [
        make_sample(1000, 10.0, 20.0, 5.0),
        make_sample(2000, 99.0, 99.0, 30.0),
        make_sample(3000, 12.0, 22.0, 4.0),
    ]

    # At 2000 ms the low-accuracy sample is ignored; nearest usable wins.
    matched = match_detections(
        [make_detection(2100)], samples, tolerance_ms=1000
    )[0]
    assert matched["location_status"] == LOCATION_MATCHED
    assert (matched["latitude"], matched["longitude"]) == (12.0, 22.0)
    assert matched["gps_accuracy_m"] == 4.0

    # With a tight tolerance no usable sample is close enough.
    unmatched = match_detections(
        [make_detection(2000)], samples, tolerance_ms=500
    )[0]
    assert unmatched["location_status"] == LOCATION_UNAVAILABLE
    assert unmatched["latitude"] is None and unmatched["longitude"] is None

    # A track containing only low-accuracy samples cannot match anything.
    only_low = [make_sample(1000, accuracy_m=30.0), make_sample(2000, accuracy_m=40.0)]
    results = match_detections([make_detection(1000), make_detection(1500)], only_low)
    assert all(r["location_status"] == LOCATION_UNAVAILABLE for r in results)


def test_match_detections_with_missing_samples_or_timestamps_is_unavailable():
    results = match_detections(
        [make_detection(1000), {"video_timestamp_ms": None}, {}], None
    )
    assert len(results) == 3
    assert all(r["location_status"] == LOCATION_UNAVAILABLE for r in results)
    assert all(r["latitude"] is None and r["longitude"] is None for r in results)
    assert match_detections([], [make_sample(0), make_sample(100)]) == []


# --------------------------------------------------------------- API integration


def test_detections_without_gps_are_unavailable_and_service_does_not_crash(
    client, predict_stub, sample_video_bytes
):
    job_id = upload_for_detections(client, predict_stub, sample_video_bytes)

    response = client.get(f"/api/v1/inspections/{job_id}/detections")
    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 5
    for detection in body["detections"]:
        assert detection["location_status"] == "unavailable"
        assert detection["latitude"] is None
        assert detection["longitude"] is None
        assert detection["gps_accuracy_m"] is None

    # Summary still works without a GPS track.
    assert client.get(f"/api/v1/inspections/{job_id}/summary").status_code == 200

    # Malformed / semantically empty GPS payloads return safe 422 JSON.
    missing = client.post(f"/api/v1/inspections/{job_id}/gps-track", json={})
    assert_error_shape(missing, 422, "VALIDATION_ERROR")
    empty = client.post(
        f"/api/v1/inspections/{job_id}/gps-track", json={"samples": []}
    )
    assert_error_shape(empty, 422, "VALIDATION_ERROR")


def test_gps_track_attaches_matches_within_tolerance_and_leaves_unmatched_null(
    client, predict_stub, sample_video_bytes
):
    job_id = upload_for_detections(client, predict_stub, sample_video_bytes)
    track = {
        "samples": [
            make_sample(0, 12.9, 77.6, 4.0),
            make_sample(5000, 13.0, 77.7, 5.0),
        ]
    }
    response = client.post(
        f"/api/v1/inspections/{job_id}/gps-track", json=track
    )
    assert response.status_code == 200, response.text
    assert response.json() == {
        "job_id": job_id,
        "samples_stored": 2,
        "total_detections": 5,
        "matched_detections": 5,
        "unmatched_detections": 0,
    }

    # Track is persisted in fallback storage.
    results_path = get_settings().output_dir / job_id / "results.json"
    stored = json.loads(results_path.read_text(encoding="utf-8"))
    assert stored["fallback"] is True
    assert [s["timestamp_ms"] for s in stored["gps_samples"]] == [0, 5000]

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    for detection in detections["detections"]:
        assert detection["location_status"] == "matched"
        assert detection["latitude"] == pytest.approx(12.9)
        assert detection["longitude"] == pytest.approx(77.6)
        assert detection["gps_accuracy_m"] == pytest.approx(4.0)


def test_gps_track_partial_matching_and_outside_range_with_longer_clip(
    client, predict_stub, video_factory
):
    video_path = video_factory("road_3s.mp4", frames=30, fps=10.0)
    job_id = upload_for_detections(
        client, predict_stub, video_path.read_bytes(), filename="road_3s.mp4"
    )

    # Sampled detections exist at 0, 200, ..., 2800 ms (15 total).
    track = {
        "samples": [
            make_sample(0, 28.6, 77.2, 3.0),
            make_sample(3000, 28.7, 77.3, 4.0),
        ]
    }
    response = client.post(
        f"/api/v1/inspections/{job_id}/gps-track", json=track
    )
    assert response.status_code == 200, response.text
    # 0..1000 match sample 0 (boundary at 1000); 1200..1800 unmatched;
    # 2000..2800 match sample 3000 (boundary at 2000).
    assert response.json() == {
        "job_id": job_id,
        "samples_stored": 2,
        "total_detections": 15,
        "matched_detections": 11,
        "unmatched_detections": 4,
    }

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    by_ts = {d["video_timestamp_ms"]: d for d in detections["detections"]}
    assert by_ts[0]["location_status"] == "matched"
    assert by_ts[1000]["location_status"] == "matched"
    assert by_ts[1200]["location_status"] == "unavailable"
    assert by_ts[1200]["latitude"] is None
    assert by_ts[1800]["location_status"] == "unavailable"
    assert by_ts[2000]["location_status"] == "matched"
    assert by_ts[2000]["latitude"] == pytest.approx(28.7)
    assert by_ts[2800]["location_status"] == "matched"


def test_gps_track_rejects_detection_matches_outside_track_range(
    client, predict_stub, video_factory
):
    video_path = video_factory("road_3s_range.mp4", frames=30, fps=10.0)
    job_id = upload_for_detections(
        client, predict_stub, video_path.read_bytes(), filename="road_3s.mp4"
    )

    track = {
        "samples": [
            make_sample(1200, 28.6, 77.2, 3.0),
            make_sample(1600, 28.7, 77.3, 4.0),
        ]
    }
    response = client.post(
        f"/api/v1/inspections/{job_id}/gps-track", json=track
    )
    assert response.status_code == 200, response.text
    body = response.json()
    # Detections at 1200, 1400, 1600 are inside the track range and matched.
    assert body["matched_detections"] == 3
    assert body["unmatched_detections"] == 12

    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    by_ts = {d["video_timestamp_ms"]: d for d in detections["detections"]}
    # 1000 ms is only 200 ms from the first sample but before track range start.
    assert by_ts[1000]["location_status"] == "unavailable"
    assert by_ts[1000]["latitude"] is None
    # 1800 ms is only 200 ms from the last sample but after track range end.
    assert by_ts[1800]["location_status"] == "unavailable"
    assert by_ts[1800]["latitude"] is None
    assert by_ts[1200]["location_status"] == "matched"
    assert by_ts[1600]["location_status"] == "matched"


def test_gps_track_starting_after_video_duration_is_rejected_and_not_stored(
    client, predict_stub, video_factory
):
    video_path = video_factory("road_3s_overlap.mp4", frames=30, fps=10.0)
    job_id = upload_for_detections(
        client, predict_stub, video_path.read_bytes(), filename="road_3s.mp4"
    )

    response = client.post(
        f"/api/v1/inspections/{job_id}/gps-track",
        json={"samples": [make_sample(5000), make_sample(6000)]},
    )
    assert_error_shape(response, 422, "VALIDATION_ERROR")

    stored = json.loads(
        (get_settings().output_dir / job_id / "results.json").read_text(
            encoding="utf-8"
        )
    )
    assert stored["gps_samples"] == []
    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert all(
        d["location_status"] == "unavailable" and d["latitude"] is None
        for d in detections["detections"]
    )


def test_gps_track_rejects_low_accuracy_whole_track_and_keeps_locations(
    client, predict_stub, sample_video_bytes
):
    job_id = upload_for_detections(client, predict_stub, sample_video_bytes)

    response = client.post(
        f"/api/v1/inspections/{job_id}/gps-track",
        json={"samples": [make_sample(0, accuracy_m=30.0), make_sample(1500, accuracy_m=5.0)]},
    )
    assert_error_shape(response, 422, "VALIDATION_ERROR")

    stored = json.loads(
        (get_settings().output_dir / job_id / "results.json").read_text(
            encoding="utf-8"
        )
    )
    assert stored["gps_samples"] == []
    detections = client.get(f"/api/v1/inspections/{job_id}/detections").json()
    assert all(
        d["location_status"] == "unavailable" and d["latitude"] is None
        for d in detections["detections"]
    )


def test_gps_track_unknown_job_is_404(client):
    payload = {"samples": [make_sample(0), make_sample(1000)]}

    missing = client.post(
        "/api/v1/inspections/00000000-0000-4000-8000-000000000000/gps-track",
        json=payload,
    )
    assert_error_shape(missing, 404, "JOB_NOT_FOUND")

    malformed_id = client.post(
        "/api/v1/inspections/not-a-uuid/gps-track", json=payload
    )
    assert_error_shape(malformed_id, 404, "JOB_NOT_FOUND")
