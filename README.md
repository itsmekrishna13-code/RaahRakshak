<div align="center">

# <img src="frontend/public/logo-raahrakshak.jpeg" alt="RaahRakshak" width="80" />

# RaahRakshak

**AI-powered road damage detection and infrastructure intelligence platform for Indian highways and roads**

[![Live Demo](https://img.shields.io/badge/Live_Demo-raahrakshak--ai.vercel.app-111111?style=flat-square&logo=vercel&logoColor=white)](https://raahrakshak-ai.vercel.app)
[![Tests](https://img.shields.io/badge/pytest-130%20passed-2EA44F?style=flat-square&logo=pytest&logoColor=white)](#testing)

</div>

---

RaahRakshak turns raw road photography and dashcam videos into **geo-verified, actionable maintenance intelligence** for highway operators, road auditors, and urban planners across India. Built on a road-damage-trained **YOLO11n** pipeline with a live **Supabase + Render + Vercel** stack.

**One rule: the AI detects, the engineer verifies, the system prioritizes.**

Minor hairline cracks and surface fatigue silently escalate into hazardous potholes when inspection relies on slow, manual surveys. RaahRakshak replaces reactive patching with continuous computer vision, visual verification, severity grading, and audit-ready cost reporting — all in one unified command portal.

---

## Features

### AI Detection Studio
- **Image & video upload** — supports `JPG`, `PNG`, `WebP`, `MP4`, `WebM`, `MOV`, `AVI`, and `MKV` with validation and upload progress
- **Real YOLO11n inference** — powered by `Solenvo/yolo11n-rdd2022` detecting 4 standardized RDD2022 defect classes (`D00`, `D10`, `D20`, `D40`)
- **Adjustable confidence threshold** — live slider (`15%–95%`) to balance recall vs precision
- **Precision visual verification** — switch between **Original**, **Annotated**, **Side-by-Side**, and **Split Slider** views with zoom
- **Direct persistence** — save inspections to Supabase with annotated imagery, or download outputs directly

### Live Investigation & 360° Road View
- **5 multi-corridor live feeds** — simultaneous `1280×720` highway, flyover, aerial overview, and YOLO-annotated pothole patrol streams (`CAM-01`–`CAM-05`) in Focus View or Camera Grid
- **One-click frame inspection** — capture any live video frame and run real YOLO11n inference immediately
- **360° Road View** — Google Street View corridor presets for remote visual checks with field observation logging

### Command Dashboard & Infrastructure Map
- **Live network KPIs** — Roads Inspected, Damages Detected, Critical Issues, and Pending Inspections pulled live from Supabase
- **Interactive Leaflet GIS map** — switch seamlessly between **Markers**, **Clusters**, and **Heatmap** layers
- **Granular filtering** — search corridors and filter by damage category, severity, and review status
- **Recent AI Detections gallery** — displays permanent annotated road imagery served directly from Supabase Storage CDN

### Decision Making & Analytics
- **Automated priority & SLA triage** — assigns `P1–P4` priority levels, recommended repair windows, material specifications, and crew sizes
- **Cost & duration forecasting** — predicts repair expenditure in **INR (₹)** alongside estimated work hours
- **Interactive Recharts analytics** — category distribution, severity mix, detection trends over time, and geographic concentration responding to date range (`7d`, `30d`, `90d`, `all`, `custom`) and status filters

### Reports & Cost Estimation
- **Searchable inspection ledger** — filtering, sorting, pagination, review status updates, and one-click CSV export
- **Annotated video playback** — streams browser-ready H.264 MP4 outputs directly from Supabase Storage CDN (`206 Partial Content`)
- **Detailed Graphical Report Modal** — executive breakdown with **INR (₹) & USD ($)** itemized ledger (materials, labor wages, vehicle rent, safety & QA), interactive charts, and print-ready PDF with repeating branded headers

### Dual-Engine Cloud Resilience
- **Local GPU mode** — runs **PyTorch + Ultralytics (`best.pt`)** on CUDA GPU for ultra-fast, per-frame smooth video inference
- **Cloud production mode** — automatically runs **single-threaded ONNX Runtime CPU (`best.onnx`, `10.63 MB`)** inside FastAPI's threadpool on Render Free (512 MB RAM) with zero OOM crashes
- **Honest error handling** — never fabricates AI detections; displays clear unavailable states with retry controls and a React `ErrorBoundary`

---

## Architecture

```text
RaahRakshak/
├── frontend/                        # React 19 + TypeScript + Vite + Tailwind CSS v4
│   ├── public/
│   │   ├── logo-raahrakshak.jpeg    # Brand emblem
│   │   └── videos/                  # Live corridor & patrol MP4 streams (Vercel CDN)
│   ├── src/
│   │   ├── api/client.ts            # Typed API client, retries, media URL resolution
│   │   ├── components/
│   │   │   ├── layout/AppShell.tsx  # Persistent sidebar, topbar, search, theme toggle
│   │   │   ├── map/RoadMap.tsx      # Leaflet map (Markers, Clusters, Heatmap)
│   │   │   ├── reports/             # DetailedReportModal & branded PDF print layout
│   │   │   └── ui/                  # ErrorBoundary, KPI cards, badges, toasts, states
│   │   ├── context/AppContext.tsx   # Session, theme, health, notifications, settings
│   │   ├── pages/                   # 10 integrated portal tabs + video LoginIntroPage
│   │   └── utils/                   # INR/USD repair estimator & formatting helpers
│   └── vercel.json                  # SPA fallback rewrites
│
├── backend/                         # FastAPI + Python 3.11 + OpenCV + imageio-ffmpeg
│   ├── app/
│   │   ├── config.py                # Env-driven Pydantic settings & CORS
│   │   ├── main.py                  # App entry, middleware, CORS & route registration
│   │   ├── models/database.py       # Supabase client helper
│   │   ├── routes/                  # ai.py, portal.py, health.py, v1 routes
│   │   └── services/ai_service.py   # Image/video detection & H.264 ffmpeg encoding
│   ├── ml/
│   │   ├── detection.py             # PyTorch YOLO11n + ONNX Runtime CPU fallback
│   │   └── onnx/best.onnx           # Exported 10.63 MB YOLO11n model (opset 17)
│   ├── tests/                       # 130 automated pytest unit & integration tests
│   ├── requirements.txt             # Full local dev (includes PyTorch/Ultralytics)
│   ├── requirements-render.txt      # Slim cloud deps (ONNX Runtime CPU)
│   └── schema.sql                   # Supabase PostgreSQL schema
│
└── docs/                            # Architecture, security, deployment & test docs
```

### Four-Tier Severity & Response Model

| Class / Level | Defect / Tier | Default Priority | Action Policy |
| :---: | :--- | :---: | :--- |
| **`Low`** | Minor hairline distress / low confidence | `P4` | Routine monitoring and periodic re-scan |
| **`D00` / `D10`** | Longitudinal / Transverse Crack | `P3` (`Medium`) | Scheduled sealing to prevent water ingress |
| **`D20`** | Alligator Crack | `P2` (`High`) | Priority milling and bituminous overlay |
| **`D40`** | Pothole (scaled by confidence & area) | `P1` (`Critical`) | Immediate dispatch, barricading & patching |

Severity badges never depend on color alone — every indicator pairs color with an icon and explicit text label.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, React Router 7 |
| Maps & Charts | Leaflet (Markers, Clusters, Heatmap), Recharts, Lucide Icons |
| Backend | Python 3.11, FastAPI, Uvicorn, Pydantic Settings |
| AI / Vision | Ultralytics YOLO11n (`Solenvo/yolo11n-rdd2022`), PyTorch (CUDA), ONNX Runtime (CPU) |
| Media Processing | OpenCV (`opencv-python-headless` on Render), NumPy, Pillow, `imageio-ffmpeg` |
| Database & CDN | Supabase PostgreSQL + Public `road-media` Storage Bucket |
| Hosting | Vercel (Frontend + Video CDN), Render (Backend API + ONNX CPU) |
| Testing | Pytest (`130` tests), Playwright (E2E Chrome verification) |

---

## Getting Started

### Prerequisites

- Node.js 20+
- Python 3.11+
- Optional: a [Supabase](https://supabase.com) project (falls back cleanly to local JSON storage without it)
- Optional: NVIDIA CUDA GPU for local accelerated PyTorch inference

### 1. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Configure environment (optional for local JSON mode)
Copy-Item .env.example .env
# Edit .env with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY

# Keep Ultralytics config inside backend/.ultralytics
$env:YOLO_CONFIG_DIR = "$PWD\.ultralytics"

# Start FastAPI server
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Backend runs at **http://127.0.0.1:8000** (place `best.pt` at `backend/ml/weights/best.pt` for GPU PyTorch inference, or omit it to run the bundled `backend/ml/onnx/best.onnx` engine).

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Frontend runs at **http://localhost:5173** (Vite proxies `/api` and `/media` to `http://127.0.0.1:8000`).

### 3. Production Build

```powershell
cd frontend
npm run build
```

---

## Environment Variables

**Backend** (`backend/.env`, see `backend/.env.example`):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `SUPABASE_URL` | Cloud | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Cloud | Server-side Supabase service role key (never expose to frontend) |
| `CORS_ORIGINS` | No | Comma-separated allowed frontend origins |
| `YOLO_DEVICE` | No | `auto` (default), `cuda`, or `cpu` |
| `MODEL_PATH` | No | Relative path to `.pt` or `.onnx` weights (default: `ml/weights/best.pt`) |
| `CONF_THRESHOLD` | No | Default confidence threshold (default: `0.25`) |

**Frontend** (set at build time on Vercel):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_BASE_URL` | Cloud | Deployed backend URL (e.g. `https://raahrakshak-api.onrender.com`) |

---

## Live Deployment

| Service | Platform | Live URL |
| :--- | :--- | :--- |
| Frontend Portal | Vercel | https://raahrakshak-ai.vercel.app |
| Backend API | Render | https://raahrakshak-api.onrender.com |
| Health Check | Render | https://raahrakshak-api.onrender.com/api/health |

### Demo Access

Open the live URL and click **Continue with Instant Demo Access** on the login screen (or sign in with the pre-filled demo operator form) to enter the Command Dashboard immediately.

---

## Demo Walkthrough

1. **Login / Intro** — Full-screen aerial highway video with frosted glass login card; click **Continue with Instant Demo Access**.
2. **Command Dashboard** — Review live KPIs (`Roads Inspected`, `Damages Detected`, `Critical Issues`, `Pending Inspections`), toggle map layers (**Markers / Clusters / Heatmap**), and scroll to **Recent AI Detections**.
3. **AI Detection Studio** — Upload a road pothole image or short video, set confidence to `25%–35%`, click **Run AI Damage Detection**, compare **Side-by-Side / Split Slider**, and save to Supabase.
4. **Live Investigation** — Switch between **Focus View** and **Camera Grid** across all 5 feeds (`CAM-01`–`CAM-05`), and test **Capture & Inspect Frame**.
5. **360° Road View** — Inspect highway corridor presets via Google Street View and log field observations.
6. **Decision Making** — Review automated `P1–P4` priorities, SLA windows, repair durations, and **INR (₹)** cost estimation charts.
7. **Analytics & Insights** — Filter trends by date range, defect category, severity, and review status.
8. **Reports** — Search/filter the ledger, play an annotated H.264 MP4 video directly inside the drawer (e.g. `INSP-CC05A9`), and open **Detailed Report** for the itemized **INR/USD** ledger and printable PDF.
9. **About (`Help & Documentation`)** — View platform mission, standards, and target stakeholders.

---

## Testing

```powershell
# Backend unit & integration tests (130 passed)
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend typecheck & production build
cd frontend
npm run build

# End-to-end Playwright check
npm run test:e2e
```

---

## API Endpoints

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/health` | Fast async liveness probe |
| `GET` | `/api/health` | Detailed health, uptime, record count & active model metadata |
| `GET` | `/api/ai/status` | Inference engine (`pytorch` / `onnxruntime`), device, classes & limits |
| `POST` | `/api/detect/image` | Synchronous road-damage inference on uploaded image |
| `POST` | `/api/detect/video` | Video frame inference producing browser-playable H.264 MP4 |
| `GET` | `/api/dashboard` | KPIs, critical alerts, distributions, recent detections & map markers |
| `GET / POST` | `/api/inspections` | Paginated filtered list / save inspection with Supabase Storage upload |
| `GET / PATCH / DELETE` | `/api/inspections/{id}` | Retrieve, update review status/notes, or delete an inspection |
| `GET` | `/api/map/markers` | Filtered geo-tagged corridor markers |
| `GET` | `/api/analytics` | Time-series trends, breakdowns & geographic concentration |
| `GET` | `/api/reports/export` | Export filtered inspection ledger as CSV |
| `GET / PATCH` | `/api/settings` | Operator workspace preferences |

See [`backend/API_DOCUMENTATION.md`](backend/API_DOCUMENTATION.md) for full request/response schemas.

---

## Database & Storage

Backed by **Supabase** PostgreSQL (`backend/schema.sql`) and Storage:

- **`portal_inspections`** — Primary inspection records, bounding boxes, breakdowns, review status & CDN media URLs
- **`inspection_jobs` / `detections` / `gps_samples`** — Structured video job and GPS telemetry schema
- **`road-media` (public bucket)** — Permanent CDN storage for compressed JPEG originals/annotated keyframes and H.264 MP4 videos (supports `206 Partial Content` streaming)

---

## Target Stakeholders

1. **Highway O&M Contractors & Toll Operators (NHAI / Expressways)** — Rapidly triage structural fatigue and prioritize high-risk corridors with standardized severity grading.
2. **Third-Party Road Auditors & Civil Consultants (PWD / PMGSY)** — Optimize maintenance budgets, reduce response times, and maintain audit-ready inspection records.
3. **Large Private Townships / MIDC Parks** — Track long-term pavement degradation trends across regions to plan preventive resurfacing.

---

## Model Parity & Operational Notes

- **PyTorch vs ONNX Parity (`india-highway-potholes-alligator.jpg`, conf ≥ 0.25):** Both `best.pt` and `best.onnx` (`10.63 MB`) detect the exact same 4 defects (`D40: 0.7343 vs 0.7347`, `D20: 0.7285 vs 0.7290`, `D40: 0.6805 vs 0.6804`, `D40: 0.3011 vs 0.3012`).
- **Representative Dataset Coordinates:** Native RDD2022 images do not include GPS EXIF metadata; corridor coordinates assigned to dataset records are representative Indian highway locations for visualization. Real field uploads store operator-provided coordinates.
- **Rule-Based Cost Estimator:** Repair costs (INR/USD) and durations are generated from a transparent engineering rule model factoring defect class, count, confidence, and severity.
- **Render Free Tier:** Idle instances sleep after ~15 minutes (~30–40s wake time). Short video uploads run significantly faster on local CUDA GPU than on Render Free's 0.1 vCPU.

---

## Documentation

- [`AGENTS.md`](AGENTS.md) — Engineering rules and repository conventions
- [`backend/AI_SETUP.md`](backend/AI_SETUP.md) — YOLO11n environment and CUDA setup
- [`backend/MODEL_INFORMATION.md`](backend/MODEL_INFORMATION.md) — Model provenance, classes & limitations
- [`backend/DATASET_INFORMATION.md`](backend/DATASET_INFORMATION.md) — RDD2022 India subset details
- [`backend/API_DOCUMENTATION.md`](backend/API_DOCUMENTATION.md) — Endpoint reference
- [`docs/`](docs/) — Requirements, architecture, security, deployment & test guides

---

## Accessibility

- Semantic HTML with ARIA labels and keyboard navigation across all views
- Visible focus indicators and Light / Dark theme toggle
- Severity indicators combine color, icon, and text label (never color alone)
- `prefers-reduced-motion` respected throughout

---

<div align="center">

**RaahRakshak** — Detect. Analyse. Monitor. Protect.

*"Har raah ho safe, har safar ho aasan — Raah Rakshak hai smart safety ki nayi pehchan."*

</div>
