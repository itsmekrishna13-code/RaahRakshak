"""Portal routes serving RAAHRAKSHAK dashboard, inspections, map, analytics, reports, settings, and sample media."""

import csv
import io
import json
import logging
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response

from app.config import BASE_DIR
from app.models.database import get_supabase_client

logger = logging.getLogger("ps08.portal")
router = APIRouter()

_PORTAL_TABLE = "portal_inspections"
_PORTAL_COLS = (
    "id",
    "created_at",
    "location_name",
    "corridor",
    "city",
    "state",
    "latitude",
    "longitude",
    "media_type",
    "source_filename",
    "original_url",
    "annotated_url",
    "annotated_video_url",
    "primary_category",
    "severity",
    "confidence",
    "total_detections",
    "category_breakdown",
    "severity_breakdown",
    "detections",
    "review_status",
    "notes",
    "inspector",
)

_DATA_FILE = BASE_DIR / "data" / "inspections.json"
_MEDIA_ROOT = BASE_DIR / "media"
_STORE_LOCK = threading.Lock()
_CACHE_TTL_S = 15.0
_cached_inspections: Optional[list[dict[str, Any]]] = None
_cached_at: float = 0.0
_SEVERITY_RANK = {"Low": 1, "Medium": 2, "High": 3, "Critical": 4}


def _default_store() -> dict[str, Any]:
    return {
        "inspections": [],
        "notifications": [],
        "settings": {
            "default_confidence_threshold": 0.45,
            "auto_save_inspections": False,
            "default_map_layer": "markers",
            "table_density": "comfortable",
            "theme_high_contrast_grid": false_bool(),
            "reduce_motion": false_bool(),
            "notify_critical_alerts": True,
            "notify_sound_enabled": False,
            "confidence_alert_cutoff": 0.7,
            "app_version": "1.0.0",
        },
        "samples": [],
        "last_sync": None,
    }


def false_bool() -> bool:
    return False


def _invalidate_cache() -> None:
    global _cached_inspections, _cached_at
    with _STORE_LOCK:
        _cached_inspections = None
        _cached_at = 0.0


def _load_store(*, force_refresh: bool = False) -> dict[str, Any]:
    global _cached_inspections, _cached_at
    with _STORE_LOCK:
        if not _DATA_FILE.is_file():
            base = _default_store()
        else:
            try:
                raw = json.loads(_DATA_FILE.read_text(encoding="utf-8"))
                base = raw if isinstance(raw, dict) else _default_store()
            except Exception:
                base = _default_store()
        now = time.monotonic()
        if (
            not force_refresh
            and _cached_inspections is not None
            and (now - _cached_at) < _CACHE_TTL_S
        ):
            base["inspections"] = list(_cached_inspections)
            return base

    sb = get_supabase_client()
    if sb is not None:
        try:
            res = (
                sb.table(_PORTAL_TABLE)
                .select("*")
                .order("created_at", desc=True)
                .execute()
            )
            if isinstance(res.data, list):
                base["inspections"] = res.data
                with _STORE_LOCK:
                    _cached_inspections = list(res.data)
                    _cached_at = time.monotonic()
        except Exception as exc:
            logger.warning("Supabase portal_inspections read fallback (%s).", type(exc).__name__)
    else:
        with _STORE_LOCK:
            _cached_inspections = list(base.get("inspections") or [])
            _cached_at = time.monotonic()
    return base


def _sb_upsert_inspection(record: dict[str, Any]) -> None:
    _invalidate_cache()
    sb = get_supabase_client()
    if sb is None:
        return
    try:
        row = {k: record.get(k) for k in _PORTAL_COLS}
        sb.table(_PORTAL_TABLE).upsert(row, on_conflict="id").execute()
    except Exception as exc:
        logger.warning("Supabase portal_inspections upsert failed (%s).", type(exc).__name__)


