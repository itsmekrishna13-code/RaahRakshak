# Tasks

Authoritative task board. One task at a time. Statuses: `NOT STARTED`, `IN PROGRESS`, `BLOCKED`, `COMPLETED`.

Rules:

- A task may start only when every dependency is `COMPLETED`.
- A task is `COMPLETED` only when its acceptance criteria are individually verified and a report exists in `docs/reports/TASK-XXX.md`.
- Keep tasks small enough to finish and verify in a single work session.

---

## Board Summary

| Task ID | Title | Depends on | Status |
| --- | --- | --- | --- |
| T-001 | Create hackathon documentation system | — | COMPLETED |
| T-002 | Analyse problem statement and capture requirements | T-001 | NOT STARTED |
| T-003 | Select and record backend language and framework | T-002 | NOT STARTED |
| T-004 | Select and record frontend approach | T-002 | NOT STARTED |
| T-005 | Create Supabase project and record environment variable names | T-002 | NOT STARTED |
| T-006 | Produce initial database schema and RLS policy draft | T-005 | NOT STARTED |
| T-007 | Produce API contract for the initial endpoint set | T-003, T-006 | NOT STARTED |
| T-008 | Scaffold backend application skeleton (health endpoint only) | T-003, T-007 | NOT STARTED |
| T-009 | Scaffold frontend application skeleton (shell page only) | T-004, T-007 | NOT STARTED |
| T-010 | Deploy backend skeleton to Render and verify health endpoint | T-008 | NOT STARTED |
| T-011 | Deploy frontend skeleton to Vercel and verify API connectivity | T-009, T-010 | NOT STARTED |
| T-012 | Implement first end-to-end vertical slice | T-007, T-010, T-011 | NOT STARTED |
| T-013 | Full test pass and demo dry run | T-012 | NOT STARTED |
| T-014 | Final documentation, reports, and handoff freeze | T-013 | NOT STARTED |

---

## Task Detail

### T-001 — Create hackathon documentation system

- **Status:** COMPLETED
- **Objective:** Establish the reusable documentation, rules, task, and reporting system required before the problem statement arrives.
- **Dependencies:** none
- **Expected files:** `AGENTS.md`, `README.md`, `PROJECT_CONTEXT.md`, `PROJECT_MEMORY.md`, `TASKS.md`, `PROGRESS.md`, `HANDOFF.md`, `.env.example`, `docs/01`–`docs/10`, `docs/reports/README.md`, `docs/reports/TASK_REPORT_TEMPLATE.md`, `docs/reports/TASK-001.md`
- **Acceptance criteria:**
  1. All listed files exist at the exact paths.
  2. Every document contains its purpose, rules, or reusable template content — no empty placeholders left as bare headers.
  3. All project-specific unknowns are marked `PENDING`.
  4. No application code, schema, endpoint, or deployment configuration is created.
  5. No secret values appear in any file.
  6. Cross-document references resolve to files that exist.
- **Verification:** File inventory check plus content and consistency checks; recorded in `docs/reports/TASK-001.md`.
- **Report:** `docs/reports/TASK-001.md`

---

### T-002 — Analyse problem statement and capture requirements

- **Status:** NOT STARTED
- **Objective:** Convert the released hackathon problem statement into explicit, testable requirements.
- **Dependencies:** T-001
- **Expected files:** `docs/01_PROJECT_REQUIREMENTS.md`, `PROJECT_CONTEXT.md` (open questions), `PROJECT_MEMORY.md`
- **Acceptance criteria:**
  1. Problem statement summary is recorded verbatim in substance, not paraphrased into assumptions.
  2. Functional requirements are numbered and testable.
  3. Non-functional requirements and evaluation criteria are listed.
  4. In-scope and out-of-scope sections are explicit.
  5. Every remaining ambiguity is listed as an open question with an ID.
  6. No implementation detail is invented.
- **Verification:** Read-back review of the document against the statement; open questions count recorded.
- **Report:** `docs/reports/TASK-002.md`

---

### T-003 — Select and record backend language and framework

