# Handoff Brief

This file lets a different AI model continue the work without reading any chat history. It must be updated whenever a task is completed or work changes hands.

**Last updated:** 2026-12-09
**Reason for update:** T-001 documentation system completed; no active work in progress.

---

## 1. Project Overview

Hackathon project. The problem statement has not been released yet. This repository currently contains only a documentation and workflow system — no application code, no database, no deployment.

Fixed constraints: OpenCode as the coding environment, Superpowers-style disciplined workflow, Supabase (PostgreSQL) as the database, backend on Render, frontend on Vercel, frontend and backend as separate applications connected through an HTTP API.

Backend language/framework and frontend framework are deliberately undecided until requirements exist.

---

## 2. Current Project Status

- Application code: none
- Database: not created
- Deployments: not configured
- Documentation: complete and internally consistent
- Ready to start: requirement analysis as soon as the problem statement arrives

---

## 3. Current Phase

**Phase 0 — Environment and documentation.** State: `IN PROGRESS` (the only remaining Phase 0 work is triggered by the problem statement).

---

## 4. Last Completed Task

**T-001 — Create hackathon documentation system**
Report: `docs/reports/TASK-001.md`
Outcome: all required root and `docs/` files exist, are filled with purpose, rules, and reusable templates, and contain no invented project specifics.

---

## 5. Current Task

**None.** No task is `IN PROGRESS`.

Next task to start: **T-002 — Analyse problem statement and capture requirements**, blocked only by the problem statement not yet being released.

---

## 6. Files Created

```
AGENTS.md
README.md
PROJECT_CONTEXT.md
PROJECT_MEMORY.md
TASKS.md
PROGRESS.md
HANDOFF.md
.env.example
docs/01_PROJECT_REQUIREMENTS.md
docs/02_TECH_STACK.md
docs/03_SYSTEM_ARCHITECTURE.md
docs/04_DATABASE_SCHEMA.md
docs/05_BACKEND_API.md
docs/06_FRONTEND_INTEGRATION.md
docs/07_SECURITY.md
docs/08_DEPLOYMENT.md
docs/09_TESTING.md
docs/10_DEVELOPMENT_PHASES.md
docs/reports/README.md
docs/reports/TASK_REPORT_TEMPLATE.md
docs/reports/TASK-001.md
```

## 7. Files Modified

None during the initial pass. In the completion pass, `PROGRESS.md` received one addendum entry and this file received this note. All other root documents and `docs/01`–`docs/02` were read and preserved unchanged.

---

## 8. Important Implementation Details

Even though no code exists, the following conventions are already binding:

- **Response envelope** and **error format** are defined in `docs/05_BACKEND_API.md`. Both applications must follow them exactly.
- **Secrets:** only variable names are documented in `.env.example`. No real values exist anywhere in the repository.
- **Access control:** the backend is the only component allowed to use privileged Supabase credentials. The frontend uses the backend API, never the service role key.
- **Conventions for names:** database naming, API path style, and environment variable naming are described in `docs/04_DATABASE_SCHEMA.md`, `docs/05_BACKEND_API.md`, and `.env.example`.
- **Language:** repository content in professional English; chat in simple Hinglish.
- **Task discipline:** one task at a time, each with acceptance criteria and a report under `docs/reports/`.

---

## 9. Known Issues

None. No application exists to have defects.

Known constraints to keep in mind later:

- Render free tier cold starts will make the first request slow; the frontend must show a loading state rather than a failure.
- Supabase free tier has connection limits; the backend should pool connections rather than open one per request.

---

## 10. Testing Status

Nothing to test yet. Test strategy, commands to be filled at implementation time, and checklists are prepared in `docs/09_TESTING.md`. The only verification performed so far is the documentation consistency check recorded in `docs/reports/TASK-001.md`.

---

## 11. Next Exact Action

1. Wait for the problem statement.
2. When it arrives, read `AGENTS.md`, `PROJECT_CONTEXT.md`, `PROJECT_MEMORY.md`, `TASKS.md`, and this file.
3. Set T-002 to `IN PROGRESS` in `TASKS.md`.
4. Fill `docs/01_PROJECT_REQUIREMENTS.md` with numbered, testable requirements taken only from the statement.
5. Answer or keep open the questions Q-01 to Q-08 in `PROJECT_CONTEXT.md`.
6. Write `docs/reports/TASK-002.md` and update `PROJECT_MEMORY.md`, `PROGRESS.md`, and this file.

Do not write application code before T-002 and the stack decisions (T-003, T-004) are completed.

---

## 12. Documentation To Read

| Order | File | Why |
| --- | --- | --- |
| 1 | `AGENTS.md` | Binding rules, workflow, definition of done |
| 2 | `PROJECT_CONTEXT.md` | Fixed constraints and open questions |
| 3 | `PROJECT_MEMORY.md` | Current state and decisions |
| 4 | `TASKS.md` | What to do next |
| 5 | `docs/01_PROJECT_REQUIREMENTS.md` | Requirements status |
| 6 | `docs/10_DEVELOPMENT_PHASES.md` | Order of work and gates |
| 7 | `docs/03_SYSTEM_ARCHITECTURE.md` | Boundaries before any code |
| 8 | `docs/09_TESTING.md` | How to verify |