def _sb_delete_inspection(inspection_id: str) -> None:
    _invalidate_cache()
    sb = get_supabase_client()
    if sb is None:
        return
    try:
        sb.table(_PORTAL_TABLE).delete().eq("id", inspection_id).execute()
    except Exception as exc:
        logger.warning("Supabase portal_inspections delete failed (%s).", type(exc).__name__)


def _save_store(store: dict[str, Any]) -> None:
    with _STORE_LOCK:
        _DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        store["last_sync"] = datetime.now(timezone.utc).isoformat()
        _DATA_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")


def portal_summary_meta() -> tuple[int, Optional[str]]:
    """Fast health metadata read using cached/local counts so /api/health never blocks."""
    with _STORE_LOCK:
        cached_count = len(_cached_inspections) if _cached_inspections is not None else None
        last_sync: Optional[str] = None
        if _DATA_FILE.is_file():
            try:
                raw = json.loads(_DATA_FILE.read_text(encoding="utf-8"))
                last_sync = raw.get("last_sync")
                if cached_count is None:
                    cached_count = len(raw.get("inspections") or [])
            except Exception:
                pass
    return cached_count or 0, last_sync


def _extract_corridors(inspections: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_key: dict[tuple[str, str], dict[str, Any]] = {}
    for item in inspections:
        loc = str(item.get("location_name") or "").strip()
        corridor = str(item.get("corridor") or "").strip()
        if not loc:
            continue
        key = (loc, corridor)
        if key not in by_key:
            by_key[key] = {
                "location_name": loc,
                "corridor": corridor,
                "city": str(item.get("city") or "Unspecified"),
                "state": str(item.get("state") or "Unspecified"),
                "lat": float(item.get("latitude") or 28.4595),
                "lng": float(item.get("longitude") or 77.0266),
                "roads_count": 1,
            }
        else:
            by_key[key]["roads_count"] += 1
    return list(by_key.values())


def _filter_inspections(
    inspections: list[dict[str, Any]],
    *,
    search: Optional[str] = None,
    severity: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    media_type: Optional[str] = None,
    location: Optional[str] = None,
    date_range: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    cutoff_start: Optional[datetime] = None
    cutoff_end: Optional[datetime] = None

    if date_range in ("7d", "30d", "90d"):
        days = int(date_range[:-1])
        cutoff_start = now - timedelta(days=days)
    elif start_date:
        try:
            cutoff_start = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
            if cutoff_start.tzinfo is None:
                cutoff_start = cutoff_start.replace(tzinfo=timezone.utc)
        except ValueError:
            cutoff_start = None
    if end_date:
        try:
            cutoff_end = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
            if cutoff_end.tzinfo is None:
                cutoff_end = cutoff_end.replace(tzinfo=timezone.utc)
            cutoff_end = cutoff_end + timedelta(days=1)
        except ValueError:
            cutoff_end = None

    q = (search or "").strip().lower()
    loc_q = (location or "").strip().lower()
    result: list[dict[str, Any]] = []

    for item in inspections:
        if severity and severity != "All" and str(item.get("severity")) != severity:
            continue
        if status and status != "All" and str(item.get("review_status")) != status:
            continue
        if media_type and media_type != "All" and str(item.get("media_type")) != media_type:
            continue
        if category and category != "All":
            breakdown = item.get("category_breakdown") or {}
            primary = str(item.get("primary_category") or "")
            if category != primary and category not in breakdown:
                continue
        if loc_q and loc_q != "all":
            hay = " ".join(
                str(item.get(k) or "")
                for k in ("location_name", "corridor", "city", "state")
            ).lower()
            if loc_q not in hay:
                continue
        if q:
            hay = " ".join(
                str(item.get(k) or "")
                for k in (
                    "id",
                    "location_name",
                    "corridor",
                    "city",
                    "state",
                    "primary_category",
                    "severity",
                    "source_filename",
                    "review_status",
                )
            ).lower()
            if q not in hay:
                continue
        if cutoff_start or cutoff_end:
            try:
                created = datetime.fromisoformat(
                    str(item.get("created_at") or "").replace("Z", "+00:00")
                )
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                if cutoff_start and created < cutoff_start:
                    continue
                if cutoff_end and created > cutoff_end:
                    continue
            except ValueError:
                pass
        result.append(item)
    return result


@router.get("/api/dashboard")
def get_dashboard() -> dict[str, Any]:
    store = _load_store()
    inspections: list[dict[str, Any]] = list(store.get("inspections") or [])
    sorted_items = sorted(
        inspections, key=lambda x: str(x.get("created_at") or ""), reverse=True
    )

    total_damages = sum(int(i.get("total_detections") or 0) for i in inspections)
    critical_issues = sum(1 for i in inspections if i.get("severity") == "Critical")
    pending_count = sum(
        1 for i in inspections if i.get("review_status") == "Pending Review"
    )
    corridors = {
        str(i.get("location_name") or i.get("id")) for i in inspections
    }

    category_counts: dict[str, int] = {}
    sev_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    for item in inspections:
        sev = str(item.get("severity") or "Low")
        if sev in sev_counts:
            sev_counts[sev] += 1
        breakdown = item.get("category_breakdown") or {}
        if breakdown:
            for k, v in breakdown.items():
                category_counts[k] = category_counts.get(k, 0) + int(v or 0)
        elif int(item.get("total_detections") or 0) > 0:
            cat = str(item.get("primary_category") or "Other")
            category_counts[cat] = category_counts.get(cat, 0) + int(
                item.get("total_detections") or 0
            )

    recent_detections = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "primary_category": item["primary_category"],
            "severity": item["severity"],
            "confidence": float(item.get("confidence") or 0.0),
            "total_detections": int(item.get("total_detections") or 0),
            "media_type": item.get("media_type") or "image",
            "annotated_url": item.get("annotated_url") or "",
            "created_at": item["created_at"],
        }
        for item in sorted_items[:6]
    ]

    critical_alerts = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": int(item.get("total_detections") or 0),
            "created_at": item["created_at"],
            "review_status": item.get("review_status") or "Pending Review",
        }
        for item in sorted_items
        if item.get("severity") in ("Critical", "High")
    ][:8]

    recent_activity = [
        {
            "id": f"ACT-{idx}",
            "action": f"{item.get('review_status', 'Logged')} — {item.get('primary_category', 'Inspection')}",
            "location_name": item["location_name"],
            "inspector": item.get("inspector") or "Command Operator",
            "severity": item["severity"],
            "timestamp": item["created_at"],
        }
        for idx, item in enumerate(sorted_items[:8], start=1)
    ]

    map_markers = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "city": item.get("city") or "",
            "state": item.get("state") or "",
            "latitude": float(item.get("latitude") or 28.4595),
            "longitude": float(item.get("longitude") or 77.0266),
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": int(item.get("total_detections") or 0),
            "confidence": float(item.get("confidence") or 0.0),
            "review_status": item.get("review_status") or "Pending Review",
            "media_type": item.get("media_type") or "image",
            "annotated_url": item.get("annotated_url") or "",
            "created_at": item["created_at"],
        }
        for item in sorted_items
    ]

    return {
        "kpis": {
            "roads_inspected": max(len(inspections), len(corridors)),
            "damages_detected": total_damages,
            "critical_issues": critical_issues,
            "pending_inspections": pending_count,
        },
        "recent_detections": recent_detections,
        "critical_alerts": critical_alerts,
        "category_distribution": [
            {"category": k, "count": v}
            for k, v in sorted(category_counts.items(), key=lambda kv: -kv[1])
        ],
        "severity_distribution": [
            {"severity": sev, "count": sev_counts[sev]}
            for sev in ("Critical", "High", "Medium", "Low")
        ],
        "recent_activity": recent_activity,
        "map_markers": map_markers,
        "last_sync": store.get("last_sync"),
    }


