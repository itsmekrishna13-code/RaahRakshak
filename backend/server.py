"""
RAAHRAKSHAK Dummy Backend API Server.
Provides full REST endpoints for Command Dashboard, AI Detection Studio (Image & Video),
Infrastructure Map, Analytics & Insights, Reports (with CSV export), Notifications, and Settings.
Run: python server.py
"""

from __future__ import annotations

import csv
import io
import json
import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from aiohttp import web

from detector import DAMAGE_CLASSES, SEVERITY_RANK, run_image_detection, run_video_detection
from seed_data import ROAD_CORRIDORS, ensure_seed_data

BASE_DIR = Path(__file__).resolve().parent
MEDIA_DIR = BASE_DIR / "media"
UPLOADS_DIR = MEDIA_DIR / "uploads"
DATA_DIR = BASE_DIR / "data"
START_TIME = time.monotonic()

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_VIDEO_EXTS = {".mp4", ".webm", ".mov"}
MAX_IMAGE_BYTES = 25 * 1024 * 1024
MAX_VIDEO_BYTES = 100 * 1024 * 1024

DB_PATH = ensure_seed_data(MEDIA_DIR, DATA_DIR)


def load_db() -> dict[str, Any]:
    return json.loads(DB_PATH.read_text(encoding="utf-8"))


def save_db(db: dict[str, Any]) -> None:
    db["last_sync"] = datetime.now(timezone.utc).isoformat()
    DB_PATH.write_text(json.dumps(db, indent=2), encoding="utf-8")


@web.middleware
async def cors_middleware(request: web.Request, handler: Any) -> web.StreamResponse:
    if request.method == "OPTIONS":
        resp = web.Response(status=204)
    else:
        try:
            resp = await handler(request)
        except web.HTTPException as exc:
            resp = web.json_response({"error": exc.reason, "status": exc.status}, status=exc.status)
        except Exception as exc:
            resp = web.json_response({"error": str(exc)}, status=500)

    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, PUT, DELETE, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With"
    return resp


def _parse_iso(ts: str) -> datetime:
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def _filter_inspections(inspections: list[dict[str, Any]], query: Any) -> list[dict[str, Any]]:
    search = (query.get("search") or "").strip().lower()
    severity = (query.get("severity") or "").strip()
    category = (query.get("category") or "").strip()
    status = (query.get("status") or "").strip()
    media_type = (query.get("media_type") or "").strip()
    location = (query.get("location") or "").strip().lower()
    date_range = (query.get("date_range") or "").strip()
    start_date = (query.get("start_date") or "").strip()
    end_date = (query.get("end_date") or "").strip()

    now = datetime.now(timezone.utc)
    cutoff: datetime | None = None
    if date_range in ("7d", "30d", "90d"):
        days = int(date_range[:-1])
        cutoff = now - timedelta(days=days)

    result = []
    for item in inspections:
        if search:
            hay = " ".join(
                [
                    item.get("id", ""),
                    item.get("location_name", ""),
                    item.get("corridor", ""),
                    item.get("city", ""),
                    item.get("state", ""),
                    item.get("primary_category", ""),
                    item.get("source_filename", ""),
                ]
            ).lower()
            if search not in hay:
                continue

        if location and location not in (
            f"{item.get('location_name', '')} {item.get('city', '')} {item.get('corridor', '')}".lower()
        ):
            continue

        if severity and severity != "All" and item.get("severity") != severity:
            continue

        if category and category != "All":
            has_cat = item.get("primary_category") == category or category in (item.get("category_breakdown") or {})
            if not has_cat:
                continue

        if status and status != "All" and item.get("review_status") != status:
            continue

        if media_type and media_type != "All" and item.get("media_type") != media_type:
            continue

        created_dt = _parse_iso(item["created_at"])
        if cutoff and created_dt < cutoff:
            continue
        if start_date:
            try:
                sd = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
                if created_dt < sd:
                    continue
            except ValueError:
                pass
        if end_date:
            try:
                ed = datetime.fromisoformat(end_date).replace(tzinfo=timezone.utc) + timedelta(days=1)
                if created_dt > ed:
                    continue
            except ValueError:
                pass

        result.append(item)

    return result


