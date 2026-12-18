# 04 — Database Schema

Status: `PENDING` — no tables exist. This document defines the conventions and the templates that the schema must follow once requirements exist.

Engine: Supabase (PostgreSQL). Everything here is a rule or a template; no table is approved until it has a requirement ID from `docs/01_PROJECT_REQUIREMENTS.md` and a task in `TASKS.md`.

---

## 1. Rules

1. Every table traces to at least one requirement ID. A table without a requirement reference is not created.
2. No table, column, or policy is invented to "keep options open".
3. Migrations are forward-only and ordered. An applied migration is never edited; a correction is a new migration.
4. Row-level security is enabled on every table that holds user-facing data, with an explicit policy per table.
5. The backend uses parameterised queries only. No string-concatenated SQL, ever.
6. The backend connects through the pooled connection string, not a per-request direct connection.
7. Dropping a table or a column requires explicit approval from the project owner.

---

## 2. Naming Conventions

| Object | Convention | Example |
| --- | --- | --- |
| Table | `snake_case`, singular noun | `user_profile` |
| Column | `snake_case` | `created_at` |
| Primary key | `id` | `id` |
| Foreign key | `<referenced_table>_id` | `user_profile_id` |
| Boolean | `is_` / `has_` prefix | `is_active` |
| Timestamp | `_at` suffix | `updated_at` |
| Enum-like column | explicit name, not `type` | `assessment_status` |
| Index | `idx_<table>_<columns>` | `idx_user_profile_email` |
| Unique constraint | `uq_<table>_<columns>` | `uq_user_profile_email` |
| Check constraint | `ck_<table>_<rule>` | `ck_user_profile_email_format` |
| Migration file | `NNNN_<verb>_<subject>.sql` | `0001_create_user_profile.sql` |

Reserved words and plurals are avoided to prevent quoting errors.

---

## 3. Column Standards

| Concern | Standard |
| --- | --- |
| Primary key | `id uuid primary key default gen_random_uuid()` |
| Timestamps | `timestamptz`, never `timestamp` without zone |
| Creation and update | `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` |
| Soft delete | Only if a requirement needs history; use `deleted_at timestamptz null` and filter in the repository layer |
| Money | `numeric(12,2)`; never floating point |
| Free text | `text` with a length or format check at the API boundary |
| Enumerations | `text` with a `check` constraint, or a lookup table if the values change at runtime |
| Personal data | Only fields the requirement names; no speculative collection |
| Foreign key | Always declared, with explicit `on delete` behaviour |

---

## 4. Relationship Rules

- One-to-many: foreign key on the many side, indexed.
- Many-to-many: explicit join table with a composite unique constraint.
- Every foreign key states its delete behaviour (`restrict`, `cascade`, or `set null`) deliberately.
- No cyclic hard dependencies without documented justification.

---

## 5. Indexing Rules

- Index every foreign key column.
- Index columns used in documented filters and sorts.
- Add unique indexes for real uniqueness rules, not for convenience.
- Do not add indexes speculatively; each index is justified in the task that creates it.
- Review the demo's read patterns before adding composite indexes.

---

## 6. Schema Documentation Template

Fill one block per table. Do not leave a block with `PENDING` fields unresolved once the table is approved.

```markdown
### <table_name>

- **Requirement IDs:** FR-###, FR-###
- **Purpose:** <one sentence>
- **Owner module:** <backend service or repository>
- **Estimated rows in demo:** <number>

| Column | Type | Null | Default | Constraint | Notes |
| --- | --- | --- | --- | --- | --- |
| id | uuid | no | gen_random_uuid() | pk | |
| created_at | timestamptz | no | now() | | |
| updated_at | timestamptz | no | now() | | |

**Relationships**

| Relation | Target | Delete behaviour |
| --- | --- | --- |
| <fk column> | <table.column> | restrict / cascade / set null |

**Indexes**

| Name | Columns | Kind | Reason |
| --- | --- | --- | --- |

**RLS policies**

| Policy | Operation | Role | Rule |
| --- | --- | --- | --- |
```

---

## 7. Entity Relationship Diagram Template

```mermaid
erDiagram
    TABLE_A ||--o{ TABLE_B : "has many"

    TABLE_A {
        uuid id PK
        timestamptz created_at
    }

    TABLE_B {
        uuid id PK
        uuid table_a_id FK
    }
```

Render the real diagram only after the tables are approved. A diagram that disagrees with the table blocks above is a defect.

---

## 8. Row-Level Security Policy Template

Enable RLS first, then add policies. A table with RLS enabled and no policy denies all access to non-owners, which is the safe default.

```sql
-- Template only. Not applied anywhere.
alter table <table_name> enable row level security;

create policy "<table_name>_select_own"
  on <table_name>
  for select
  to authenticated
  using (<owner_column> = auth.uid());

create policy "<table_name>_insert_own"
  on <table_name>
  for insert
  to authenticated
  with check (<owner_column> = auth.uid());
```

Rules:

- `for all` is avoided; separate policies per operation are clearer.
- Service role bypasses RLS. Therefore the backend must still enforce authorization itself; RLS is defence in depth.
- A policy that grants public write access requires explicit approval and a comment in the migration.

---

## 9. Access Model

| Caller | Credential | Allowed operations |
| --- | --- | --- |
| Backend (Render) | Service role key or pooled connection string from environment | Full access required by the application; authorization enforced in the service layer |
| Frontend (Vercel) | None directly, or anon key under RLS if a requirement explicitly needs direct reads | Reads only what RLS permits; never writes with privileged credentials |
| Operator (owner) | Supabase dashboard | Administration and migrations during development |

The frontend must never receive the service role key, the database password, or any connection string.

---

## 10. Migration Workflow

1. Write the migration as a new numbered file; never edit an applied file.
2. Apply it locally first and verify the affected endpoints or queries.
3. Apply it to the demo database before the demo build; record the applied timestamp in the task report.
4. Keep a rollback note in the task report. If no safe rollback exists, state that explicitly and take a backup first.
5. Record data-shape changes in `PROJECT_MEMORY.md`.

---

## 11. Connection Strategy

- The backend uses the Supabase pooler connection string for serverless-style or limited-connection deployments.
- The connection is created once per process and reused; no connection per request.
- `DATABASE_URL` holds the pooled string and is required at startup.
- Connection errors surface as the documented `503` error, not as a generic `500`, so the frontend can show a retryable message.

---

## 12. Current Schema State

| Item | State |
| --- | --- |
| Tables | none |
| Migrations | none |
| RLS policies | none |
| Seed data | none |
| ERD | not produced |

This table is updated in T-006 and after every migration-bearing task.

---

## 13. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created as a conventions and template document; no schema approved | Documentation setup |
