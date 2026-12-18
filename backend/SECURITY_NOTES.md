# Security Notes — PS08 Road Damage Detection Backend

Scope: the FastAPI backend in `backend/` and its Supabase (PostgreSQL + Storage)
integration. This is a hackathon prototype; the notes below state exactly what
the code enforces and what it deliberately does not.

## Enforced controls

- **Secrets stay out of the repository.** Real values live only in `backend/.env`
  (git-ignored, never tracked). `.env.example` contains variable names and
  placeholder/default text only. No secret is hard-coded in source, docs, or
  tests.
- **Service-role key is backend-only.** `SUPABASE_SERVICE_ROLE_KEY` is read in
  `app/config.py` and used only by the server-side repository
  (`app/models/database.py`, `app/services/supabase_service.py`). It is never
  returned in responses, logged, or sent to clients. The frontend must talk only
  to this HTTP API.
- **Explicit CORS allow-list.** Origins come only from `CORS_ORIGINS` (no
  wildcard), `allow_credentials=False`, limited methods and headers.
- **Upload validation by decoding, not just extension/MIME.** Extension
  allow-list (`ALLOWED_EXTENSIONS`), size limit streamed in 1 MiB chunks
  (`MAX_UPLOAD_MB`, 413 `UPLOAD_TOO_LARGE`), non-empty check, then an OpenCV
  decode check (first frame readable, FPS > 0, frame count > 0, duration
  <= `MAX_DURATION_S`). Validation failures return 400 `INVALID_VIDEO`.
- **Server-generated paths, no user filenames in filesystem paths.** Uploads are
  stored as `uploads/{uuid}.mp4`; the client filename is stored only as
  database metadata (truncated to 255 chars). Evidence files use
  `{job_id}/evidence/frame_{frame_index}.jpg`.
- **Path traversal guards.** Job ids must parse as UUIDs before any database or
  filesystem use (`_safe_job_id` → 404 otherwise). Evidence names are reduced to
  a basename and sanitized. The upload reference used on DELETE must have the
  exact server-generated `{uuid}.mp4` basename; parent paths and unexpected
  names are ignored. Evidence signed URLs are generated server-side only.
- **No shell or dynamic code execution.** No `subprocess`, `os.system`,
  `os.popen`, `eval`, or `exec` with user input anywhere in the backend.
- **Safe error shape.** Every error is
  `{"error": {"code": "<SAFE_CODE>", "message": "<safe message>"}}`. Responses
  never contain stack traces, SQL, secrets, or internal file paths; unexpected
  exceptions log server-side and return generic 500 `INTERNAL_ERROR`.
- **Request-ID and job correlation in logs.** HTTP middleware accepts a safe
  `X-Request-Id` (otherwise generates one), stores it in a ContextVar, returns
  it in the `X-Request-Id` response header, and emits request logs. The
  detection pipeline binds the job id for its logs. Log records carry
  `request_id` and `job_id` attributes. Logs are server-side only.
- **Uploads cleanup.** The uploaded `uploads/{uuid}.mp4` file is deleted after
  processing (success or failure), immediately on any upload error, and on
  `DELETE /api/v1/inspections/{job_id}`.
- **Outputs retention.** `OUTPUT_RETENTION_DAYS` (default 7, `0` disables) is a
  simple age-based sweep of `outputs/` entries run on startup and after each
  processed job (`app/utils/retention.py`). Symlinks and unreadable entries are
  skipped.
- **DELETE cleanup.** Removes the job row, related detections and GPS samples
  (database cascade), stored evidence objects in the `evidence` bucket,
  `outputs/{job_id}/`, and the local upload if it still exists.
- **Git ignores for sensitive/heavy artefacts.** `.env`, `uploads/`, `outputs/`,
  `ml/weights/`, `data/`, `datasets/`, `*.zip`, `*.mp4`, `*.pt` are ignored at
  both the repository root and `backend/`. Datasets must never be committed.
- **Local fallback is labelled and local-only.** When Supabase is not configured
  or a call fails, the repository writes `outputs/{job_id}/results.json` with
  `"fallback": true` and logs a warning. Fallback is a prototype reliability
  measure, not a substitute for database security.

## Not enforced (known gaps before public deployment)

- **No authentication or authorization.** All endpoints are open to anyone who
  can reach the server: upload, GPS attach, read, and DELETE. Add
  authentication/authorization before exposing the API publicly.
- **RLS not enabled; policies not written.** `backend/schema.sql` only contains a
  commented note. Tables live in the `public` schema and are reachable through
  Supabase PostgREST with the `anon` key unless RLS is enabled with explicit
  policies. Do not expose the `anon` key to clients that talk to these tables;
  keep the frontend on this backend API only.
- **No rate limiting or abuse throttling** on uploads or other endpoints.
- **No malware/content scanning** of uploaded media beyond OpenCV decoding.
- **No TLS termination** in the app; deploy behind HTTPS.
- **No persistent audit log** and no log retention policy configured for stdout
  logs (request/job correlation exists, persistence is deployment-side).
- **No encryption at rest for local fallback files** or local evidence copies.
- **Retention is best-effort age-based only.** It is not a compliance-grade
  deletion guarantee; interrupted runs or filesystem errors may leave files.
- **Orphaned uploads after a crash are not swept**; cleanup covers normal
  processing, failures, and DELETE only.
- **Evidence signed URLs are bearer links** with a default 1-hour expiry; anyone
  holding a URL can fetch the image until it expires.
- **Service-role key exposure requires rotation:** if the key is ever leaked,
  rotate it in Supabase and update `.env`; never ship it to any client.
- **No PII handling or multi-tenant isolation** design; one shared backend
  identity owns all jobs.