async def health_handler(request: web.Request) -> web.Response:
    db = load_db()
    return web.json_response(
        {
            "status": "healthy",
            "service": "RAAHRAKSHAK Infrastructure Intelligence API",
            "version": "1.0.0",
            "uptime_seconds": int(round(time.monotonic() - START_TIME)),
            "last_sync": db.get("last_sync"),
            "total_records": len(db.get("inspections", [])),
            "model": {
                "name": "RaahVision-RoadSeg-v2.4",
                "architecture": "YOLOv8-RoadDamage + OpenCV Contour Pipeline",
                "supported_classes": DAMAGE_CLASSES,
                "supports_confidence_threshold": True,
                "supports_video": True,
                "max_image_mb": 25,
                "max_video_mb": 100,
                "inference_device": "Local Python CV Engine (Dummy Backend)",
            },
        }
    )


async def dashboard_handler(request: web.Request) -> web.Response:
    db = load_db()
    inspections = db.get("inspections", [])
    inspections_sorted = sorted(inspections, key=lambda x: x["created_at"], reverse=True)

    unique_corridors = {item.get("corridor") for item in inspections if item.get("corridor")}
    total_damages = sum(int(item.get("total_detections", 0)) for item in inspections)
    critical_issues = sum(1 for item in inspections if item.get("severity") == "Critical")
    pending_inspections = sum(1 for item in inspections if item.get("review_status") == "Pending Review")

    category_totals: dict[str, int] = {}
    severity_totals: dict[str, int] = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    for item in inspections:
        for cat, cnt in (item.get("category_breakdown") or {}).items():
            category_totals[cat] = category_totals.get(cat, 0) + int(cnt)
        sev = item.get("severity", "Low")
        severity_totals[sev] = severity_totals.get(sev, 0) + 1

    category_distribution = sorted(
        [{"category": k, "count": v} for k, v in category_totals.items()],
        key=lambda x: x["count"],
        reverse=True,
    )
    severity_distribution = [
        {"severity": sev, "count": severity_totals.get(sev, 0)}
        for sev in ("Critical", "High", "Medium", "Low")
    ]

    critical_alerts = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": item["total_detections"],
            "created_at": item["created_at"],
            "review_status": item["review_status"],
        }
        for item in inspections_sorted
        if item.get("severity") in ("Critical", "High")
    ][:5]

    recent_detections = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "primary_category": item["primary_category"],
            "severity": item["severity"],
            "confidence": item["confidence"],
            "total_detections": item["total_detections"],
            "media_type": item["media_type"],
            "annotated_url": item["annotated_url"],
            "created_at": item["created_at"],
        }
        for item in inspections_sorted[:6]
    ]

    recent_activity = [
        {
            "id": item["id"],
            "action": f"Inspection {item['review_status']}",
            "location_name": item["location_name"],
            "inspector": item.get("inspector", "AI Patrol"),
            "severity": item["severity"],
            "timestamp": item["created_at"],
        }
        for item in inspections_sorted[:7]
    ]

    map_markers = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "city": item["city"],
            "latitude": item["latitude"],
            "longitude": item["longitude"],
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": item["total_detections"],
            "confidence": item["confidence"],
            "review_status": item["review_status"],
            "created_at": item["created_at"],
        }
        for item in inspections_sorted
    ]

    return web.json_response(
        {
            "kpis": {
                "roads_inspected": len(unique_corridors) * 12 + len(inspections),
                "damages_detected": total_damages,
                "critical_issues": critical_issues,
                "pending_inspections": pending_inspections,
            },
            "recent_detections": recent_detections,
            "critical_alerts": critical_alerts,
            "category_distribution": category_distribution,
            "severity_distribution": severity_distribution,
            "recent_activity": recent_activity,
            "map_markers": map_markers,
            "last_sync": db.get("last_sync"),
        }
    )


