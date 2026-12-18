"""Unit tests for provisional severity scoring, bands, and segments."""

import math

import pytest

from app.services.severity_service import (
    PRIORITY_HIGH,
    PRIORITY_LOW,
    PRIORITY_MEDIUM,
    bbox_area_ratio,
    detection_score,
    priority_band,
    segment_index,
    segment_scores,
)


def test_bbox_area_ratio_computes_fraction_and_handles_degenerate_boxes():
    assert bbox_area_ratio(0, 0, 50, 50, 100, 100) == pytest.approx(0.25)
    assert bbox_area_ratio(10, 10, 10, 50, 100, 100) == 0.0
    assert bbox_area_ratio(20, 0, 10, 10, 100, 100) == 0.0
    assert bbox_area_ratio(-10, -10, 0, 0, 100, 100) == pytest.approx(0.01)


@pytest.mark.parametrize("width,height", [(0, 100), (100, 0), (-1, 100), (100, -2)])
def test_bbox_area_ratio_rejects_invalid_frame_dimensions(width, height):
    with pytest.raises(ValueError):
        bbox_area_ratio(0, 0, 10, 10, width, height)


def test_detection_score_formula_uses_class_weight_confidence_and_area():
    # D40 weight 3.0, confidence 0.8, box area ratio 0.25 -> 3 * 0.8 * 1.25 = 3.0
    score = detection_score("D40", 0.8, 0, 0, 50, 50, 100, 100)
    assert score == pytest.approx(3.0)

    # D20 weight 2.0, confidence 0.5, full-frame box -> 2 * 0.5 * 2 = 2.0
    assert detection_score("D20", 0.5, 0, 0, 100, 100, 100, 100) == pytest.approx(2.0)

    # D00 and D10 weight 1.0, confidence 1.0, full-frame box -> 2.0
    assert detection_score("D00", 1.0, 0, 0, 100, 100, 100, 100) == pytest.approx(2.0)
    assert detection_score("D10", 1.0, 0, 0, 100, 100, 100, 100) == pytest.approx(2.0)

    # Custom heavier weight can push a full-frame confident box above HIGH.
    assert detection_score(
        "D40", 1.0, 0, 0, 100, 100, 100, 100, class_weights={"D40": 4.0}
    ) == pytest.approx(8.0)


def test_detection_score_unknown_class_is_safe_and_scores_zero():
    assert detection_score("UNKNOWN", 0.9, 0, 0, 50, 50, 100, 100) == 0.0
    assert detection_score("", 0.9, 0, 0, 50, 50, 100, 100) == 0.0


@pytest.mark.parametrize(
    "score,expected",
    [
        (7.0, PRIORITY_HIGH),
        (7.0001, PRIORITY_HIGH),
        (8.5, PRIORITY_HIGH),
        (6.9999, PRIORITY_MEDIUM),
        (3.5, PRIORITY_MEDIUM),
        (3.5001, PRIORITY_MEDIUM),
        (3.4999, PRIORITY_LOW),
        (0.0, PRIORITY_LOW),
        (-1.0, PRIORITY_LOW),
    ],
)
def test_priority_band_boundaries_at_3_5_and_7_0(score, expected):
    assert priority_band(score) == expected


def test_priority_band_supports_explicit_temporary_thresholds():
    assert priority_band(7.0) == PRIORITY_HIGH
    assert priority_band(6.99) == PRIORITY_MEDIUM
    assert priority_band(3.5) == PRIORITY_MEDIUM
    assert priority_band(3.49) == PRIORITY_LOW

    assert priority_band(5.0, high_threshold=5.0, medium_threshold=2.5) == PRIORITY_HIGH
    assert priority_band(2.5, high_threshold=5.0, medium_threshold=2.5) == PRIORITY_MEDIUM
    assert priority_band(2.4, high_threshold=5.0, medium_threshold=2.5) == PRIORITY_LOW


@pytest.mark.parametrize(
    "timestamp_ms,expected_segment",
    [(0, 0), (9999, 0), (10000, 1), (19999, 1), (20000, 2), (25000, 2)],
)
def test_segment_index_uses_fixed_ten_second_windows(timestamp_ms, expected_segment):
    assert segment_index(timestamp_ms) == expected_segment


def test_segment_index_custom_window_and_invalid_window():
    assert segment_index(5000, window_s=5.0) == 1
    assert segment_index(4999, window_s=5.0) == 0
    with pytest.raises(ValueError):
        segment_index(1000, window_s=0)
    with pytest.raises(ValueError):
        segment_index(1000, window_s=-5)


def test_segment_scores_sum_unique_cluster_max_scores_only():
    detections = [
        {"cluster_id": "a", "video_timestamp_ms": 1500, "score": 2.0},
        {"cluster_id": "b", "video_timestamp_ms": 1200, "score": 1.5},
        # Same cluster "a" again: earliest timestamp stays 500, max score is 3.0.
        {"cluster_id": "a", "video_timestamp_ms": 500, "score": 3.0},
        # Cluster "c" spans into another segment; counts once in its earliest segment.
        {"cluster_id": "c", "video_timestamp_ms": 12000, "score": 4.0},
        {"cluster_id": "c", "video_timestamp_ms": 25000, "score": 1.0},
    ]
    scores = segment_scores(detections)

    assert scores == pytest.approx({0: 4.5, 1: 4.0})


def test_segment_scores_treats_unclustered_detections_as_unique():
    detections = [
        {"video_timestamp_ms": 1000, "score": 1.0},
        {"video_timestamp_ms": 2000, "score": 2.0},
    ]
    assert segment_scores(detections) == pytest.approx({0: 3.0})


def test_segment_scores_empty_and_custom_window():
    assert segment_scores([]) == {}
    detections = [
        {"cluster_id": "x", "video_timestamp_ms": 5000, "score": 2.5},
        {"cluster_id": "y", "video_timestamp_ms": 10000, "score": 1.0},
    ]
    scores = segment_scores(detections, window_s=5.0)
    assert scores == pytest.approx({1: 2.5, 2: 1.0})
    assert math.isfinite(scores[1])