@router.get("/api/inspections")
def list_inspections(
    search: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    media_type: Optional[str] = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
) -> dict[str, Any]:
    store = _load_store()
    filtered = _filter_inspections(
        list(store.get("inspections") or []),
        search=search,
        severity=severity,
        category=category,
        status=status,
        media_type=media_type,
    )

    reverse = sort_dir.lower() != "asc"

    def _sort_key(item: dict[str, Any]) -> Any:
        if sort_by == "severity":
            return _SEVERITY_RANK.get(str(item.get("severity")), 0)
        if sort_by in ("confidence", "total_detections"):
            return float(item.get(sort_by) or 0)
        return str(item.get(sort_by) or item.get("created_at") or "")

    filtered.sort(key=_sort_key, reverse=reverse)
    total = len(filtered)
    total_pages = max(1, (total + page_size - 1) // page_size)
    offset = (page - 1) * page_size
    items = filtered[offset : offset + page_size]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def _persist_image_to_supabase(inspection_id: str, suffix: str, url: str) -> str:
    """Upload a locally saved /media/ai/ or /media/uploads/ image to public Supabase Storage."""
    if not url or url.startswith("http://") or url.startswith("https://"):
        return url
    sb = get_supabase_client()
    if sb is None:
        return url
    try:
        from PIL import Image
        from app.config import get_settings

        filename = Path(url).name
        src: Optional[Path] = None
        if url.startswith("/media/ai/"):
            cand = (get_settings().output_dir / "ai" / filename)
            if cand.is_file():
                src = cand
        elif url.startswith("/media/uploads/"):
            cand = (_MEDIA_ROOT / "uploads" / filename)
            if cand.is_file():
                src = cand
        if src is None:
            return url

        img = Image.open(src).convert("RGB")
        if img.width > 960:
            nh = int(round(img.height * (960.0 / img.width)))
            img = img.resize((960, nh), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=82, optimize=True)
        obj_path = f"{inspection_id}_{suffix}.jpg"
        sb.storage.from_("road-media").upload(
            path=obj_path,
            file=buf.getvalue(),
            file_options={"content-type": "image/jpeg", "upsert": "true"},
        )
        settings = get_settings()
        return f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/public/road-media/{obj_path}"
    except Exception as exc:
        logger.warning("Supabase road-media upload skipped (%s).", type(exc).__name__)
        return url


def _persist_video_to_supabase(inspection_id: str, url: Optional[str]) -> Optional[str]:
    """Upload a locally saved /media/ai/*.mp4 video (<= 25 MB) to public Supabase Storage."""
    if not url or url.startswith("http://") or url.startswith("https://"):
        return url
    sb = get_supabase_client()
    if sb is None:
        return url
    try:
        from app.config import get_settings

        filename = Path(url).name
        if not url.startswith("/media/ai/") or not filename.lower().endswith(".mp4"):
            return url
        src = get_settings().output_dir / "ai" / filename
        if not src.is_file() or src.stat().st_size > 25 * 1024 * 1024:
            return url
        obj_path = f"{inspection_id}_video.mp4"
        sb.storage.from_("road-media").upload(
            path=obj_path,
            file=src.read_bytes(),
            file_options={"content-type": "video/mp4", "upsert": "true"},
        )
        settings = get_settings()
        return f"{settings.SUPABASE_URL.rstrip('/')}/storage/v1/object/public/road-media/{obj_path}"
    except Exception as exc:
        logger.warning("Supabase road-media video upload skipped (%s).", type(exc).__name__)
        return url


@router.post("/api/inspections")
async def save_inspection(request: Request) -> dict[str, Any]:
    payload = await request.json()
    store = _load_store()
    inspections: list[dict[str, Any]] = list(store.get("inspections") or [])

    detections = list(payload.get("detections") or [])
    category_breakdown: dict[str, int] = dict(payload.get("category_breakdown") or {})
    if category_breakdown:
        primary_category = max(category_breakdown.items(), key=lambda kv: kv[1])[0]
    elif detections:
        primary_category = str(detections[0].get("label") or "Road Defect")
    else:
        primary_category = "No Defect"

    top_conf = max(
        (float(d.get("confidence") or 0.0) for d in detections),
        default=0.0,
    )
    loc = payload.get("location") or {}
    new_id = f"INSP-{uuid.uuid4().hex[:6].upper()}"
    record = {
        "id": new_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "location_name": str(loc.get("location_name") or "Uploaded Corridor Inspection"),
        "corridor": str(loc.get("corridor") or "Field Upload"),
        "city": str(loc.get("city") or "Unspecified"),
        "state": str(loc.get("state") or "India"),
        "latitude": float(loc.get("latitude") or 28.4595),
        "longitude": float(loc.get("longitude") or 77.0266),
        "media_type": str(payload.get("media_type") or "image"),
        "source_filename": str(payload.get("filename") or "upload"),
        "original_url": _persist_image_to_supabase(new_id, "orig", str(payload.get("original_url") or "")),
        "annotated_url": _persist_image_to_supabase(new_id, "ann", str(payload.get("annotated_url") or "")),
        "annotated_video_url": _persist_video_to_supabase(new_id, payload.get("annotated_video_url")),
        "primary_category": primary_category,
        "severity": str(payload.get("highest_severity") or "Low"),
        "confidence": round(top_conf, 4),
        "total_detections": int(payload.get("total_detections") or len(detections)),
        "category_breakdown": category_breakdown,
        "severity_breakdown": dict(
            payload.get("severity_breakdown")
            or {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
        ),
        "detections": detections,
        "review_status": "Pending Review",
        "notes": str(payload.get("notes") or f"Saved from AI Detection Studio ({payload.get('filename', 'upload')})."),
        "inspector": str(payload.get("inspector") or "Command Operator"),
    }
    inspections.insert(0, record)
    store["inspections"] = inspections
    _sb_upsert_inspection(record)
    _save_store(store)
    return record


@router.get("/api/inspections/{inspection_id}")
def get_inspection(inspection_id: str) -> dict[str, Any]:
    store = _load_store()
    for item in store.get("inspections") or []:
        if item.get("id") == inspection_id:
            return item
    raise HTTPException(status_code=404, detail="Inspection record not found.")


@router.patch("/api/inspections/{inspection_id}")
async def update_inspection(inspection_id: str, request: Request) -> dict[str, Any]:
    patch = await request.json()
    store = _load_store()
    inspections = list(store.get("inspections") or [])
    for idx, item in enumerate(inspections):
        if item.get("id") == inspection_id:
            updated = dict(item)
            if "review_status" in patch and patch["review_status"]:
                updated["review_status"] = str(patch["review_status"])
            if "notes" in patch and patch["notes"] is not None:
                updated["notes"] = str(patch["notes"])
            inspections[idx] = updated
            store["inspections"] = inspections
            _sb_upsert_inspection(updated)
            _save_store(store)
            return updated
    raise HTTPException(status_code=404, detail="Inspection record not found.")


@router.delete("/api/inspections/{inspection_id}")
def delete_inspection(inspection_id: str) -> dict[str, str]:
    store = _load_store()
    inspections = list(store.get("inspections") or [])
    remaining = [i for i in inspections if i.get("id") != inspection_id]
    if len(remaining) == len(inspections):
        raise HTTPException(status_code=404, detail="Inspection record not found.")
    store["inspections"] = remaining
    _sb_delete_inspection(inspection_id)
    _save_store(store)
    return {"deleted": inspection_id}


@router.get("/api/map/markers")
def get_map_markers(
    search: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    store = _load_store()
    all_items = list(store.get("inspections") or [])
    filtered = _filter_inspections(
        all_items, search=search, severity=severity, category=category, status=status
    )
    markers = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "city": item.get("city") or "",
            "state": item.get("state") or "",
            "latitude": float(item.get("latitude") or 28.4595),
            "longitude": float(item.get("longitude") or 77.0266),
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": int(item.get("total_detections") or 0),
            "confidence": float(item.get("confidence") or 0.0),
            "review_status": item.get("review_status") or "Pending Review",
            "media_type": item.get("media_type") or "image",
            "annotated_url": item.get("annotated_url") or "",
            "created_at": item["created_at"],
        }
        for item in filtered
    ]
    return {
        "markers": markers,
        "total": len(markers),
        "corridors": _extract_corridors(all_items),
    }


@router.get("/api/analytics")
def get_analytics(
    date_range: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    location: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    store = _load_store()
    items = _filter_inspections(
        list(store.get("inspections") or []),
        date_range=date_range,
        start_date=start_date,
        end_date=end_date,
        category=category,
        severity=severity,
        location=location,
        status=status,
    )

    total_inspections = len(items)
    total_detections = sum(int(i.get("total_detections") or 0) for i in items)
    critical_count = sum(1 for i in items if i.get("severity") == "Critical")
    confs = [float(i.get("confidence") or 0.0) for i in items if float(i.get("confidence") or 0.0) > 0]
    avg_conf = round(sum(confs) / len(confs), 4) if confs else 0.0

    by_date: dict[str, dict[str, Any]] = {}
    by_category: dict[str, int] = {}
    sev_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    by_location: dict[tuple[str, str], dict[str, Any]] = {}
    by_city: dict[tuple[str, str], dict[str, Any]] = {}

    for item in items:
        date_key = str(item.get("created_at") or "")[:10] or "Unknown"
        bucket = by_date.setdefault(
            date_key, {"date": date_key, "detections": 0, "critical": 0, "inspections": 0}
        )
        bucket["inspections"] += 1
        bucket["detections"] += int(item.get("total_detections") or 0)
        if item.get("severity") == "Critical":
            bucket["critical"] += 1

        sev = str(item.get("severity") or "Low")
        if sev in sev_counts:
            sev_counts[sev] += 1

        breakdown = item.get("category_breakdown") or {}
        if breakdown:
            for k, v in breakdown.items():
                by_category[k] = by_category.get(k, 0) + int(v or 0)
        elif int(item.get("total_detections") or 0) > 0:
            cat = str(item.get("primary_category") or "Other")
            by_category[cat] = by_category.get(cat, 0) + int(item.get("total_detections") or 0)

        loc_name = str(item.get("location_name") or "Unknown")
        city = str(item.get("city") or "Unspecified")
        state = str(item.get("state") or "India")
        loc_entry = by_location.setdefault(
            (loc_name, city),
            {"location": loc_name, "city": city, "detections": 0, "inspections": 0, "critical": 0},
        )
        loc_entry["inspections"] += 1
        loc_entry["detections"] += int(item.get("total_detections") or 0)
        if sev == "Critical":
            loc_entry["critical"] += 1

        city_entry = by_city.setdefault(
            (city, state),
            {"city": city, "state": state, "detections": 0, "inspections": 0},
        )
        city_entry["inspections"] += 1
        city_entry["detections"] += int(item.get("total_detections") or 0)

    denom = max(1, total_inspections)
    return {
        "summary": {
            "total_inspections": total_inspections,
            "total_detections": total_detections,
            "critical_count": critical_count,
            "avg_confidence": avg_conf,
        },
        "trends_over_time": [by_date[k] for k in sorted(by_date.keys())],
        "category_distribution": [
            {"category": k, "count": v}
            for k, v in sorted(by_category.items(), key=lambda kv: -kv[1])
        ],
        "severity_distribution": [
            {
                "severity": s,
                "count": sev_counts[s],
                "percentage": round(sev_counts[s] / denom * 100.0, 1),
            }
            for s in ("Critical", "High", "Medium", "Low")
        ],
        "top_locations": sorted(
            by_location.values(), key=lambda x: (-x["detections"], -x["critical"])
        )[:8],
        "geographic_concentration": sorted(
            by_city.values(), key=lambda x: -x["detections"]
        ),
    }


@router.get("/api/reports/export")
def export_reports_csv(
    search: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> Response:
    store = _load_store()
    items = _filter_inspections(
        list(store.get("inspections") or []),
        search=search,
        severity=severity,
        category=category,
        status=status,
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "ID",
            "Date",
            "Location",
            "Corridor",
            "City",
            "Media Type",
            "Primary Category",
            "Severity",
            "Confidence",
            "Detections",
            "Review Status",
        ]
    )
    for item in items:
        writer.writerow(
            [
                item.get("id", ""),
                item.get("created_at", ""),
                item.get("location_name", ""),
                item.get("corridor", ""),
                item.get("city", ""),
                item.get("media_type", ""),
                item.get("primary_category", ""),
                item.get("severity", ""),
                item.get("confidence", 0.0),
                item.get("total_detections", 0),
                item.get("review_status", ""),
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="raahrakshak-reports.csv"'},
    )


@router.get("/api/notifications")
def get_notifications() -> dict[str, Any]:
    store = _load_store()
    items = list(store.get("notifications") or [])
    unread = sum(1 for n in items if not n.get("read"))
    return {"items": items, "unread_count": unread}


@router.patch("/api/notifications/{notif_id}/read")
def mark_notification_read(notif_id: str) -> dict[str, Any]:
    store = _load_store()
    items = list(store.get("notifications") or [])
    for idx, item in enumerate(items):
        if item.get("id") == notif_id:
            items[idx] = {**item, "read": True}
            store["notifications"] = items
            _save_store(store)
            return items[idx]
    raise HTTPException(status_code=404, detail="Notification not found.")


@router.post("/api/notifications/read-all")
def mark_all_notifications_read() -> dict[str, Any]:
    store = _load_store()
    items = [{**item, "read": True} for item in (store.get("notifications") or [])]
    store["notifications"] = items
    _save_store(store)
    return {"items": items, "unread_count": 0}


@router.get("/api/settings")
def get_portal_settings() -> dict[str, Any]:
    store = _load_store()
    return dict(store.get("settings") or _default_store()["settings"])


@router.patch("/api/settings")
async def update_portal_settings(request: Request) -> dict[str, Any]:
    patch = await request.json()
    store = _load_store()
    current = dict(store.get("settings") or _default_store()["settings"])
    for key in list(current.keys()):
        if key in patch and patch[key] is not None:
            current[key] = patch[key]
    store["settings"] = current
    _save_store(store)
    return current


@router.get("/api/samples")
def get_samples() -> dict[str, Any]:
    store = _load_store()
    return {
        "samples": list(store.get("samples") or []),
        "corridors": _extract_corridors(list(store.get("inspections") or [])),
    }


def _resolve_portal_media(subdir: str, filename: str) -> Path:
    safe_name = Path(filename).name
    if safe_name != filename or not safe_name:
        raise HTTPException(status_code=404, detail="Media file not found.")
    root = (_MEDIA_ROOT / subdir).resolve()
    target = (root / safe_name).resolve()
    if root not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")
    return target


@router.get("/media/samples/{filename}")
def get_sample_media(filename: str) -> FileResponse:
    return FileResponse(path=str(_resolve_portal_media("samples", filename)))


@router.get("/media/uploads/{filename}")
def get_uploaded_portal_media(filename: str) -> FileResponse:
    return FileResponse(path=str(_resolve_portal_media("uploads", filename)))
