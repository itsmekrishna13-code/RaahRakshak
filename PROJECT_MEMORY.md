# Project Memory

Living memory for this repository. Update after every meaningful change. Keep it concise, factual, and free of chat history.

**Last updated:** 2026-12-09
**Updated by:** Documentation setup task (T-001)

---

## 1. Project Overview

| Field | Value |
| --- | --- |
| Project name | `PENDING` |
| Event | Hackathon |
| Repository purpose | Shared development environment + documentation system until the problem statement is released |
| Application state | No application code exists |
| Documentation state | Complete and consistent |

---

## 2. Current Development Status

- Phase: **Phase 0 — Environment and documentation preparation**
- Phase state: `IN PROGRESS`
- Application: not started (`PENDING` problem statement)
- Backend: not started
- Frontend: not started
- Database: not created
- Deployments: not configured

---

## 3. Completed Phases

| Phase | Name | State |
| --- | --- | --- |
| — | none yet | — |

---

## 4. Completed Tasks

| Task ID | Title | Verified |
| --- | --- | --- |
| T-001 | Create hackathon documentation system | Yes — file presence and content checks recorded in `docs/reports/TASK-001.md` |

---

## 5. Current Architecture

Fixed shape, no components implemented yet:

```
Browser
  │  HTTPS
  ▼
Frontend application  (Vercel)  ── reads/writes only via the public backend API
  │  HTTPS + JSON
  ▼
Backend application   (Render)  ── holds all privileged credentials
  │  PostgreSQL wire protocol
  ▼
Supabase (PostgreSQL + Row Level Security)
```

Rules:

- The backend is the only component allowed to use privileged Supabase credentials.
- The frontend never talks to Supabase with a service role key or database password.
- All cross-application communication follows `docs/05_BACKEND_API.md`.

Details: `docs/03_SYSTEM_ARCHITECTURE.md`.

---

## 6. Important Technical Decisions

| ID | Decision | Rationale | Recorded in |
| --- | --- | --- | --- |
| D-001 | Separate frontend and backend applications connected by HTTP API | Fixed requirement; allows independent deploys on Vercel and Render | `docs/03_SYSTEM_ARCHITECTURE.md` |
| D-002 | Supabase (PostgreSQL) as the only database | Fixed requirement; managed Postgres with RLS and Auth | `docs/04_DATABASE_SCHEMA.md` |
| D-003 | Documentation in English, chat in Hinglish | Owner instruction; keeps repo professional and agent-friendly | `AGENTS.md` |
| D-004 | Backend language/framework left `PENDING` | Must be chosen from actual problem statement constraints | `docs/02_TECH_STACK.md` |
| D-005 | Documentation-first workflow; one task at a time | Reduces scope drift under hackathon time pressure | `AGENTS.md` |

---

## 7. Database Information

- Engine: Supabase (PostgreSQL)
- Project reference: `PENDING`
- Connection details: environment variables only (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`)
- Tables: none created
- Migrations: none
- RLS: not implemented
- Detail: `docs/04_DATABASE_SCHEMA.md`

---

## 8. API Implementation Status

- Contract defined: no
- Base URL: `PENDING`
- Endpoints implemented: 0
- Auth: `PENDING`
- Registry: empty table in `docs/05_BACKEND_API.md`

---

## 9. Known Bugs

None. No application code exists.

---

## 10. Pending Tasks

See `TASKS.md` for the authoritative list. Immediate pending work:

- T-002 Analyse the released problem statement and fill `docs/01_PROJECT_REQUIREMENTS.md` — `NOT STARTED`
- T-003 Decide backend stack and record rationale — `NOT STARTED`
- T-004 Decide frontend stack and record rationale — `NOT STARTED`
- T-005 Create the Supabase project and record environment variables — `NOT STARTED`

---

## 11. Important File Locations

| Purpose | Path |
| --- | --- |
| Agent rules | `AGENTS.md` |
| Entry point and map | `README.md` |
| Fixed constraints and unknowns | `PROJECT_CONTEXT.md` |
| Task board | `TASKS.md` |
| Progress log | `PROGRESS.md` |
| Handoff brief | `HANDOFF.md` |
| Requirements | `docs/01_PROJECT_REQUIREMENTS.md` |
| Stack | `docs/02_TECH_STACK.md` |
| Architecture | `docs/03_SYSTEM_ARCHITECTURE.md` |
| Database | `docs/04_DATABASE_SCHEMA.md` |
| API contract | `docs/05_BACKEND_API.md` |
| Frontend integration | `docs/06_FRONTEND_INTEGRATION.md` |
| Security | `docs/07_SECURITY.md` |
| Deployment | `docs/08_DEPLOYMENT.md` |
| Testing | `docs/09_TESTING.md` |
| Phases | `docs/10_DEVELOPMENT_PHASES.md` |
| Task reports | `docs/reports/` |
| Environment variable names | `.env.example` |

---

## 12. Next Development Action

Wait for the problem statement. When it arrives:

1. Run T-002: analyse the statement and complete `docs/01_PROJECT_REQUIREMENTS.md`.
2. Answer open questions Q-01 to Q-08 in `PROJECT_CONTEXT.md`.
3. Then run T-003 and T-004 to choose the stack before any code is written.