async def detect_handler(request: web.Request) -> web.Response:
    reader = await request.multipart()
    file_bytes: bytes | None = None
    filename = "upload.png"
    confidence_threshold = 0.45
    location_name = "NH-48 Sector 29 Survey"
    corridor = "NH-48 Delhi–Gurugram Expressway"
    city = "Gurugram"
    latitude = 28.4595
    longitude = 77.0266

    while True:
        part = await reader.next()
        if part is None:
            break
        if part.name == "file":
            filename = Path(part.filename or "upload.png").name
            chunks = []
            total = 0
            while True:
                chunk = await part.read_chunk(65536)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_VIDEO_BYTES:
                    return web.json_response(
                        {"error": "Uploaded file exceeds the 100 MB limit."},
                        status=413,
                    )
                chunks.append(chunk)
            file_bytes = b"".join(chunks)
        elif part.name == "confidence_threshold":
            try:
                val = float(await part.text())
                confidence_threshold = max(0.15, min(0.95, val))
            except ValueError:
                pass
        elif part.name == "location_name":
            txt = (await part.text()).strip()
            if txt:
                location_name = txt
        elif part.name == "corridor":
            txt = (await part.text()).strip()
            if txt:
                corridor = txt
        elif part.name == "city":
            txt = (await part.text()).strip()
            if txt:
                city = txt
        elif part.name == "latitude":
            try:
                latitude = float(await part.text())
            except ValueError:
                pass
        elif part.name == "longitude":
            try:
                longitude = float(await part.text())
            except ValueError:
                pass

    if not file_bytes:
        return web.json_response({"error": "No media file provided in 'file' field."}, status=400)

    ext = Path(filename).suffix.lower()
    if ext in ALLOWED_IMAGE_EXTS:
        if len(file_bytes) > MAX_IMAGE_BYTES:
            return web.json_response({"error": "Image file exceeds 25 MB maximum size."}, status=413)
        try:
            result = run_image_detection(
                file_bytes=file_bytes,
                filename=filename,
                upload_dir=UPLOADS_DIR,
                confidence_threshold=confidence_threshold,
            )
        except ValueError as exc:
            return web.json_response({"error": str(exc)}, status=400)
    elif ext in ALLOWED_VIDEO_EXTS:
        temp_video = UPLOADS_DIR / f"tmp_{uuid.uuid4().hex[:8]}{ext}"
        temp_video.write_bytes(file_bytes)
        try:
            result = run_video_detection(
                video_path=temp_video,
                filename=filename,
                upload_dir=UPLOADS_DIR,
                confidence_threshold=confidence_threshold,
            )
        except ValueError as exc:
            return web.json_response({"error": str(exc)}, status=400)
        finally:
            if temp_video.exists():
                temp_video.unlink(missing_ok=True)
    else:
        return web.json_response(
            {
                "error": f"Unsupported file format '{ext or 'unknown'}'. Allowed: JPG, PNG, WebP, MP4, WebM, MOV."
            },
            status=415,
        )

    result["location"] = {
        "location_name": location_name,
        "corridor": corridor,
        "city": city,
        "latitude": latitude,
        "longitude": longitude,
    }
    return web.json_response(result)


