# PS08 Road Damage Detection — Backend

FastAPI backend for **Team CodeX PS08: AI-Based Road Damage Detection and Infrastructure Monitoring Platform**.

It accepts a road inspection video, validates and stores it, runs a YOLO detection
pipeline on sampled frames, scores and deduplicates raw detections, persists jobs,
detections, evidence snapshots and GPS tracks (Supabase PostgreSQL + Storage, with a
local JSON fallback), and exposes inspection results through a REST API.

---

## 1. Objective

- Provide a backend-only inspection workflow: upload → background detection → provisional
  severity score and priority band → summary/detections → optional GPS track attach →
  delete.
- Keep all thresholds and limits in `app/config.py` (environment variables).
- Never claim verified accuracy, real-time performance, or physical defect dimensions;
  a human inspector has the final call on every result.
- Keep secrets server-side only; the frontend talks only to this HTTP API.

---

## 2. Setup

Run all commands from the `backend/` directory. Tested with Python 3.11.

### 2.1 Virtual environment

Windows PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
```

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 2.2 Install dependencies

```powershell
py -m pip install --upgrade pip
py -m pip install -r requirements.txt
```

Main dependencies: `fastapi`, `uvicorn`, `python-multipart`, `pydantic`,
`pydantic-settings`, `opencv-python-headless`, `numpy`, `ultralytics` (pinned),
`supabase`, `httpx`, `python-dotenv`, `pytest`.

### 2.3 Environment file

```powershell
Copy-Item .env.example .env
```

Then edit `.env` and fill in:

- `SUPABASE_URL` — e.g. `https://<project-ref>.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` — server-side service-role key

`.env` is git-ignored. Never commit it; never put real keys in `.env.example`.
If the Supabase variables are empty or calls fail, the repository automatically falls
back to labelled local storage under `outputs/{job_id}/results.json` and
`outputs/{job_id}/evidence/`.

### 2.4 Supabase schema and storage

1. Paste the full contents of `schema.sql` into the Supabase SQL Editor and run it
   (idempotent). It creates `public.inspection_jobs`, `public.detections`,
   `public.gps_samples`, and their indexes.
2. Create a Supabase Storage bucket named `evidence` (used to store per-frame evidence
   JPEG snapshots and to create 1-hour signed URLs).

### 2.5 Detection weights

Place the trained YOLO checkpoint at `ml/weights/best.pt` (or point `MODEL_PATH` to an
existing file). The weights file is not included in this repository
(`ml/weights/` and `*.pt` are git-ignored). Without it, uploads are accepted but jobs
finish with status `failed` and error code `MODEL_UNAVAILABLE`.

---

## 3. Run

From `backend/` with the virtual environment active:

```powershell
py -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `GET http://127.0.0.1:8000/health` → `{"status":"ok"}`
- Interactive OpenAPI docs (FastAPI default): `http://127.0.0.1:8000/docs`

On startup the app creates `uploads/` and `outputs/` and runs the expired-output sweep.

Example full flow (PowerShell, once the server is running):

```powershell
# 1. Upload a video (multipart field name: file)
$job = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/inspections -Form @{ file = Get-Item .\road.mp4 }
$job.job_id

# 2. Poll job status
Invoke-RestMethod "http://127.0.0.1:8000/api/v1/inspections/$($job.job_id)"

# 3. Optional GPS track
$body = '{"samples":[{"timestamp_ms":0,"latitude":12.9,"longitude":77.6,"accuracy_m":5.0},{"timestamp_ms":1000,"latitude":12.901,"longitude":77.601,"accuracy_m":5.0}]}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/inspections/$($job.job_id)/gps-track" -ContentType 'application/json' -Body $body

# 4. Results
Invoke-RestMethod "http://127.0.0.1:8000/api/v1/inspections/$($job.job_id)/summary"
Invoke-RestMethod "http://127.0.0.1:8000/api/v1/inspections/$($job.job_id)/detections"

# 5. Delete job, detections, GPS samples, evidence and local files
Invoke-RestMethod -Method Delete -Uri "http://127.0.0.1:8000/api/v1/inspections/$($job.job_id)"
```

---

## 4. Test

From `backend/`:

```powershell
py -m pytest -q
```

The suite is self-contained: `tests/conftest.py` blanks Supabase credentials before the
app loads, redirects `uploads/` and `outputs/` to temporary directories, pins the shared
repository to the local fallback, and mocks model predictions. Tests do not create rows
in the live Supabase project. One optional test marked `real_model` runs only when
`ml/weights/best.pt` exists; otherwise it is skipped.