- **Status:** NOT STARTED
- **Objective:** Choose the backend stack based on requirement constraints and record the decision with rationale.
- **Dependencies:** T-002
- **Expected files:** `docs/02_TECH_STACK.md`, `PROJECT_MEMORY.md`
- **Acceptance criteria:**
  1. At least two candidate stacks are compared against the requirement constraints.
  2. The selected stack is recorded with version, package manager, and run commands.
  3. Render compatibility is confirmed against the documented deployment approach.
  4. Rationale and rejected alternatives are recorded as a decision entry.
- **Verification:** Decision entry exists, references requirement IDs, and no alternatives remain ambiguous.
- **Report:** `docs/reports/TASK-003.md`

---

### T-004 — Select and record frontend approach

- **Status:** NOT STARTED
- **Objective:** Choose the frontend framework or plain-web approach and record the decision.
- **Dependencies:** T-002
- **Expected files:** `docs/02_TECH_STACK.md`, `docs/06_FRONTEND_INTEGRATION.md`, `PROJECT_MEMORY.md`
- **Acceptance criteria:**
  1. Candidates are compared against requirement and time constraints.
  2. Selected approach is recorded with version, build command, and output settings for Vercel.
  3. API base URL configuration strategy is documented.
- **Verification:** Decision entry exists and Vercel build settings are stated explicitly.
- **Report:** `docs/reports/TASK-004.md`

---

### T-005 — Create Supabase project and record environment variable names

- **Status:** NOT STARTED
- **Objective:** Provision the Supabase project and record only variable names and placeholders in the repository.
- **Dependencies:** T-002
- **Expected files:** `.env.example`, `docs/04_DATABASE_SCHEMA.md`, `PROJECT_MEMORY.md`
- **Acceptance criteria:**
  1. Supabase project exists and is reachable by the project owner.
  2. `.env.example` lists every required variable with placeholder values only.
  3. No real key, password, or project URL is committed or written into documentation.
  4. Connection method from the backend is documented.
- **Verification:** `.env.example` reviewed for real values (none present); connectivity confirmed by the owner, not by committing credentials.
- **Report:** `docs/reports/TASK-005.md`

---

### T-006 — Produce initial database schema and RLS policy draft

- **Status:** NOT STARTED
- **Objective:** Define tables, relationships, and access policies derived only from approved requirements.
- **Dependencies:** T-005
- **Expected files:** `docs/04_DATABASE_SCHEMA.md`
- **Acceptance criteria:**
  1. Every table traces to a requirement ID.
  2. Column types, nullability, defaults, and constraints are specified.
  3. Relationships and indexes are specified.
  4. RLS is enabled by default with explicit policy per table.
  5. Migration order is documented.
- **Verification:** Schema reviewed against requirements; no orphan table without a requirement reference.
- **Report:** `docs/reports/TASK-006.md`

---

### T-007 — Produce API contract for the initial endpoint set

- **Status:** NOT STARTED
- **Objective:** Define the exact request and response contract the frontend and backend will both implement.
- **Dependencies:** T-003, T-006
- **Expected files:** `docs/05_BACKEND_API.md`, `docs/06_FRONTEND_INTEGRATION.md`
- **Acceptance criteria:**
  1. Every endpoint lists method, path, auth requirement, request schema, success response, and error responses.
  2. A single response envelope and a single error format are defined.
  3. The endpoint registry table is complete.
  4. CORS origin rules are stated per environment.
- **Verification:** Contract reviewed for internal consistency; every endpoint maps to at least one requirement.
- **Report:** `docs/reports/TASK-007.md`

---

### T-008 — Scaffold backend application skeleton (health endpoint only)

- **Status:** NOT STARTED
- **Objective:** Create the minimum runnable backend with a health endpoint and configuration loading.
- **Dependencies:** T-003, T-007
- **Expected files:** backend project files (paths decided in T-003), `docs/05_BACKEND_API.md`
- **Acceptance criteria:**
  1. Backend starts locally with documented command.
  2. Health endpoint returns the documented envelope.
  3. Configuration is read from environment variables only.
  4. Unknown routes return the documented error format.
  5. No business logic and no tables are added.
- **Verification:** Local start plus request/response evidence recorded in the report.
- **Report:** `docs/reports/TASK-008.md`

---

### T-009 — Scaffold frontend application skeleton (shell page only)