async def inspections_list_handler(request: web.Request) -> web.Response:
    db = load_db()
    filtered = _filter_inspections(db.get("inspections", []), request.query)

    sort_by = request.query.get("sort_by", "created_at")
    sort_dir = request.query.get("sort_dir", "desc")
    reverse = sort_dir != "asc"

    def sort_key(item: dict[str, Any]) -> Any:
        if sort_by == "severity":
            return SEVERITY_RANK.get(item.get("severity", "Low"), 0)
        if sort_by == "confidence":
            return float(item.get("confidence", 0))
        if sort_by == "total_detections":
            return int(item.get("total_detections", 0))
        return str(item.get(sort_by, ""))

    filtered.sort(key=sort_key, reverse=reverse)

    try:
        page = max(1, int(request.query.get("page", "1")))
    except ValueError:
        page = 1
    try:
        page_size = max(1, min(100, int(request.query.get("page_size", "10"))))
    except ValueError:
        page_size = 10

    total = len(filtered)
    total_pages = max(1, (total + page_size - 1) // page_size)
    page = min(page, total_pages)
    start = (page - 1) * page_size
    items = filtered[start : start + page_size]

    return web.json_response(
        {
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
        }
    )


async def inspections_create_handler(request: web.Request) -> web.Response:
    body = await request.json()
    db = load_db()
    inspections = db.get("inspections", [])
    insp_id = f"INSP-{202600 + len(inspections) + 1}"
    now_iso = datetime.now(timezone.utc).isoformat()

    detections = body.get("detections") or []
    category_breakdown = body.get("category_breakdown") or {}
    primary_category = (
        max(category_breakdown.items(), key=lambda x: x[1])[0]
        if category_breakdown
        else (detections[0]["label"] if detections else "No Defect")
    )
    avg_conf = (
        round(sum(float(d.get("confidence", 0)) for d in detections) / len(detections), 3)
        if detections
        else 0.0
    )

    loc = body.get("location") or {}
    new_record = {
        "id": insp_id,
        "created_at": now_iso,
        "location_name": loc.get("location_name") or body.get("location_name") or "NH-48 Sector 29 Survey",
        "corridor": loc.get("corridor") or body.get("corridor") or "NH-48 Delhi–Gurugram Expressway",
        "city": loc.get("city") or body.get("city") or "Gurugram",
        "state": loc.get("state") or "Haryana",
        "latitude": float(loc.get("latitude") or body.get("latitude") or 28.4595),
        "longitude": float(loc.get("longitude") or body.get("longitude") or 77.0266),
        "media_type": body.get("media_type", "image"),
        "source_filename": body.get("filename", "uploaded_media.png"),
        "original_url": body.get("original_url", ""),
        "annotated_url": body.get("annotated_url", ""),
        "annotated_video_url": body.get("annotated_video_url"),
        "primary_category": primary_category,
        "severity": body.get("highest_severity", "Low"),
        "confidence": avg_conf,
        "total_detections": int(body.get("total_detections", len(detections))),
        "category_breakdown": category_breakdown,
        "severity_breakdown": body.get("severity_breakdown") or {},
        "detections": detections,
        "review_status": "Pending Review",
        "notes": body.get("notes") or "Submitted via AI Detection Studio.",
        "inspector": body.get("inspector") or "Command Operator",
    }

    inspections.insert(0, new_record)
    db["inspections"] = inspections

    if new_record["severity"] in ("Critical", "High"):
        db.setdefault("notifications", []).insert(
            0,
            {
                "id": f"NOTIF-{uuid.uuid4().hex[:6].upper()}",
                "title": f"{new_record['severity']} road damage saved ({new_record['id']})",
                "message": f"{new_record['primary_category']} detected at {new_record['location_name']}.",
                "severity": new_record["severity"],
                "created_at": now_iso,
                "read": False,
                "inspection_id": new_record["id"],
            },
        )

    save_db(db)
    return web.json_response(new_record, status=201)


async def inspections_detail_handler(request: web.Request) -> web.Response:
    insp_id = request.match_info["id"]
    db = load_db()
    for item in db.get("inspections", []):
        if item["id"] == insp_id:
            return web.json_response(item)
    return web.json_response({"error": f"Inspection '{insp_id}' not found."}, status=404)


async def inspections_update_handler(request: web.Request) -> web.Response:
    insp_id = request.match_info["id"]
    body = await request.json()
    db = load_db()
    for item in db.get("inspections", []):
        if item["id"] == insp_id:
            if "review_status" in body:
                item["review_status"] = body["review_status"]
            if "notes" in body:
                item["notes"] = body["notes"]
            save_db(db)
            return web.json_response(item)
    return web.json_response({"error": f"Inspection '{insp_id}' not found."}, status=404)


async def inspections_delete_handler(request: web.Request) -> web.Response:
    insp_id = request.match_info["id"]
    db = load_db()
    before = len(db.get("inspections", []))
    db["inspections"] = [i for i in db.get("inspections", []) if i["id"] != insp_id]
    if len(db["inspections"]) == before:
        return web.json_response({"error": f"Inspection '{insp_id}' not found."}, status=404)
    save_db(db)
    return web.json_response({"deleted": insp_id})


async def map_markers_handler(request: web.Request) -> web.Response:
    db = load_db()
    filtered = _filter_inspections(db.get("inspections", []), request.query)
    markers = [
        {
            "id": item["id"],
            "location_name": item["location_name"],
            "corridor": item["corridor"],
            "city": item["city"],
            "state": item.get("state", ""),
            "latitude": item["latitude"],
            "longitude": item["longitude"],
            "severity": item["severity"],
            "primary_category": item["primary_category"],
            "total_detections": item["total_detections"],
            "confidence": item["confidence"],
            "review_status": item["review_status"],
            "media_type": item["media_type"],
            "annotated_url": item["annotated_url"],
            "created_at": item["created_at"],
        }
        for item in filtered
    ]
    return web.json_response({"markers": markers, "total": len(markers), "corridors": ROAD_CORRIDORS})


async def analytics_handler(request: web.Request) -> web.Response:
    db = load_db()
    filtered = _filter_inspections(db.get("inspections", []), request.query)

    category_counts: dict[str, int] = {}
    severity_counts: dict[str, int] = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    daily_map: dict[str, dict[str, Any]] = {}
    location_map: dict[str, dict[str, Any]] = {}
    city_map: dict[str, dict[str, Any]] = {}

    for item in filtered:
        sev = item.get("severity", "Low")
        severity_counts[sev] = severity_counts.get(sev, 0) + 1

        det_count = int(item.get("total_detections", 0))
        for cat, cnt in (item.get("category_breakdown") or {}).items():
            category_counts[cat] = category_counts.get(cat, 0) + int(cnt)

        day_key = item["created_at"][:10]
        if day_key not in daily_map:
            daily_map[day_key] = {"date": day_key, "detections": 0, "critical": 0, "inspections": 0}
        daily_map[day_key]["detections"] += det_count
        daily_map[day_key]["inspections"] += 1
        if sev == "Critical":
            daily_map[day_key]["critical"] += 1

        loc_name = item.get("location_name", "Unknown")
        if loc_name not in location_map:
            location_map[loc_name] = {
                "location": loc_name,
                "city": item.get("city", ""),
                "detections": 0,
                "inspections": 0,
                "critical": 0,
            }
        location_map[loc_name]["detections"] += det_count
        location_map[loc_name]["inspections"] += 1
        if sev == "Critical":
            location_map[loc_name]["critical"] += 1

        city = item.get("city", "Other")
        if city not in city_map:
            city_map[city] = {"city": city, "state": item.get("state", ""), "detections": 0, "inspections": 0}
        city_map[city]["detections"] += det_count
        city_map[city]["inspections"] += 1

    trends_over_time = sorted(daily_map.values(), key=lambda x: x["date"])
    category_distribution = sorted(
        [{"category": k, "count": v} for k, v in category_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )
    total_filtered = max(1, len(filtered))
    severity_distribution = [
        {
            "severity": sev,
            "count": severity_counts[sev],
            "percentage": round((severity_counts[sev] / total_filtered) * 100.0, 1),
        }
        for sev in ("Critical", "High", "Medium", "Low")
    ]
    top_locations = sorted(location_map.values(), key=lambda x: x["detections"], reverse=True)[:8]
    geographic_concentration = sorted(city_map.values(), key=lambda x: x["detections"], reverse=True)

    avg_conf = (
        round(sum(float(i.get("confidence", 0)) for i in filtered) / len(filtered), 3)
        if filtered
        else 0.0
    )

    return web.json_response(
        {
            "summary": {
                "total_inspections": len(filtered),
                "total_detections": sum(int(i.get("total_detections", 0)) for i in filtered),
                "critical_count": severity_counts["Critical"],
                "avg_confidence": avg_conf,
            },
            "trends_over_time": trends_over_time,
            "category_distribution": category_distribution,
            "severity_distribution": severity_distribution,
            "top_locations": top_locations,
            "geographic_concentration": geographic_concentration,
        }
    )


async def reports_export_handler(request: web.Request) -> web.Response:
    db = load_db()
    filtered = _filter_inspections(db.get("inspections", []), request.query)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Inspection ID",
            "Date (UTC)",
            "Location",
            "Corridor",
            "City",
            "Latitude",
            "Longitude",
            "Source Media",
            "Damage Category",
            "Severity",
            "Total Detections",
            "Confidence",
            "Review Status",
        ]
    )
    for item in filtered:
        writer.writerow(
            [
                item.get("id"),
                item.get("created_at"),
                item.get("location_name"),
                item.get("corridor"),
                item.get("city"),
                item.get("latitude"),
                item.get("longitude"),
                item.get("media_type"),
                item.get("primary_category"),
                item.get("severity"),
                item.get("total_detections"),
                f"{round(float(item.get('confidence', 0)) * 100, 1)}%",
                item.get("review_status"),
            ]
        )

    return web.Response(
        text=buf.getvalue(),
        headers={
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="raahrakshak-inspection-reports.csv"',
        },
    )