---

## 5. API Endpoints

All errors use one JSON shape: `{"error": {"code": "<CODE>", "message": "<safe message>"}}`.
Every response includes an `X-Request-Id` header (a safe client value is echoed, otherwise
one is generated).

| Method | Path | Purpose | Success response | Main errors |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Liveness check | `200` `{"status":"ok"}` | — |
| `POST` | `/api/v1/inspections` | Upload a video (`multipart/form-data`, field `file`); validates, queues a job, runs the pipeline in the background | `200` `{"job_id", "status":"queued"}` | `400 INVALID_VIDEO`, `413 UPLOAD_TOO_LARGE`, `422 VALIDATION_ERROR` (missing file), `500 INTERNAL_ERROR` |
| `GET` | `/api/v1/inspections/{job_id}` | Job status and metadata (`job_id`, `status`, `created_at`, `original_filename`, `model_version`, `frame_sampling_fps`, `error_code`) | `200` `JobStatus` | `404 JOB_NOT_FOUND` |
| `GET` | `/api/v1/inspections/{job_id}/summary` | Totals: `total_detections`, `unique_defects`, `class_counts`, `high_priority_count`, `priority_is_provisional`, `priority_note` | `200` `Summary` | `404 JOB_NOT_FOUND` |
| `GET` | `/api/v1/inspections/{job_id}/detections` | List detections with bbox, `confidence`, `frame_index`, `video_timestamp_ms`, `cluster_id`, `score`, `priority`, `location_status`, `latitude`, `longitude`, `gps_accuracy_m`, evidence path and `evidence_url` | `200` `DetectionList` (`job_id`, `count`, `detections`) | `404 JOB_NOT_FOUND` |
| `POST` | `/api/v1/inspections/{job_id}/gps-track` | Attach a timestamped GPS track JSON `{"samples":[{"timestamp_ms", "latitude", "longitude", "accuracy_m"}]}` and match detections to nearest usable sample | `200` `{"job_id", "samples_stored", "total_detections", "matched_detections", "unmatched_detections"}` | `404 JOB_NOT_FOUND` (unknown/malformed id), `422 VALIDATION_ERROR` (fewer than 2 samples, non-increasing timestamps, out-of-range values, accuracy > `GPS_MAX_ACCURACY_M`, track starts after video end) |
| `DELETE` | `/api/v1/inspections/{job_id}` | Delete job row, detections, GPS samples, stored evidence objects, `outputs/{job_id}/`, and any remaining local upload | `200` `{"job_id", "deleted": true}` | `404 JOB_NOT_FOUND` |

Error codes: `INVALID_VIDEO` (400), `JOB_NOT_FOUND` (404), `UPLOAD_TOO_LARGE` (413),
`VALIDATION_ERROR` (422), `INTERNAL_ERROR` (500). A job that fails during background
processing gets `status: "failed"` and a safe `error_code` of `INVALID_VIDEO`,
`MODEL_UNAVAILABLE`, or `INTERNAL_ERROR`.

Job states: `queued`, `processing`, `completed`, `failed`. Priority bands:
`HIGH` (score ≥ `PRIORITY_HIGH`), `MEDIUM` (`PRIORITY_MEDIUM` ≤ score < `PRIORITY_HIGH`),
`LOW` (score < `PRIORITY_MEDIUM`). Score formula:
`class_weight × confidence × (1 + bbox_area / frame_area)`. Location status is `matched`
or `unavailable` (null coordinates; coordinates are never invented).

---

## 6. Configuration

All settings are environment variables read by `app/config.py` (loaded from `backend/.env`
or process environment). Defaults shown are prototype defaults.