- **Status:** NOT STARTED
- **Objective:** Create the minimum runnable frontend shell that can call the backend health endpoint.
- **Dependencies:** T-004, T-007
- **Expected files:** frontend project files (paths decided in T-004), `docs/06_FRONTEND_INTEGRATION.md`
- **Acceptance criteria:**
  1. Frontend builds and runs locally with documented command.
  2. API base URL comes from an environment variable.
  3. Health check call succeeds and renders success and failure states.
  4. No feature screens are added.
- **Verification:** Build output plus manual call evidence recorded in the report.
- **Report:** `docs/reports/TASK-009.md`

---

### T-010 — Deploy backend skeleton to Render and verify health endpoint

- **Status:** NOT STARTED
- **Objective:** Get the backend reachable on Render with correct environment configuration.
- **Dependencies:** T-008
- **Expected files:** `docs/08_DEPLOYMENT.md`
- **Acceptance criteria:**
  1. Service builds and deploys from the repository.
  2. Environment variables are set in the Render dashboard, not in the repository.
  3. Health endpoint responds successfully from a public URL.
  4. Deployment notes and verification evidence recorded.
- **Verification:** Public health endpoint response captured in the report.
- **Report:** `docs/reports/TASK-010.md`

---

### T-011 — Deploy frontend skeleton to Vercel and verify API connectivity

- **Status:** NOT STARTED
- **Objective:** Get the frontend reachable on Vercel and successfully calling the deployed backend.
- **Dependencies:** T-009, T-010
- **Expected files:** `docs/08_DEPLOYMENT.md`
- **Acceptance criteria:**
  1. Frontend builds and deploys successfully.
  2. Public frontend URL loads without console errors.
  3. Health check against the deployed backend succeeds from the deployed frontend.
  4. CORS is configured for the deployed origin only.
- **Verification:** Screenshot or response log recorded; CORS configuration documented.
- **Report:** `docs/reports/TASK-011.md`

---

### T-012 — Implement first end-to-end vertical slice

- **Status:** NOT STARTED
- **Objective:** Deliver one complete user-visible capability across database, backend, and frontend.
- **Dependencies:** T-007, T-010, T-011
- **Expected files:** as defined by the slice scope in this task before implementation starts
- **Acceptance criteria:**
  1. Slice scope is written here before implementation begins.
  2. Data persists in Supabase and is readable after reload.
  3. Validation and error responses match the contract.
  4. Only the approved slice is implemented.
- **Verification:** Manual end-to-end walkthrough plus automated tests where defined.
- **Report:** `docs/reports/TASK-012.md`

---

### T-013 — Full test pass and demo dry run

- **Status:** NOT STARTED
- **Objective:** Verify the complete demo path from a clean state.
- **Dependencies:** T-012
- **Expected files:** `docs/09_TESTING.md`, `docs/reports/TASK-013.md`
- **Acceptance criteria:**
  1. Every documented test suite runs with recorded results.
  2. Demo path runs end to end without manual fixes.
  3. Failures are listed with severity and owner decision.
- **Verification:** Actual command output pasted into the report.
- **Report:** `docs/reports/TASK-013.md`

---

### T-014 — Final documentation, reports, and handoff freeze

- **Status:** NOT STARTED
- **Objective:** Ensure the repository fully describes the shipped state.
- **Dependencies:** T-013
- **Expected files:** `README.md`, `PROJECT_MEMORY.md`, `PROGRESS.md`, `HANDOFF.md`, `docs/*`
- **Acceptance criteria:**
  1. Every completed task has a report.
  2. Memory, progress, and handoff documents match reality.
  3. No `PENDING` item remains unexplained.
  4. No secret exists anywhere in the repository.
- **Verification:** Full repository review checklist recorded.
- **Report:** `docs/reports/TASK-014.md`

---

## Adding a New Task

Use this block and insert it above, then add a row to the Board Summary:

```markdown
### T-XXX — <title>

- **Status:** NOT STARTED
- **Objective:** <one sentence, verifiable>
- **Dependencies:** <task IDs or "none">
- **Expected files:** <exact paths>
- **Acceptance criteria:**
  1. <individually testable criterion>
  2. <...>
- **Verification:** <exact command or manual step>
- **Report:** `docs/reports/TASK-XXX.md`
```