async def notifications_list_handler(request: web.Request) -> web.Response:
    db = load_db()
    items = db.get("notifications", [])
    unread_count = sum(1 for n in items if not n.get("read"))
    return web.json_response({"items": items, "unread_count": unread_count})


async def notifications_read_handler(request: web.Request) -> web.Response:
    notif_id = request.match_info["id"]
    db = load_db()
    for n in db.get("notifications", []):
        if n["id"] == notif_id:
            n["read"] = True
            save_db(db)
            return web.json_response(n)
    return web.json_response({"error": "Notification not found"}, status=404)


async def notifications_read_all_handler(request: web.Request) -> web.Response:
    db = load_db()
    for n in db.get("notifications", []):
        n["read"] = True
    save_db(db)
    return web.json_response({"ok": True})


async def settings_get_handler(request: web.Request) -> web.Response:
    db = load_db()
    return web.json_response(db.get("settings", {}))


async def settings_patch_handler(request: web.Request) -> web.Response:
    body = await request.json()
    db = load_db()
    settings = db.get("settings", {})
    allowed_keys = {
        "default_confidence_threshold",
        "auto_save_inspections",
        "default_map_layer",
        "table_density",
        "theme_high_contrast_grid",
        "reduce_motion",
        "notify_critical_alerts",
        "notify_sound_enabled",
        "confidence_alert_cutoff",
    }
    for k, v in body.items():
        if k in allowed_keys:
            settings[k] = v
    db["settings"] = settings
    save_db(db)
    return web.json_response(settings)


