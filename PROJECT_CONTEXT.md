# Project Context

This document explains why the repository exists, what is fixed, what is unknown, and what must not be assumed. It changes rarely; status changes belong in `PROJECT_MEMORY.md`.

---

## 1. Project Overview

| Field | Value |
| --- | --- |
| Project name | `PENDING` |
| Event | Hackathon |
| Team / owner | Project owner (single decision maker) |
| Build window | `PENDING` |
| Problem statement | `NOT RELEASED` |
| Current repository purpose | Reusable documentation and working system only — no application code |

---

## 2. Current Situation

The hackathon problem statement has not been released. Therefore:

- Requirements are unknown.
- Data model is unknown.
- Endpoints are unknown.
- Screens are unknown.
- Backend language and framework are intentionally undecided.
- Frontend framework is intentionally undecided.

The only work permitted in this state is preparation: documentation, conventions, task scaffolding, and environment/secret conventions.

---

## 3. Fixed Decisions (Do Not Change Without Approval)

1. **AI coding environment:** OpenCode.
2. **Coding workflow:** Superpowers-style disciplined workflow — understand, brainstorm, plan, design, decompose into tasks, implement incrementally, test, review, document.
3. **Database:** Supabase (PostgreSQL).
4. **Backend deployment:** Render.
5. **Frontend deployment:** Vercel.
6. **Application shape:** two separate applications — a frontend and a backend — connected only through an HTTP API.
7. **Documentation language:** professional English.
8. **No secrets in the repository:** environment variables only, names documented in `.env.example`.

---

## 4. Explicitly Undecided

| Decision | Rule |
| --- | --- |
| Backend language and framework | Choose only after reading the problem statement and non-functional constraints (real-time needs, file processing, ML inference, latency, team familiarity). Record the rationale in `docs/02_TECH_STACK.md`. |
| Frontend framework or plain HTML/CSS/JS | Same rule as above. |
| API style (REST / RPC / GraphQL) | Default assumption is REST unless requirements justify otherwise. Decision must be recorded. |
| Authentication approach | Depends on requirements. Supabase Auth is the default candidate. |
| Hosting tiers, paid services | Not decided. No paid service may be added without approval. |

---

## 5. Constraints That Always Apply

- **Hackathon time pressure:** scope must stay small. Prefer fewer features that fully work over many that half work.
- **Free tiers:** Supabase, Render, and Vercel free plans have cold starts, connection limits, and build limits. Architecture must tolerate this.
- **Serverless style frontend:** the frontend is static or server-rendered on Vercel and must not hold privileged credentials.
- **Demo reliability:** the system must be demonstrable from a clean browser and a clean database.
- **Documentation-first:** no code without an approved task entry in `TASKS.md`.

---

## 6. Open Questions

Track unresolved inputs here. Each must be answered before the related task can start.

| ID | Question | Needed by | Status |
| --- | --- | --- | --- |
| Q-01 | What is the exact problem statement and its evaluation criteria? | Phase 1 | OPEN |
| Q-02 | Who are the target users and what is the primary user journey? | Phase 1 | OPEN |
| Q-03 | What data must be stored and for how long? | Phase 2 | OPEN |
| Q-04 | Which non-functional constraints matter (latency, concurrency, offline, mobile)? | Phase 1 | OPEN |
| Q-05 | Is real-time behaviour required (websockets, live updates)? | Phase 2 | OPEN |
| Q-06 | Are external APIs, AI models, or third-party services required? | Phase 2 | OPEN |
| Q-07 | Is authentication required, or is anonymous use acceptable? | Phase 2 | OPEN |
| Q-08 | What is the demo deadline and the submission format? | Phase 1 | OPEN |

---

## 7. Anti-Assumptions

Do not invent any of the following, ever:

- A project name, tagline, or branding.
- A domain model, table, or column.
- An endpoint, its payload, or its status codes.
- A screen, flow, or navigation structure.
- A user role that was not specified.
- A metric, KPI, or admin dashboard.
- A production URL, API key, project reference, or connection string.

If a document needs one of these and it is unknown, write `PENDING` and link the open question ID.
