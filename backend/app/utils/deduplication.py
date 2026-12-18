"""Detection deduplication across sampled frames (pure logic, no I/O).

Detections are processed in timestamp order. A detection joins an existing
cluster when all of the following hold:
  * same class_code
  * IoU with that cluster's last box >= DEDUP_IOU
  * sample-frame gap from the cluster's last detection <= DEDUP_MAX_GAP_FRAMES

A cluster's score is the MAX of its detections' scores, never the sum.
"""

from typing import Any, Mapping, Optional

from app.config import get_settings


def bbox_iou(box_a: tuple[float, float, float, float], box_b: tuple[float, float, float, float]) -> float:
    """Return intersection-over-union for two (x1, y1, x2, y2) boxes."""
    ax1, ay1, ax2, ay2 = (float(v) for v in box_a)
    bx1, by1, bx2, by2 = (float(v) for v in box_b)

    inter_x1 = max(ax1, bx1)
    inter_y1 = max(ay1, by1)
    inter_x2 = min(ax2, bx2)
    inter_y2 = min(ay2, by2)
    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter_area = inter_w * inter_h

    area_a = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1)
    area_b = max(0.0, bx2 - bx1) * max(0.0, by2 - by1)
    union = area_a + area_b - inter_area
    if union <= 0.0:
        return 0.0
    return inter_area / union


def _bbox(detection: Mapping[str, Any]) -> tuple[float, float, float, float]:
    return (
        float(detection["bbox_x1"]),
        float(detection["bbox_y1"]),
        float(detection["bbox_x2"]),
        float(detection["bbox_y2"]),
    )


def _frame_position(detection: Mapping[str, Any]) -> int:
    """Return the sampled-frame position for gap checks.

    Phase 5 attaches ``sample_index`` (0-based ordinal among sampled frames).
    When absent, ``frame_index`` is used directly and treated as the sampled
    frame index, which keeps hand-made inputs deterministic.
    """
    if detection.get("sample_index") is not None:
        return int(detection["sample_index"])
    return int(detection["frame_index"])


def _score(detection: Mapping[str, Any]) -> float:
    return float(detection.get("score", 0.0) or 0.0)


def deduplicate_detections(
    detections: list[dict],
    iou_threshold: Optional[float] = None,
    max_gap_frames: Optional[int] = None,
) -> dict:
    """Cluster detections and return annotated copies with counts.

    Input detections need: class_code, frame_index, video_timestamp_ms,
    bbox_x1, bbox_y1, bbox_x2, bbox_y2, score. They may also include
    sample_index, used as the sampled-frame position when present.

    Returns a dict with:
      detections: new list in sorted time order, each with cluster_id and
                  cluster_score added (input dicts are not mutated)
      raw_count: number of input detections
      unique_cluster_count: number of distinct clusters
      cluster_scores: mapping of cluster_id to its MAX detection score
    """
    settings = get_settings()
    iou_min = settings.DEDUP_IOU if iou_threshold is None else float(iou_threshold)
    max_gap = (
        settings.DEDUP_MAX_GAP_FRAMES
        if max_gap_frames is None
        else int(max_gap_frames)
    )

    indexed = list(enumerate(detections or []))
    indexed.sort(
        key=lambda pair: (
            int(pair[1].get("video_timestamp_ms", 0) or 0),
            _frame_position(pair[1]),
            pair[0],
        )
    )

    clusters: list[dict] = []
    assignment: dict[int, dict] = {}

    for original_index, detection in indexed:
        class_code = detection.get("class_code")
        box = _bbox(detection)
        position = _frame_position(detection)
        score = _score(detection)

        best_cluster = None
        best_iou = -1.0
        for cluster in clusters:
            if cluster["class_code"] != class_code:
                continue
            gap = position - cluster["last_position"]
            if gap < 0 or gap > max_gap:
                continue
            iou = bbox_iou(box, cluster["last_box"])
            # Selection is deterministic: highest IoU, earliest cluster on tie.
            if iou >= iou_min and iou > best_iou:
                best_cluster = cluster
                best_iou = iou

        if best_cluster is None:
            cluster_id = f"cluster-{len(clusters) + 1}"
            cluster = {
                "cluster_id": cluster_id,
                "class_code": class_code,
                "last_box": box,
                "last_position": position,
                "max_score": score,
            }
            clusters.append(cluster)
        else:
            cluster = best_cluster
            cluster["last_box"] = box
            cluster["last_position"] = position
            cluster["max_score"] = max(cluster["max_score"], score)
        assignment[original_index] = cluster

    annotated: list[dict] = []
    for original_index, detection in indexed:
        cluster = assignment[original_index]
        copy = dict(detection)
        copy["cluster_id"] = cluster["cluster_id"]
        copy["cluster_score"] = cluster["max_score"]
        annotated.append(copy)

    cluster_scores = {
        cluster["cluster_id"]: float(cluster["max_score"]) for cluster in clusters
    }
    return {
        "detections": annotated,
        "raw_count": len(detections or []),
        "unique_cluster_count": len(clusters),
        "cluster_scores": cluster_scores,
    }