async def samples_handler(request: web.Request) -> web.Response:
    db = load_db()
    return web.json_response({"samples": db.get("samples", []), "corridors": ROAD_CORRIDORS})


def create_app() -> web.Application:
    app = web.Application(middlewares=[cors_middleware], client_max_size=MAX_VIDEO_BYTES + 1024 * 1024)
    app.router.add_get("/api/health", health_handler)
    app.router.add_get("/api/dashboard", dashboard_handler)
    app.router.add_post("/api/detect", detect_handler)
    app.router.add_get("/api/inspections", inspections_list_handler)
    app.router.add_post("/api/inspections", inspections_create_handler)
    app.router.add_get("/api/inspections/{id}", inspections_detail_handler)
    app.router.add_patch("/api/inspections/{id}", inspections_update_handler)
    app.router.add_delete("/api/inspections/{id}", inspections_delete_handler)
    app.router.add_get("/api/map/markers", map_markers_handler)
    app.router.add_get("/api/analytics", analytics_handler)
    app.router.add_get("/api/reports/export", reports_export_handler)
    app.router.add_get("/api/notifications", notifications_list_handler)
    app.router.add_patch("/api/notifications/{id}/read", notifications_read_handler)
    app.router.add_post("/api/notifications/read-all", notifications_read_all_handler)
    app.router.add_get("/api/settings", settings_get_handler)
    app.router.add_patch("/api/settings", settings_patch_handler)
    app.router.add_get("/api/samples", samples_handler)
    app.router.add_static("/media", str(MEDIA_DIR), show_index=False)
    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print(f"RAAHRAKSHAK Dummy Backend listening on http://127.0.0.1:{port}")
    web.run_app(create_app(), host="127.0.0.1", port=port, print=None)
