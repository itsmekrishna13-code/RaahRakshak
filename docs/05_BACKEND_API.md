# 05 — Backend API Contract

Status: `PENDING` — no endpoint is implemented. This document defines the rules, the response envelope, the error format, and the templates that every endpoint must follow.

Both applications implement this contract exactly. The frontend does not guess shapes, and the backend does not change shapes without updating this document first.

---

## 1. Contract Rules

1. One endpoint is added only after it appears in the registry in section 10 and traces to a requirement ID.
2. Request and response shapes are documented here before implementation begins.
3. The frontend and backend are updated in the same task whenever a shape changes.
4. No field is renamed silently; renames are contract changes and are recorded in section 12.
5. Every endpoint returns the standard envelope. Raw objects and bare arrays are not returned at the top level.
6. Every endpoint documents its authentication requirement explicitly, including "public".

---

## 2. Base URL and Versioning

| Item | Value |
| --- | --- |
| Local base URL | `http://localhost:<backend-port>` |
| Production base URL | `PENDING` — recorded at deployment (T-010) |
| Path prefix | `/api/v1` (default convention; confirmed in T-007) |
| Content type | `application/json; charset=utf-8` |
| Transport | HTTPS in every non-local environment |

Versioning rule: a breaking change creates `/api/v2`. Additive fields that existing clients ignore do not require a new version. The version appears in the path, not in a header.

Path conventions:

- Lowercase, plural nouns: `/projects`, `/projects/{id}`.
- Multi-word segments use kebab-case: `/user-profiles`.
- No file extensions, no trailing slashes.
- Identifiers are opaque in paths; clients never construct them.

---

## 3. Standard Request Headers

| Header | Required | Purpose |
| --- | --- | --- |
| `Content-Type: application/json` | On requests with a body | Body parsing |
| `Accept: application/json` | Optional | Response format |
| `Authorization: Bearer <token>` | On protected endpoints | Caller identity |
| `X-Request-Id` | Optional | Client-supplied correlation ID; echoed back |
| `Idempotency-Key` | Only where documented | Safe retries of writes |

---

## 4. Standard Response Envelope

Every success response:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {
    "requestId": "req_<opaque>",
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
}
```

Every error response:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable summary safe to display.",
    "details": [
      { "field": "email", "issue": "must be a valid address" }
    ]
  },
  "meta": {
    "requestId": "req_<opaque>",
    "timestamp": "2026-01-01T00:00:00.000Z"
  }
}
```

Field rules:

| Field | Type | Rule |
| --- | --- | --- |
| `success` | boolean | Exactly one of `data` or `error` is non-null |
| `data` | object, array, or null | Present only on success |
| `error` | object or null | Present only on failure |
| `error.code` | string | From the fixed code table in section 6 |
| `error.message` | string | Safe to show a user; no stack traces, no SQL, no internal paths |
| `error.details` | array or omitted | Field-level issues for validation errors |
| `meta.requestId` | string | Generated server-side if the client did not send one |
| `meta.timestamp` | ISO 8601 string | Server time |
| `meta.pagination` | object | Only on list endpoints |

---

## 5. HTTP Status Usage

| Status | When |
| --- | --- |
| `200` | Successful read or update with a body |
| `201` | Successful creation; response includes the created resource |
| `204` | Successful action with intentionally no body (rare; envelope is preferred) |
| `400` | Malformed request, failed validation, unsupported value |
| `401` | Missing or invalid credentials |
| `403` | Authenticated but not permitted |
| `404` | Resource does not exist or is not visible to the caller |
| `409` | Conflict with current state (duplicate, stale update) |
| `413` | Body exceeds the documented size limit |
| `422` | Semantically valid JSON that violates a business rule |
| `429` | Rate limit exceeded |
| `500` | Unhandled server error |
| `503` | Dependency unavailable (database down, cold start exhausted retries) |

Rule: the `error.code` is the machine-readable contract. The HTTP status is a coarse signal and must not be the only thing a client relies on.

---

## 6. Error Code Table

| Code | Typical status | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Input failed schema validation |
| `INVALID_JSON` | 400 | Body is not parseable JSON |
| `UNAUTHENTICATED` | 401 | No credentials or expired token |
| `FORBIDDEN` | 403 | Authenticated, insufficient permission |
| `NOT_FOUND` | 404 | Target does not exist |
| `CONFLICT` | 409 | Uniqueness or version conflict |
| `BUSINESS_RULE_VIOLATION` | 422 | Valid input, disallowed action |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Unexpected failure |
| `DEPENDENCY_UNAVAILABLE` | 503 | Database or external dependency unreachable |

Adding a code requires updating this table and `docs/06_FRONTEND_INTEGRATION.md` if the frontend handles it specially.

---

## 7. Pagination, Filtering, Sorting

Default convention, confirmed per endpoint in the registry:

| Concern | Convention |
| --- | --- |
| Pagination | `?page=1&limit=20`, `limit` maximum documented per endpoint |
| Pagination metadata | `meta.pagination: { page, limit, total, hasNext }` |
| Filtering | Explicit documented query parameters only |
| Sorting | `?sort=<field>&order=asc|desc`, allow-listed fields only |
| Search | Only if a requirement names it; never added speculatively |

Unknown query parameters are ignored, not rejected, unless the endpoint documents strict validation.

---

## 8. Endpoint Specification Template

```markdown
### EP-### — <title>

- **Status:** NOT STARTED | IN PROGRESS | IMPLEMENTED | VERIFIED
- **Requirement IDs:** FR-###
- **Method and path:** `GET /api/v1/<resource>`
- **Authentication:** public | bearer required | role required
- **Rate limit:** <requests per window, or "none documented">

**Request**

| Location | Field | Type | Required | Rules |
| --- | --- | --- | --- | --- |
| path | id | uuid | yes | existing resource |

**Success response** — `200`

```json
{ "success": true, "data": { }, "error": null, "meta": { } }
```

**Error responses**

| Status | Code | Cause |
| --- | --- | --- |
| 400 | VALIDATION_ERROR | <cause> |
| 404 | NOT_FOUND | <cause> |

**Side effects:** <none, or what changes>
**Idempotency:** <safe / requires key / not applicable>
**Notes:** <anything the implementer must not decide alone>
```

---

## 9. Health Endpoint (Reference Specification)

The health endpoint is the first endpoint built (T-008) and is used by the frontend shell (T-009) and deployment verification (T-010, T-011).

```markdown
### EP-001 — Health check

- **Status:** NOT STARTED
- **Requirement IDs:** none — infrastructure endpoint required by CON-001 and T-008
- **Method and path:** `GET /api/v1/health`
- **Authentication:** public
- **Rate limit:** none documented

**Request:** no parameters, no body.

**Success response** — `200`

{
  "success": true,
  "data": {
    "status": "ok",
    "service": "<service name>",
    "version": "<build version>",
    "timestamp": "<ISO 8601>"
  },
  "error": null,
  "meta": { "requestId": "req_...", "timestamp": "<ISO 8601>" }
}

**Error responses**

| Status | Code | Cause |
| --- | --- | --- |
| 503 | DEPENDENCY_UNAVAILABLE | Configured dependency check fails, if one is added |

**Notes:** Must not require authentication. Must not query business tables. A database connectivity check is optional and, if added, reports a boolean rather than failing the endpoint.
```

---

## 10. Endpoint Registry

Every endpoint exists in this table before it is implemented. Keep the order stable; append new endpoints.

| ID | Method | Path | Auth | Purpose | Requirement | Status |
| --- | --- | --- | --- | --- | --- | --- |
| EP-001 | GET | `/api/v1/health` | public | Service health and build version | infrastructure (T-008) | NOT STARTED |
| EP-002 | — | `PENDING` | `PENDING` | `PENDING` | `PENDING` | NOT STARTED |

Registry rules:

- No endpoint is implemented without a row here.
- Removing an endpoint requires approval and a change-log entry.
- The count of implemented endpoints is mirrored in `PROJECT_MEMORY.md`.

---

## 11. CORS Configuration

CORS is enforced by the backend, because the frontend and backend are separate origins.

| Environment | Allowed origin | Notes |
| --- | --- | --- |
| Local | `http://localhost:<frontend-port>` | Explicit origin, not wildcard |
| Vercel preview | `PENDING` — one exact preview origin, or the documented preview pattern | Decided in T-011 |
| Production | The single deployed frontend origin | Recorded in `docs/08_DEPLOYMENT.md` |
| Render health checks and tooling | No browser origin | Server-to-server calls do not need CORS |

Rules:

1. Allowed origins come from `CORS_ALLOWED_ORIGINS` as a comma-separated list. No origin is hardcoded.
2. `*` is never combined with credentials.
3. Allowed methods and headers are an explicit list: `GET, POST, PATCH, PUT, DELETE` and `Content-Type, Authorization, X-Request-Id, Idempotency-Key`.
4. Preflight responses are cached with a documented `Access-Control-Max-Age`.
5. A rejected origin receives no CORS headers, and the browser blocks the response; the server does not return a custom error page for preflight.

---

## 12. Contract Change Log

| Date | Change | Endpoints affected | Frontend updated |
| --- | --- | --- | --- |
| 2026-12-09 | Document created; envelope, error format, and registry template defined | none | n/a |

---

## 13. Open Contract Questions

| ID | Question | Blocks |
| --- | --- | --- |
| Q-API-01 | Is REST sufficient, or does a requirement need real-time or RPC-style calls? | T-007 |
| Q-API-02 | Is authentication required on any endpoint, and with which provider? | T-007 |
| Q-API-03 | What is the maximum acceptable payload size and file upload limit? | T-007 |
| Q-API-04 | Are rate limits required for the demo? | T-007 |
