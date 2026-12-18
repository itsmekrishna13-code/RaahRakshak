"""Unit tests for detection deduplication across sampled frames."""

import pytest

from app.utils.deduplication import bbox_iou, deduplicate_detections


def make_detection(
    *,
    frame_index=0,
    timestamp_ms=0,
    class_code="D40",
    box=(0.0, 0.0, 10.0, 10.0),
    score=1.0,
    sample_index=None,
):
    detection = {
        "class_code": class_code,
        "frame_index": frame_index,
        "video_timestamp_ms": timestamp_ms,
        "bbox_x1": box[0],
        "bbox_y1": box[1],
        "bbox_x2": box[2],
        "bbox_y2": box[3],
        "score": score,
    }
    if sample_index is not None:
        detection["sample_index"] = sample_index
    return detection


def test_bbox_iou_identical_disjoint_and_partial():
    box = (0.0, 0.0, 10.0, 10.0)
    assert bbox_iou(box, box) == pytest.approx(1.0)
    assert bbox_iou(box, (20.0, 20.0, 30.0, 30.0)) == 0.0
    assert bbox_iou(box, (10.0, 0.0, 20.0, 10.0)) == 0.0
    # Inter 5x10=50, union 100+100-50=150 -> 1/3.
    assert bbox_iou(box, (5.0, 0.0, 15.0, 10.0)) == pytest.approx(1.0 / 3.0)
    # Degenerate boxes have no positive area.
    assert bbox_iou((0.0, 0.0, 0.0, 10.0), (0.0, 0.0, 10.0, 10.0)) == 0.0


def test_adjacent_frame_duplicates_do_not_increase_unique_count():
    detections = [
        make_detection(frame_index=0, timestamp_ms=0, score=0.5),
        make_detection(frame_index=1, timestamp_ms=200, score=1.5),
        make_detection(frame_index=2, timestamp_ms=400, score=1.0),
    ]
    original_scores = [d["score"] for d in detections]

    result = deduplicate_detections(detections)

    assert result["raw_count"] == 3
    assert result["unique_cluster_count"] == 1
    assert result["cluster_scores"] == {"cluster-1": 1.5}
    annotated = result["detections"]
    assert len(annotated) == 3
    assert {d["cluster_id"] for d in annotated} == {"cluster-1"}
    assert {d["cluster_score"] for d in annotated} == {1.5}
    # Input dictionaries are not mutated and output items are copies.
    assert "cluster_id" not in detections[0]
    assert [d["score"] for d in detections] == original_scores
    assert annotated[0] is not detections[0]


def test_gap_beyond_max_creates_new_cluster_and_gap_equal_is_merged():
    far_apart = [
        make_detection(frame_index=0, timestamp_ms=0),
        make_detection(frame_index=3, timestamp_ms=600),
    ]
    result = deduplicate_detections(far_apart)
    assert result["unique_cluster_count"] == 2
    assert [d["cluster_id"] for d in result["detections"]] == ["cluster-1", "cluster-2"]

    at_limit = [
        make_detection(frame_index=0, timestamp_ms=0),
        make_detection(frame_index=2, timestamp_ms=400),
    ]
    result = deduplicate_detections(at_limit)
    assert result["unique_cluster_count"] == 1


def test_sample_index_overrides_frame_index_for_gap_checks():
    detections = [
        make_detection(frame_index=0, timestamp_ms=0, sample_index=0),
        # Native frame indices differ by 1, but sampled positions differ by 3.
        make_detection(frame_index=1, timestamp_ms=100, sample_index=3),
    ]
    result = deduplicate_detections(detections)
    assert result["unique_cluster_count"] == 2


def test_different_class_same_box_stays_separate():
    detections = [
        make_detection(frame_index=0, timestamp_ms=0, class_code="D40"),
        make_detection(frame_index=0, timestamp_ms=0, class_code="D20"),
        make_detection(frame_index=1, timestamp_ms=200, class_code="D40"),
        make_detection(frame_index=1, timestamp_ms=200, class_code="D20"),
    ]
    result = deduplicate_detections(detections)

    assert result["unique_cluster_count"] == 2
    by_class = {}
    for det in result["detections"]:
        by_class.setdefault(det["class_code"], set()).add(det["cluster_id"])
    assert len(by_class["D40"]) == 1
    assert len(by_class["D20"]) == 1
    assert by_class["D40"] != by_class["D20"]


def test_low_iou_boxes_in_adjacent_frames_stay_separate():
    detections = [
        make_detection(frame_index=0, timestamp_ms=0, box=(0, 0, 10, 10)),
        make_detection(frame_index=1, timestamp_ms=200, box=(8, 0, 18, 10)),
    ]
    # IoU ~0.111 is below the default 0.3 threshold.
    result = deduplicate_detections(detections)
    assert result["unique_cluster_count"] == 2

    merged = deduplicate_detections(detections, iou_threshold=0.1)
    assert merged["unique_cluster_count"] == 1


def test_cluster_compares_against_most_recent_box_in_cluster():
    detections = [
        make_detection(frame_index=0, timestamp_ms=0, box=(0, 0, 10, 10)),
        # Overlaps first box at IoU 1/3 and becomes the cluster's last box.
        make_detection(frame_index=1, timestamp_ms=200, box=(5, 0, 15, 10)),
        # Overlaps the last box at IoU 1/3, but not the original box.
        make_detection(frame_index=2, timestamp_ms=400, box=(10, 0, 20, 10)),
        # Overlaps neither last box (10..20) enough -> new cluster.
        make_detection(frame_index=3, timestamp_ms=600, box=(25, 0, 35, 10)),
    ]
    result = deduplicate_detections(detections)

    assert result["unique_cluster_count"] == 2
    clusters = [d["cluster_id"] for d in result["detections"]]
    assert clusters == ["cluster-1", "cluster-1", "cluster-1", "cluster-2"]


def test_timestamps_are_processed_in_order_and_result_is_sorted():
    detections = [
        make_detection(frame_index=2, timestamp_ms=400),
        make_detection(frame_index=0, timestamp_ms=0),
        make_detection(frame_index=1, timestamp_ms=200),
    ]
    result = deduplicate_detections(detections)

    assert [d["video_timestamp_ms"] for d in result["detections"]] == [0, 200, 400]
    assert result["unique_cluster_count"] == 1
    assert result["raw_count"] == 3


def test_empty_detections_return_empty_result():
    result = deduplicate_detections([])
    assert result == {
        "detections": [],
        "raw_count": 0,
        "unique_cluster_count": 0,
        "cluster_scores": {},
    }
