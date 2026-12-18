# 06 — Frontend Integration

Status: `PENDING` — framework not selected (T-004). This document defines how the frontend consumes the backend contract, regardless of the framework chosen.

The frontend is a separate application deployed on Vercel. It has no privileged access to anything.

---

## 1. Rules

1. The frontend talks only to the backend HTTP API. It never uses the service role key, the database password, or any privileged Supabase credential.
2. All network calls go through one API client module. Screens and components do not call `fetch` directly.
3. Every backend response is parsed as the standard envelope from `docs/05_BACKEND_API.md`, including errors.
4. Every screen has explicit loading, empty, error, and success states.
5. No secret value appears in frontend source or in the built output.
6. The frontend never decides authorization. The backend does, and the frontend only reflects the decision.

---

## 2. Configuration

| Variable | Scope | Purpose | Status |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Public, Next.js | Backend base URL when Next.js is chosen | `PENDING` |
| `VITE_API_BASE_URL` | Public, Vite | Backend base URL when Vite is chosen | `PENDING` |
| `NEXT_PUBLIC_SUPABASE_URL` | Public, optional | Only if a requirement needs direct row-level-secured reads | `PENDING` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public, optional | Anon key only; never the service role key | `PENDING` |

Rules:

- Only the variable for the chosen framework is kept in `.env.example`; the unused one is removed in T-004.
- The base URL is read once at startup, normalised (no trailing slash), and validated: a missing or malformed value shows a configuration error screen rather than failing silently.
- Public variables are visible to anyone who opens the site. Treat them as public information.

---

## 3. API Client Module

One module owns all network access. It must, at minimum:

1. Build the final URL as `<baseUrl>/api/v1/<path>`.
2. Attach `Authorization: Bearer <token>` only when a token exists and the endpoint requires it.
3. Send and receive JSON with the correct content type.
4. Apply a request timeout longer than an expected Render cold start.
5. Parse the envelope into a typed result: either `data` or a typed error.
6. Map transport failures (network error, timeout, non-JSON response) into the same typed error shape, using synthetic codes such as `NETWORK_ERROR` and `TIMEOUT`.
7. Never log tokens or personal data to the browser console.
8. Expose one function per endpoint, named after the endpoint's purpose, not after its HTTP verb.

Sketch of the target shape (language-neutral, not an implementation):

```
type ApiResult<T> =
  | { ok: true;  data: T; meta: Meta }
  | { ok: false; error: { code: string; message: string; details?: Issue[] } }

async function request<T>(options): Promise<ApiResult<T>>
```

---

## 4. Error Handling Map

| Condition | Frontend behaviour |
| --- | --- |
| `VALIDATION_ERROR` | Show field-level messages from `error.details`, keep user input |
| `UNAUTHENTICATED` | Redirect to sign-in or show sign-in prompt; do not retry |
| `FORBIDDEN` | Show a permission message; hide the action if it is known to be unavailable |
| `NOT_FOUND` | Show an empty state, not a crash |
| `CONFLICT` | Explain the conflict and offer a refresh |
| `RATE_LIMITED` | Show a wait message using the documented retry hint |
| `INTERNAL_ERROR` | Generic failure message with a retry action |
| `DEPENDENCY_UNAVAILABLE` | "Service starting, please retry" with a retry button |
| `NETWORK_ERROR` / `TIMEOUT` | Retryable message; automatic retry only for idempotent reads |
| Unparseable response | Treat as `INTERNAL_ERROR`; log the request ID only |

User-facing text comes from the UI, not from backend messages, except where the backend message is explicitly user-safe.

---

## 5. Cold Start and Latency Handling

- The backend on Render's free tier may take several seconds on the first request after idle.
- The API client timeout must exceed the expected cold start, and the matching UX is a loading state with a visible progress indicator.
- A failed first request must not immediately show a destructive error; one bounded retry is acceptable for reads.
- The deployment verification in T-011 warms the backend before the demo.

---

## 6. Authentication Integration

Approach: `PENDING` — decided in T-004/T-007.

Regardless of approach:

- Tokens are stored only where the chosen framework makes them least exposed (memory plus a secure mechanism, not a plain long-lived local value unless justified).
- The client refreshes or clears an expired token rather than retrying forever.
- Sign-out clears all client state related to the session.
- The frontend never inspects a token to make an authorization decision; it calls the backend and reacts to `401`/`403`.

---

## 7. Data Fetching and State Rules

1. Server state and UI state are kept separate.
2. Data is refetched after a successful mutation of the same resource.
3. Optimistic updates are allowed only where a rollback path exists.
4. Loading and error states are implemented before the happy path is styled.
5. No fake data in the demo path; placeholder data is allowed only behind an explicit development flag that is off in production.

---

## 8. CORS From the Client Side

The frontend cannot fix a CORS failure. When a request is blocked:

1. Check that the deployed origin is in `CORS_ALLOWED_ORIGINS` on the backend.
2. Check that the request does not send an unapproved custom header.
3. Check that the preflight is answered by the backend, not intercepted by a proxy.
4. Record the exact request, origin, and response headers in the task report.

---

## 9. Frontend Build and Deployment Settings (Template)

Fill only after T-004 chooses the framework.

| Setting | Value |
| --- | --- |
| Framework | `PENDING` |
| Install command | `PENDING` |
| Build command | `PENDING` |
| Output directory | `PENDING` |
| Node/runtime version | `PENDING` |
| Public environment variables | `PENDING` |
| Root directory on Vercel | `PENDING` |

---

## 10. Frontend Checklist Before a Task Is Marked Complete

- [ ] API base URL read from environment, not hardcoded.
- [ ] All calls go through the API client module.
- [ ] Success, loading, empty, and error states exist for every screen touched.
- [ ] Error codes from `docs/05_BACKEND_API.md` are handled, not string-matched.
- [ ] No secret or privileged key in source or build output.
- [ ] No console errors or warnings in the touched screens.
- [ ] Mobile viewport checked at a narrow width.
- [ ] Keyboard navigation works for interactive elements.
- [ ] Evidence (screenshot or log) recorded in `docs/reports/TASK-XXX.md`.

---

## 11. Contract Synchronisation

When the backend contract changes:

1. `docs/05_BACKEND_API.md` is updated first.
2. The frontend API client and affected screens are updated in the same task.
3. The endpoint remains functional for the deployed backend until the new version is deployed; no window where the live frontend calls a missing field.
4. The change is noted in the contract change log and in `PROJECT_MEMORY.md`.

---

## 12. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created as an integration rules and template document; framework undecided | Documentation setup |