| Variable | Default | Description |
| --- | --- | --- |
| `SUPABASE_URL` | `""` (empty) | Supabase project URL. Empty → local JSON fallback. |
| `SUPABASE_SERVICE_ROLE_KEY` | `""` (empty) | Server-side service-role key. Never expose to clients. |
| `MODEL_PATH` | `ml/weights/best.pt` | YOLO checkpoint path, relative to `backend/` or absolute. |
| `MODEL_VERSION` | `prototype` | Version string recorded on processed jobs. |
| `CONF_THRESHOLD` | `0.25` | Minimum YOLO confidence to keep a detection (0..1). |
| `INFERENCE_IMGSZ` | `640` | Inference image size passed to YOLO. |
| `SAMPLING_FPS` | `5.0` | Frames sampled per second of video. |
| `MAX_UPLOAD_MB` | `200.0` | Maximum accepted upload size in MiB. |
| `MAX_DURATION_S` | `300.0` | Maximum accepted video duration in seconds. |
| `ALLOWED_EXTENSIONS` | `.mp4,.avi,.mov,.mkv` | Comma-separated extension allow-list. |
| `CLASS_WEIGHTS` | `D40:3.0,D20:2.0,D00:1.0,D10:1.0` | `class_code:weight` pairs for scoring. |
| `PRIORITY_HIGH` | `7.0` | Score at or above this is `HIGH` (provisional). |
| `PRIORITY_MEDIUM` | `3.5` | Score at or above this (and below HIGH) is `MEDIUM` (provisional). |
| `SEGMENT_WINDOW_S` | `10.0` | Fixed segment window for the provisional segment helper (not exposed in the API). |
| `DEDUP_IOU` | `0.3` | IoU threshold above which same-class nearby boxes join a cluster. |
| `DEDUP_MAX_GAP_FRAMES` | `2` | Maximum sampled-frame gap inside one cluster. |
| `GPS_MATCH_TOLERANCE_MS` | `1000` | Maximum timestamp difference between a detection and GPS sample (ms). |
| `GPS_MAX_ACCURACY_M` | `25.0` | Maximum accepted GPS accuracy in metres; larger values are rejected. |
| `OUTPUT_RETENTION_DAYS` | `7.0` | Age in days for deleting old `outputs/` entries; `<= 0` disables the sweep. |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated explicit frontend origins. |

Derived values (not environment variables): `allowed_extensions`, `class_weights`,
`cors_origins`, `max_upload_bytes`, `model_path`, `upload_dir`, `output_dir`,
`output_retention_seconds`.

---

## 7. Folder Structure

```text
backend/
├── app/
│   ├── main.py                     # FastAPI app factory, lifespan, request-id middleware, CORS
│   ├── config.py                   # Settings loaded from .env / environment variables
│   ├── models/
│   │   ├── database.py             # Supabase client initialisation (server-side only)
│   │   └── schemas.py              # Pydantic request/response schemas and validation
│   ├── routes/
│   │   ├── health.py               # GET /health
│   │   ├── upload.py               # POST /api/v1/inspections
│   │   ├── inspection.py           # GET job, summary, DELETE, POST gps-track
│   │   └── detection.py            # GET /api/v1/inspections/{job_id}/detections
│   ├── services/
│   │   ├── detection_service.py    # One-at-a-time background pipeline (predict → evidence → score → dedup → store)
│   │   ├── supabase_service.py     # Repository: Supabase Postgres/Storage with local JSON fallback
│   │   ├── video_service.py        # OpenCV frame sampling and timestamps
│   │   ├── severity_service.py     # Provisional score, priority band, area ratio, segment helpers
│   │   └── gps_service.py          # GPS track validation, matching, attach flow
│   └── utils/
│       ├── file_validator.py       # Extension, size, OpenCV probe and duration validation
│       ├── deduplication.py        # bbox IoU and frame-gap clustering
│       ├── errors.py               # Safe error responses and exception handlers
│       ├── request_context.py      # Request/job id context for logs
│       └── retention.py            # Expired outputs sweep
├── ml/
│   ├── detection.py                # Cached YOLO wrapper, box clamping, safe ModelError
│   └── weights/                    # best.pt goes here (git-ignored; not present in repo)
├── tests/
│   ├── conftest.py                 # Isolation fixtures, tiny video generator, prediction stub
│   ├── test_api.py                 # Upload/job/summary/delete API tests
│   ├── test_detection.py           # Model wrapper and pipeline tests (+ optional real-model skip)
│   ├── test_severity.py            # Score, priority bands, segments
│   ├── test_file_validator.py      # File validation unit tests
│   ├── test_deduplication.py       # IoU and clustering tests
│   └── test_gps.py                 # GPS validation, matching and API tests
├── schema.sql                      # Supabase PostgreSQL schema (idempotent)
├── requirements.txt                # Python dependencies
├── .env.example                    # Environment variable template (no secrets)
├── .gitignore                      # Ignores .env, uploads/, outputs/, weights, media, caches
├── SECURITY_NOTES.md               # Enforced controls and known deployment gaps
└── README.md                       # This document
```

Runtime directories (git-ignored, created on startup): `uploads/` (temporary uploaded
videos) and `outputs/` (local fallback results and evidence snapshots).

---

## 8. Implemented vs Not Implemented

### Implemented (covered by code and tests unless noted)

