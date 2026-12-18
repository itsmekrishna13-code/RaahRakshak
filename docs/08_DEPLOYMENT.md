# 08 — Deployment

Status: `PENDING` — nothing is deployed. This document contains the procedure templates, the environment-variable matrix, and the verification checklists to be followed when deployment tasks (T-010, T-011) run.

No URL, account identifier, or credential is invented here. Real values are recorded in the deployment dashboards and, where they are public, in `PROJECT_MEMORY.md`.

---

## 1. Environments

| Environment | Frontend | Backend | Database | Purpose |
| --- | --- | --- | --- | --- |
| Local | Local dev server | Local dev server | Local or dedicated Supabase project | Development and debugging |
| Production (demo) | Vercel deployment | Render service | Supabase project | Judging and demonstration |

Preview deployments may be used while building, but the demo runs against the production environment. The exact commit deployed is recorded in `PROJECT_MEMORY.md`.

---

## 2. Environment Variable Matrix

Set values in the provider dashboards. Never in the repository.

| Variable | Supabase | Render (backend) | Vercel (frontend) | Public |
| --- | --- | --- | --- | --- |
| `NODE_ENV` or runtime equivalent | — | Set to production | Set by platform | No |
| `PORT` | — | Provided by Render | — | No |
| `LOG_LEVEL` | — | Set | — | No |
| `SUPABASE_URL` | Source of truth | Required | Only if direct reads are needed | Partly |
| `SUPABASE_ANON_KEY` | Source of truth | Required only if used server-side | Only if direct reads are needed | Yes, if used |
| `SUPABASE_SERVICE_ROLE_KEY` | Source of truth | Required | **Never** | No |
| `DATABASE_URL` | Source of truth | Required (pooled) | **Never** | No |
| `SUPABASE_JWT_SECRET` | Source of truth | Required if tokens are verified locally | **Never** | No |
| `CORS_ALLOWED_ORIGINS` | — | Required | — | No |
| `APP_SECRET` | — | Required | — | No |
| `NEXT_PUBLIC_API_BASE_URL` or `VITE_API_BASE_URL` | — | — | Required | Yes |

Rules:

- Every variable used by code appears in `.env.example` with an empty placeholder.
- A variable is added to `.env.example` in the same task that introduces its use.
- The backend fails fast at startup when a required variable is missing; it does not fall back to a default.

---

## 3. Supabase Setup Procedure (Template)

Follow in T-005.

1. Create the project in the chosen region; record the region in the task report.
2. Retrieve the project URL, anon key, service role key, and pooled connection string from the dashboard.
3. Store the backend-only values directly in Render's environment settings when Render exists; until then keep them only in the local `.env` file.
4. Enable row-level security on every table as it is created.
5. Confirm the connection works from the backend runtime, not from the browser.
6. Record in the task report: project region, connection mode used, and the verification command output — never the credential values.

Verification queries belong in `docs/09_TESTING.md`.

---

## 4. Render Backend Deployment Procedure (Template)

Follow in T-010.

1. Create a web service from the repository, selecting the backend root directory.
2. Set the build command and start command documented in `docs/02_TECH_STACK.md` for the chosen stack.
3. Set the runtime version to match the local runtime.
4. Add every required backend environment variable from section 2.
5. Set `CORS_ALLOWED_ORIGINS` to the deployed frontend origin (update after T-011).
6. Deploy and watch the build log for warnings.
7. Verify from the public URL: the health endpoint returns the standard envelope with `success: true`.
8. Record the public base URL, the deployed commit, and the verification output in the task report.

Free-tier behaviour to expect:

- The service sleeps after inactivity; the first request is slow. The frontend must show a loading state.
- Build minutes and instance hours are limited; avoid unnecessary redeploys.
- The service has a single instance by default; in-memory rate limiting is acceptable but must be documented.

---

## 5. Vercel Frontend Deployment Procedure (Template)

Follow in T-011.

1. Import the repository and set the frontend root directory.
2. Set the framework preset, build command, and output directory from `docs/06_FRONTEND_INTEGRATION.md`.
3. Add the public API base URL variable pointing at the Render service.
4. Deploy and confirm the build succeeds without errors.
5. Open the public URL in a clean browser profile and confirm: page loads, health call succeeds, no console errors.
6. Update `CORS_ALLOWED_ORIGINS` on Render with the final Vercel production origin, then redeploy the backend if the platform requires it.
7. Re-verify the health call from the deployed frontend.
8. Record the public URL and the verification evidence in the task report.

---

## 6. CORS Configuration Per Environment

| Environment | Backend allows | Frontend origin |
| --- | --- | --- |
| Local | The local frontend origin | `http://localhost:<port>` |
| Preview | The specific preview origin or documented preview pattern | Vercel preview URL |
| Production | The single production frontend origin | `PENDING` |

Rules: no wildcard with credentials, no `null` origin, and the allowed list is changed only by the owner or in a deployment task.

---

## 7. Production API URL

| Item | Value |
| --- | --- |
| Backend public base URL | `PENDING` — set in T-010 |
| API path prefix | `/api/v1` |
| Frontend public URL | `PENDING` — set in T-011 |
| Demo commit (backend) | `PENDING` |
| Demo commit (frontend) | `PENDING` |

---

## 8. Deployment Verification Checklist

Run after every deployment, and record the result.

- [ ] Build logs show no errors.
- [ ] Health endpoint returns `200` with `success: true`.
- [ ] Health endpoint returns the documented error envelope for a bad path (`404 NOT_FOUND`).
- [ ] Frontend production URL opens without console errors.
- [ ] Frontend can reach the backend from the deployed origin (no CORS error).
- [ ] No secret is present in the frontend bundle.
- [ ] No secret appears in build logs.
- [ ] The deployed commit matches the intended commit.
- [ ] The demo path works from a clean browser profile.
- [ ] Cold start behaviour is acceptable: loading state shown, request eventually succeeds.

---

## 9. Rollback Procedure

1. Identify the last known-good commit for the affected application.
2. Redeploy that commit from the provider dashboard.
3. Verify the health endpoint and the demo path.
4. If a database migration is the cause, apply the documented corrective migration; do not edit the applied one.
5. Record the rollback, its cause, and the verification in the task report.

---

## 10. Post-Deployment Record Template

```markdown
### Deployment — <date> — T-###

- **Backend URL:** <public URL>
- **Backend commit:** <hash>
- **Frontend URL:** <public URL>
- **Frontend commit:** <hash>
- **Environment variables changed:** <names only>
- **CORS origins:** <origins>
- **Health verification:** <command and response summary>
- **Demo path verification:** <result>
- **Issues:** <none or description>
```

---

## 11. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created; no deployment exists | Documentation setup |
