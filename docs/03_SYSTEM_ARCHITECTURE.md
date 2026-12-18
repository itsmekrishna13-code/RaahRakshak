# 03 — System Architecture

Status: application shape is `FIXED`; components, layering, and layouts are `PENDING` until the problem statement and the stack decisions (T-003, T-004) exist.

This document defines the boundaries. When code is written, it must fit these boundaries. When it cannot, this document is corrected first, with approval, and the change is recorded in `PROJECT_MEMORY.md`.

---

## 1. Architectural Principles

1. **Two applications, one contract.** The frontend and the backend are independent deployables. The only coupling allowed is the HTTP API described in `docs/05_BACKEND_API.md`.
2. **The backend owns every privileged credential.** Database passwords, service role keys, and application secrets exist only in the backend runtime.
3. **Stateless request handling.** A backend instance must be able to serve any request. Session state lives in the database or in a signed token, never in process memory, because Render may restart or scale instances.
4. **Configuration from the environment.** No environment-specific value is compiled into source code.
5. **Demo reliability over elegance.** Only what the requirement set needs. Fewer moving parts survive a live demo.
6. **Explicit failure.** Every layer returns a defined error; no silent catches and no empty states in the demo path.

---

## 2. Component Overview

```
                        ┌──────────────────────────────┐
                        │           Browser            │
                        └───────────────┬──────────────┘
                                        │ HTTPS
                                        ▼
                        ┌──────────────────────────────┐
                        │  Frontend application        │
                        │  Host: Vercel                │
                        │  Holds: public config only   │
                        └───────────────┬──────────────┘
                                        │ HTTPS + JSON
                                        │ (single API contract)
                                        ▼
                        ┌──────────────────────────────┐
                        │  Backend application         │
                        │  Host: Render                │
                        │  Holds: all secrets          │
                        │  Validation + authorization  │
                        └───────────────┬──────────────┘
                                        │ PostgreSQL protocol (pooled)
                                        ▼
                        ┌──────────────────────────────┐
                        │  Supabase (PostgreSQL + RLS) │
                        └──────────────────────────────┘
```

No other arrows are permitted. The frontend does not call Supabase with a privileged key, does not call Render's internal admin endpoints, and does not bypass the backend.

---

## 3. Responsibility Matrix

| Component | Owns | Must never |
| --- | --- | --- |
| Frontend (Vercel) | Rendering, client state, user input, calling the backend API, showing loading and error states | Hold the service role key or database password, query the database directly with privileged credentials, enforce authorization as the only check |
| Backend (Render) | HTTP contract, input validation, authorization decisions, business rules, database access, logging of errors without secrets | Trust unvalidated client input, embed environment-specific constants, assume a single instance |
| Supabase | Storage, constraints, row-level security as defence in depth, migrations | Be accessed by the browser with privileged credentials |

---

## 4. Trust Boundaries

| Boundary | Crossing rule |
| --- | --- |
| Browser → Frontend | Public network. Treat all browser input as untrusted. |
| Frontend → Backend | Public network. Authenticate every protected call. Send only documented fields. |
| Backend → Database | Private credential. Allowed only from backend runtime, only through the pooled connection. |
| Backend → Third-party API | Only if a requirement demands it. Keys stay server-side. Recorded in `docs/02_TECH_STACK.md`. |

Any value crossing a boundary is validated and type-checked at the receiving side.

---

## 5. Environments

| Environment | Frontend URL | Backend URL | Database | Status |
| --- | --- | --- | --- | --- |
| Local development | `http://localhost:<port>` | `http://localhost:<port>` | Local or a dedicated Supabase project | `PENDING` |
| Preview / staging | `PENDING` | `PENDING` | `PENDING` | `PENDING` |
| Production (demo) | `PENDING` — set at deployment | `PENDING` — set at deployment | Supabase project `PENDING` | `PENDING` |

Rules:

- No URL is invented in this repository. Real values are recorded only when they exist, and secrets are never recorded at all.
- Each environment has its own variable values; the variable names in `.env.example` are identical across environments.
- The demo environment must be reproducible: the exact commit deployed to Vercel and Render is recorded in `docs/reports/TASK-011.md` and in `PROJECT_MEMORY.md`.

---

## 6. Request Flow (Target Behaviour)

1. The browser loads the frontend from Vercel.
2. The frontend reads its configured API base URL from a public environment variable.
3. The user performs an action; the frontend validates the obvious client-side constraints and issues a request to the backend.
4. The backend validates the payload, resolves the caller's identity if authentication is required, checks authorization, and executes the business rule.
5. The backend reads or writes Supabase through the pooled connection.
6. The backend returns the standard response envelope (`docs/05_BACKEND_API.md`).
7. The frontend renders success or a specific error state. A network or cold-start failure must show a retryable message, never a blank screen.