- Upload endpoint with streaming size enforcement, extension allow-list, OpenCV
  decode validation (non-empty, readable frame, fps > 0, duration limit), server-generated
  UUID filenames, and cleanup of the uploaded file on every error path.
- Background detection pipeline (`detection_service.run_job`) with a process-wide lock
  (one job at a time): sampled frame extraction, YOLO prediction wrapper with cached model
  loading, box clamping to frame and degenerate-box/confidence filtering, evidence JPEG
  snapshots, provisional scoring and priority band, IoU + frame-gap deduplication into
  clusters, persistence, and safe failure states (`INVALID_VIDEO`, `MODEL_UNAVAILABLE`,
  `INTERNAL_ERROR`).
- Job status/summary/detections endpoints with Pydantic validation (confidence 0..1,
  ordered bbox, coordinate/accuracy ranges).
- GPS track validation, storage, nearest-sample matching within tolerance, low-accuracy
  sample rejection, unmatched detections left null/`unavailable`, and API integration.
- Repository layer for Supabase PostgreSQL (`inspection_jobs`, `detections`, `gps_samples`)
  and the `evidence` storage bucket, with labelled automatic local JSON fallback when
  Supabase is not configured or a call fails.
- DELETE cleanup: job row (cascading detections/GPS samples), evidence bucket objects
  (paginated deletion), local `outputs/{job_id}/`, and the local upload if present.
- Safe JSON error shape everywhere, request-id middleware and job-id log correlation,
  explicit CORS allow-list, expired-output retention sweep, path-traversal guards.
- `schema.sql` for the database tables and indexes.
- pytest suite of 123 tests: 122 pass and 1 optional real-model test skips when weights
  are absent; tests do not touch the live Supabase project.

### Not implemented / not verified

- **Real detection with trained weights was not exercised:** `ml/weights/best.pt` is not
  present in this repository. Without it, uploads complete validation and job creation
  but the pipeline marks the job `failed` with `MODEL_UNAVAILABLE`. The optional real-model
  test is skipped for the same reason.
- **RLS and auth:** row-level security is not enabled and no RLS policies have been
  written (`schema.sql` only contains a commented note). There is no authentication,
  authorization, rate limiting, or malware scanning — see `SECURITY_NOTES.md`.
- **Segments are not exposed:** segment scoring helpers exist in `severity_service.py`
  and are unit-tested, but no endpoint returns segment scores and they are not persisted.
- **No embedded GPS extraction:** the backend does not read GPS metadata from the video
  file; the track must be supplied separately via `POST .../gps-track` with timestamps.
- **In-process background execution:** jobs run via FastAPI `BackgroundTasks` under a
  single-process lock, so `queued` jobs are not durable across a server restart and jobs
  do not run in parallel. No job retry endpoint exists.
- **Local fallback limits:** in fallback mode `evidence_url` is `null` (no signed URLs)
  and results live only on the local filesystem under `outputs/`.
- **No deployment/CI configuration:** no Dockerfile, Render blueprint, or CI workflow is
  included in `backend/`.
- **No live/streaming video, no progress percentage, no accuracy or latency
  benchmarks:** only uploaded files are processed, job status is coarse
  (`queued`/`processing`/`completed`/`failed`), and no accuracy/performance numbers have
  been measured on a held-out test set.

---

## 9. Limitations

- The priority score is **provisional and uncalibrated**; it is a transparent heuristic
  (`class_weight × confidence × (1 + bbox_area / frame_area)`) with prototype class
  weights and thresholds, not an engineering severity standard. A human inspector makes
  the final decision.
- Deduplication is a **prototype method** (same-class IoU overlap within a small frame
  gap, greedy clustering), not a validated multi-object tracker.
- GPS matching requires a **timestamped GPS track** supplied separately via JSON, whose
  timestamps align with the video's millisecond timeline; without such a track, locations
  remain `null` / `unavailable`.
- **No accuracy claim** (detection, severity, or location) is made; accuracy must be
  measured on a held-out test set before any claim is stated.
- **Licenses must be reviewed** before distribution: the model, the dataset used for
  training, and **Ultralytics YOLO (AGPL-3.0)** each require license review.
- The official **PS08 problem statement and rubric were not available**, so the GPS track
  input format and the segment definition are documented **assumptions**, not confirmed
  requirements.
- **`best.pt` is not available yet**, so real detection will only work after the actual
  model weights are supplied at `ml/weights/best.pt`.
- **RLS policies still need to be written** (and enabled) in Supabase before exposing
  tables through the anon key; keep clients on this backend API only.
