-- =============================================================================
-- PS08 Road Damage Detection Backend — Supabase PostgreSQL schema
-- Run this in the Supabase SQL editor (or via psql) on a fresh project.
-- All tables are backend-owned; the frontend never talks to the DB directly.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- inspection_jobs: one row per uploaded video / inspection job
-- -----------------------------------------------------------------------------
create table if not exists inspection_jobs (
    id                  uuid primary key default gen_random_uuid(),
    created_at          timestamptz not null default now(),
    status              text not null default 'queued'
                        check (status in ('queued', 'processing', 'completed', 'failed')),
    original_filename   text,                       -- display metadata only, never used as a path
    video_storage_path  text,                       -- path/key of the uploaded video while queued/processing
    model_version       text,
    frame_sampling_fps  double precision check (frame_sampling_fps is null or frame_sampling_fps > 0),
    error_code          text                        -- safe error code when status = 'failed'
);

-- -----------------------------------------------------------------------------
-- detections: one row per raw YOLO detection (deduplicated via cluster_id)
-- -----------------------------------------------------------------------------
create table if not exists detections (
    id                     uuid primary key default gen_random_uuid(),
    job_id                 uuid not null references inspection_jobs (id) on delete cascade,
    class_code             text not null,
    confidence             double precision not null check (confidence >= 0 and confidence <= 1),
    frame_index            integer not null check (frame_index >= 0),
    video_timestamp_ms     bigint not null check (video_timestamp_ms >= 0),
    bbox_x1                double precision not null,
    bbox_y1                double precision not null,
    bbox_x2                double precision not null,
    bbox_y2                double precision not null,
    evidence_storage_path  text,
    cluster_id             text,
    latitude               double precision check (latitude is null or (latitude >= -90 and latitude <= 90)),
    longitude              double precision check (longitude is null or (longitude >= -180 and longitude <= 180)),
    gps_accuracy_m         double precision check (gps_accuracy_m is null or gps_accuracy_m >= 0),
    score                  double precision not null default 0 check (score >= 0),
    priority               text not null default 'LOW' check (priority in ('HIGH', 'MEDIUM', 'LOW')),
    constraint detections_bbox_order check (bbox_x2 > bbox_x1 and bbox_y2 > bbox_y1)
);

-- -----------------------------------------------------------------------------
-- gps_samples: timestamped GPS points attached to a job (for location matching)
-- -----------------------------------------------------------------------------
create table if not exists gps_samples (
    id            uuid primary key default gen_random_uuid(),
    job_id        uuid not null references inspection_jobs (id) on delete cascade,
    timestamp_ms  bigint not null check (timestamp_ms >= 0),
    latitude      double precision not null check (latitude >= -90 and latitude <= 90),
    longitude     double precision not null check (longitude >= -180 and longitude <= 180),
    accuracy_m    double precision not null check (accuracy_m >= 0)
);

-- -----------------------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_detections_job_id
    on detections (job_id);
create index if not exists idx_detections_job_id_video_timestamp_ms
    on detections (job_id, video_timestamp_ms);
create index if not exists idx_gps_samples_job_id
    on gps_samples (job_id);
create index if not exists idx_gps_samples_job_id_timestamp_ms
    on gps_samples (job_id, timestamp_ms);

-- -----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) NOTE
-- Supabase exposes tables over its public REST API (PostgREST) using the anon
-- and service-role keys. If any table is reachable through that API, enable RLS
-- and write explicit policies per operation. The backend uses the service-role
-- key, which bypasses RLS, so RLS is defence in depth only — the backend must
-- still enforce authorization itself.
--
-- Example (uncomment and write real policies when tables are exposed):
--   alter table inspection_jobs enable row level security;
--   alter table detections enable row level security;
--   alter table gps_samples enable row level security;
--   -- then: create policy <name> on <table> for select/insert/... to <role> using (...);
-- Until such policies exist, do NOT expose these tables with the anon key.
-- -----------------------------------------------------------------------------
