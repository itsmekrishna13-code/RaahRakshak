# 10 — Development Phases

Status: Phase 0 `IN PROGRESS`. The phase plan below is fixed; task IDs map to `TASKS.md` and phase states are mirrored in `PROGRESS.md`.

The order is deliberate. Do not start a phase before the previous gate is met. Under hackathon time pressure the correct response to a slipping schedule is to cut scope, not to skip a gate.

---

## 1. Phase Overview

| Phase | Name | Tasks | Exit gate |
| --- | --- | --- | --- |
| 0 | Environment and documentation | T-001 | Documentation complete, no invented content, no code |
| 1 | Requirements and stack decisions | T-002, T-003, T-004 | Requirements approved; both stacks chosen with rationale |
| 2 | Architecture, data model, API contract | T-005, T-006, T-007 | Schema, policies, and endpoint registry approved |
| 3 | Backend implementation | T-008, T-010 | Backend deploys and passes its API checks |
| 4 | Frontend implementation | T-009, T-011 | Frontend deploys and reaches the backend |
| 5 | Integration and end-to-end verification | T-012 | One vertical slice works end to end |
| 6 | Deployment and demo preparation | T-013, T-014 | Demo runs from clean state; documentation frozen |

---

## 2. Phase 0 — Environment and Documentation

**Goal:** A repository any agent can read and continue without chat history.

**Deliverables:** root documents, `docs/01`–`docs/10`, report system, `.env.example`, task board.

**Exit gate:**

- All documentation files exist and describe their purpose, rules, or templates.
- Unknown project specifics are marked `PENDING`.
- No application code, schema, endpoint, or deployment configuration exists.
- No secret appears anywhere.

**State:** `IN PROGRESS` — documentation exists; the phase closes when T-002 begins.

---

## 3. Phase 1 — Requirements and Stack Decisions

**Goal:** Convert the problem statement into testable requirements and choose the stacks that satisfy them.

**Tasks:**

1. T-002 — analyse the statement, fill `docs/01_PROJECT_REQUIREMENTS.md`, resolve or record open questions.
2. T-003 — compare at least two backend candidates, choose one, record run and build commands for Render.
3. T-004 — compare frontend candidates, choose one, record build output and variable naming for Vercel.

**Exit gate:**

- Every `MUST` requirement is numbered and individually testable.
- In-scope and out-of-scope are stated explicitly.
- Backend language, framework, package manager, and API style are recorded as decisions.
- Frontend framework, styling approach, and build settings are recorded.
- Every open question is answered or explicitly parked with an owner decision.

**Anti-pattern:** choosing a stack because it is familiar when a requirement clearly needs something else. Record the comparison, not just the winner.

---

## 4. Phase 2 — Architecture, Data Model, API Contract

**Goal:** Agree on the database, the contract, and the boundaries before writing feature code.

**Tasks:**

1. T-005 — create the Supabase project; record variable names only.
2. T-006 — write the initial schema, indexes, and RLS policies, each traced to a requirement.
3. T-007 — write the endpoint contract: methods, paths, auth, request and response shapes, error codes, CORS.

**Exit gate:**

- Every table traces to a requirement ID.
- RLS is enabled with an explicit policy per table.
- Every endpoint in the registry has a full specification.
- One envelope and one error format are used everywhere.
- The migration order is documented.

**Rule:** no endpoint is implemented before it appears in the registry.

---

## 5. Phase 3 — Backend Implementation

**Goal:** A deployable backend that honours the contract.

**Tasks:**

1. T-008 — scaffold the backend with configuration loading, the error envelope, and the health endpoint only.
2. T-010 — deploy to Render, verify the health endpoint publicly, configure environment variables in the dashboard.

**Exit gate:**

- Local start command documented and working.
- Health endpoint returns the documented envelope.
- Unknown routes return the documented error shape.
- Deployment is public and verified.
- No business logic and no business tables yet.

---

## 6. Phase 4 — Frontend Implementation

**Goal:** A deployable frontend shell that talks to the deployed backend.

**Tasks:**

1. T-009 — scaffold the frontend with the API client, configuration loading, and a health-check screen.
2. T-011 — deploy to Vercel, configure the API base URL, fix CORS for the deployed origin, verify connectivity.

**Exit gate:**

- Frontend builds and deploys.
- API base URL comes from configuration.
- Success and failure states both render.
- CORS works for the deployed origin only.
- No console errors.

---

## 7. Phase 5 — Integration and End-to-End Verification

**Goal:** One complete user-visible capability across database, backend, and frontend.

**Task:** T-012 — implement the first vertical slice.

**Exit gate:**

- Slice scope was written into the task before implementation.
- Data persists and survives a reload.
- Validation and errors match the contract.
- Only the approved slice exists; no adjacent "while we are here" features.

**Scope rule:** one slice. If the slice cannot be completed within the budget, reduce the slice, not the quality bar.

---

## 8. Phase 6 — Deployment and Demo Preparation

**Goal:** The judged scenario runs reliably from a clean state.

**Tasks:**

1. T-013 — full test pass and demo dry run.
2. T-014 — final documentation, reports, and handoff freeze.

**Exit gate:**

- Every documented test suite ran with recorded output.
- The demo path completes without manual repair from a clean database and a clean browser.
- Every `MUST` requirement is `VERIFIED`.
- No `PENDING` item remains unexplained.
- No secret exists in the repository or the frontend bundle.
- Handoff documents match the shipped state.

---

## 9. Scope Control Under Time Pressure

When time runs short, in this order:

1. Cut `COULD` requirements.
2. Cut `SHOULD` requirements.
3. Narrow the vertical slice.
4. Never cut: validation, authorization, error handling, the deployed demo path, the task report.

A smaller working system scores better than a larger broken one, and an undocumented system cannot be continued by the next agent or judged fairly.

---

## 10. Phase Transition Procedure

1. Confirm every exit-gate item with recorded evidence.
2. Update `PROGRESS.md` with the phase state.
3. Update `PROJECT_MEMORY.md` with the new architecture and task state.
4. Update `HANDOFF.md` with the next exact action.
5. Only then set the next task to `IN PROGRESS`.

---

## 11. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created; phase plan aligned with TASKS.md | Documentation setup |
