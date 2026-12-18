# 07 — Security

Status: `PENDING` for implementation specifics; the rules below apply from the first line of code.

Security is a design constraint, not a final step. A feature that works but leaks a credential, trusts input, or bypasses authorization is not complete.

---

## 1. Secret Handling

| Rule | Detail |
| --- | --- |
| Never in the repository | No key, password, token, connection string, or project reference in source, docs, commits, or chat |
| Names only in `.env.example` | Placeholders only; real values live in dashboards or local `.env` files |
| Backend-only secrets | Service role key, database URL, JWT secret, application secret |
| Public values | Only values that are safe for any visitor to read; these are the only ones the frontend may hold |
| Local files | `.env` files are git-ignored and never shared in chat |
| Rotation | If a secret is exposed, rotate it immediately in the provider dashboard, then record the incident in the task report without the secret value |

Forbidden patterns:

- A secret used as a default value in code.
- A secret printed in a log, error message, or API response.
- A secret in a frontend bundle, even behind a build flag intended to disable it.
- A secret in a screenshot or a task report.

---

## 2. Input Validation

Validation happens at the backend boundary, before any business logic.

1. Validate type, presence, length, range, and format for every field.
2. Reject unknown fields on writes where the framework allows it, or explicitly ignore them; document which choice was made.
3. Validate identifiers as opaque values, never by assuming they are numeric.
4. Enforce a maximum body size and a maximum array length.
5. Return `VALIDATION_ERROR` with field-level `details`, never a partial write.
6. Sanitise anything rendered as HTML; do not trust user content.
7. Validate file uploads by declared type, size, and content, not by extension alone.

Validation is not a substitute for authorization, and authorization is not a substitute for validation.

---

## 3. Authentication Rules

Approach: `PENDING` (candidate: Supabase Auth, decided in T-004).

1. Credentials are transmitted only over HTTPS.
2. Passwords, if used, are hashed by the auth provider; the application never stores a password.
3. Tokens are verified for signature, expiry, and issuer before any claim is trusted.
4. A failed authentication returns `UNAUTHENTICATED` with `401`, never a redirect to an HTML page from an API route.
5. Session invalidation is possible on sign-out and on suspected compromise.
6. Brute-force resistance: a documented limit on failed attempts per identifier and per IP, or an explicit note that the demo does not require it.

---

## 4. Authorization Rules

1. Every protected endpoint states its required role or ownership rule in `docs/05_BACKEND_API.md`.
2. Authorization is enforced in the backend service layer, on every request, using the caller identity from the verified credential.
3. Object-level checks are mandatory: a caller may only read or modify resources they own, unless the requirement explicitly grants broader access.
4. Row-level security is enabled on user-data tables as defence in depth; it never replaces the backend check.
5. A missing authorization check blocks the task from completion, even if the happy path works.

---

## 5. Database Access Control

| Caller | Allowed | Not allowed |
| --- | --- | --- |
| Backend service | Full access through the pooled connection, authorization enforced in code | Trusting the client to supply the tenant or owner identity |
| Frontend | Optional row-level-secured reads with the anon key, only if a requirement needs them | Service role key, direct writes, schema access |
| Dashboard operator | Administration and migrations | Sharing credentials |

Additional rules:

- RLS is enabled by default on new tables; a policy is written deliberately per operation.
- Migrations never disable RLS to make a query work.
- The `postgres` superuser connection is not used by the application.

---

## 6. Transport and Headers

| Control | Requirement |
| --- | --- |
| HTTPS | Required on Vercel and Render; local development may use HTTP |
| CORS | Explicit allow-list from configuration; no wildcard with credentials |
| Security headers | Reasonable defaults: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, frame-ancestors restriction where relevant |
| Cookies | If used, `HttpOnly`, `Secure`, `SameSite` set deliberately |
| Caching | Authenticated responses are not cached by shared caches |
| Error output | No stack traces, SQL, file paths, or dependency versions in responses outside local development |

---

## 7. Logging and Privacy

Logged: request ID, method, path, status, duration, error code, a truncated safe message.

Never logged: passwords, tokens, cookies, full request bodies containing personal data, connection strings, or raw database errors that include schema details.

Personal data collection is limited to fields named in the requirements. If data retention is not specified, it is recorded as an open question rather than assumed.

---

## 8. Rate Limiting and Abuse

- Apply a documented limit to authentication attempts and to expensive endpoints.
- Return `429` with `RATE_LIMITED` and a retry hint.
- For the demo, a simple in-process or provider-level limit is acceptable if the backend runs a single instance; if multiple instances are possible, use a shared store or document the limitation.
- Limits are recorded in the endpoint registry.

---

## 9. Dependency and Supply Chain

1. Pin versions in the manifest and lockfile.
2. Add a dependency only with a stated reason in the task report.
3. Prefer libraries with active maintenance and permissive licences.
4. Review `npm audit` or the ecosystem equivalent before deployment; do not deploy with a known critical vulnerability in the demo path.
5. Do not install packages globally for project functionality.

---

## 10. Threat Model (Lightweight)

Fill one row per meaningful threat once the requirements exist. This is a working aid, not a formal assessment.

| ID | Asset | Threat | STRIDE | Likelihood | Impact | Control |
| --- | --- | --- | --- | --- | --- | --- |
| TH-001 | User data | Unauthorised read of another user's records | Information disclosure | Medium | High | Backend ownership checks plus RLS |
| TH-002 | Credentials | Secret leaked in repository or bundle | Information disclosure | Medium | High | Environment-only secrets, review before commit |
| TH-003 | API | Malformed input crashes the service | Denial of service | Medium | Medium | Boundary validation plus error envelope |
| TH-004 | API | Client bypasses a business rule | Tampering | Medium | High | Server-side rule enforcement only |

Missing rows for a real feature are a review finding.

---

## 11. Pre-Commit Checklist

- [ ] No secret, token, connection string, or real URL in the diff.
- [ ] `.env` not staged; `.env.example` updated with names only.
- [ ] Every new input is validated.
- [ ] Every new protected route has an authorization check.
- [ ] No `console.log` of sensitive data.
- [ ] Error responses use the standard envelope.
- [ ] Dependencies justified.
- [ ] Documentation updated for the change.

---

## 12. Incident Procedure (Credential Exposure)

1. Revoke and rotate the exposed credential in the provider dashboard immediately.
2. Update the environment variables on Render, Vercel, and Supabase as needed.
3. Redeploy both applications.
4. Verify the demo path still works.
5. Record the incident, the rotation, and the verification in the task report — never the credential value.
6. If the credential was committed, note it in the report so the owner can decide on history rewrite. History rewriting and force pushing require owner approval.

---

## 13. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created; no implementation exists yet | Documentation setup |