Timing rule: the first request after idle may take several seconds on free tiers. The frontend must have a loading state and a timeout longer than the expected cold start.

---

## 7. Authentication and Authorization Flow

Approach: `PENDING` — candidate is Supabase Auth, decided in T-004 after requirements are known.

Fixed rules regardless of the chosen approach:

1. Authentication proves identity. Authorization is decided by the backend on every request, not by the UI.
2. If tokens are used, the backend verifies signature and expiry before trusting any claim.
3. Row-level security is enabled on every table that holds user data, and policies are written as defence in depth, not as the only guard.
4. Anonymous access is allowed only where the requirements explicitly permit it.
5. A request without valid credentials to a protected endpoint returns the documented `401` error, never an empty success response.

Flow (to be finalised in T-007):

```
Client                    Frontend                  Backend                Supabase
  │  sign-in intent          │                          │                      │
  ├─────────────────────────▶│                          │                      │
  │                          ├── auth request ─────────▶│── verify credentials ▶│
  │                          │◀── token / session ──────┤◀── result ───────────┤
  │                          │                          │                      │
  │  authenticated action    │                          │                      │
  ├─────────────────────────▶├── API call + token ─────▶│── authorize ────────▶│
  │                          │◀── envelope ─────────────┤◀── rows ─────────────┤
```

---

## 8. Backend Internal Layering (Language-Agnostic)

The backend is organised in layers so validation and business rules stay testable without a network:

| Layer | Responsibility | May depend on |
| --- | --- | --- |
| Routing | Map method and path to a handler; apply middleware | Handlers |
| Middleware | Request ID, logging, CORS, body limits, auth extraction | Context only |
| Validation | Reject malformed input before business logic | Schema definitions |
| Service | Business rules, authorization decisions, transactions | Repository, domain types |
| Repository | Parameterised SQL only; no business rules | Database client |
| Mappers | Convert database rows to API shapes and back | Domain types |

Rules:

- No SQL outside the repository layer.
- No HTTP objects inside the service layer.
- One handler does one thing; a handler may not contain a second feature's logic.

---

## 9. Frontend Internal Layering (Framework-Agnostic)

| Layer | Responsibility |
| --- | --- |
| Pages / routes | Compose screens, handle navigation |
| Components | Presentational and reusable; no direct network calls |
| API client | Single module that builds URLs, attaches auth, parses the envelope, maps errors to typed results |
| State | Local component state first; shared state only if two screens truly need it |
| Config | Public environment values read once at startup |

Rules:

- Only the API client performs network calls. Screens never call `fetch` directly.
- Every screen has explicit loading, empty, error, and success states.
- No secret or privileged value is present in frontend code or its build output.

---

## 10. Repository Layout

`PENDING` — the concrete folder layout is decided in T-008 (backend) and T-009 (frontend), after the stack is chosen. The shape must satisfy:

- The backend and frontend are separately buildable and separately deployable from the same repository.
- Each application keeps its own dependency manifest and lockfile.
- Root documentation files stay at the repository root, untouched by either application.

---

## 11. Cross-Cutting Concerns

| Concern | Rule |
| --- | --- |
| Configuration | Read from environment variables; fail fast at startup if a required variable is missing |
| Logging | Structured, one line per request, includes request ID, method, path, status, duration; never secrets or full personal data |
| Error handling | Single error format from `docs/05_BACKEND_API.md`; no stack traces in responses outside local development |
| CORS | Explicit allow-list from `CORS_ALLOWED_ORIGINS`; no wildcard with credentials |
| Timeouts | Every outbound call has a timeout; the frontend request timeout exceeds the expected cold start |
| Retries | Retry only idempotent reads, with bounded attempts and backoff |
| Health check | The backend exposes a health endpoint per the API contract; it must not require authentication and must not touch business tables |
| Migrations | Forward-only, ordered, stored with the project; never edited after being applied to the demo database |

---

## 12. Non-Goals (Current State)

Unless a requirement later demands them, the architecture does not include:

- Microservices, message brokers, or background job queues.
- Caching layers or CDNs beyond what Vercel provides by default.
- Multi-tenant isolation beyond row-level security.
- Real-time transport (websockets) — see open question Q-05.
- Mobile-native clients.
- Analytics, admin dashboards, or automation not present in the requirement set.

Adding any of these requires approval and a decision-log entry.

---

## 13. Change Control

1. Any change to boundaries, components, or data flow is a documentation change first, code second.
2. The change is recorded as a new decision entry in `docs/02_TECH_STACK.md` and summarised in `PROJECT_MEMORY.md`.
3. If a document and the code disagree, the code is wrong until the documents are corrected with approval — never the reverse.
