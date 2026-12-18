# 09 — Testing and Verification

Status: `PENDING` for commands and tooling; the levels and evidence rules below apply from the first line of code.

A task is complete only when its verification was actually executed and the output was recorded. "It should work" is not verification.

---

## 1. Test Levels

| Level | What it proves | Runs | Required |
| --- | --- | --- | --- |
| Unit | A pure function or rule behaves correctly | Fast, no network | For every business rule |
| Integration | The service layer works against a real or containerised database | Slower, needs a database | For every repository or query with logic |
| API / contract | The endpoint honours the documented request and response shapes | Against a running backend | For every endpoint |
| Contract consistency | Frontend client and backend shapes agree | Static review or a schema fixture | For every contract change |
| End-to-end | A user journey works through the real frontend and backend | Browser automation or documented manual run | For the demo path |
| Manual demo dry run | The judged scenario works from a clean state | Before submission | Mandatory |

Cost rule for a hackathon: unit plus API tests for the demo path and its error cases; end-to-end coverage limited to the path that is actually demonstrated.

---

## 2. Evidence Rules

1. Every completed task records the exact command that was run and the relevant part of its output in `docs/reports/TASK-XXX.md`.
2. Failures are recorded as failures, with the error text. A later pass is added as a new line, not by editing history.
3. Screenshots or response excerpts are acceptable evidence for manual or UI checks; describe what they show.
4. A test that was skipped is recorded as skipped with the reason.
5. No test result is copied from an earlier task without re-running it.

---

## 3. Test Data Policy

- No real personal data, ever.
- Seed data is synthetic and clearly fake.
- The demo path must be reproducible from an empty database plus the seed script.
- Test data creation and removal are scripts, not manual dashboard edits, wherever practical.
- A destructive test is never run against the demo database.

---

## 4. Commands

Fill these in T-003 (backend) and T-004 (frontend). The table must match what the code actually supports.

| Purpose | Command | Status |
| --- | --- | --- |
| Backend install | `PENDING` | NOT DECIDED |
| Backend run (local) | `PENDING` | NOT DECIDED |
| Backend unit tests | `PENDING` | NOT DECIDED |
| Backend integration tests | `PENDING` | NOT DECIDED |
| Backend lint / format | `PENDING` | NOT DECIDED |
| Frontend install | `PENDING` | NOT DECIDED |
| Frontend run (local) | `PENDING` | NOT DECIDED |
| Frontend unit tests | `PENDING` | NOT DECIDED |
| Frontend build | `PENDING` | NOT DECIDED |
| End-to-end tests | `PENDING` | NOT DECIDED |
| Database migration apply | `PENDING` | NOT DECIDED |

Rule: a command is added here only after it has been run successfully at least once.

---

## 5. Test Case Template

```markdown
### TC-### — <title>

- **Requirement:** FR-###
- **Level:** unit | integration | api | e2e | manual
- **Preconditions:** <state of database, auth, config>
- **Steps:**
  1. <action>
  2. <action>
- **Expected result:** <observable outcome>
- **Actual result:** <filled at execution time>
- **Status:** PASS | FAIL | SKIPPED
```

---

## 6. API Verification Checklist (Per Endpoint)

- [ ] Happy path returns the documented status and envelope.
- [ ] Missing required field returns `400 VALIDATION_ERROR` with field details.
- [ ] Wrong type returns `400 VALIDATION_ERROR`.
- [ ] Unknown resource returns `404 NOT_FOUND`.
- [ ] Missing credentials on a protected route return `401 UNAUTHENTICATED`.
- [ ] Insufficient permission returns `403 FORBIDDEN`.
- [ ] Duplicate creation returns `409 CONFLICT` where uniqueness applies.
- [ ] Oversized body returns `413` or the documented limit behaviour.
- [ ] Response contains no stack trace, SQL, or secret.
- [ ] Response `meta.requestId` is present.
- [ ] CORS preflight from the allowed origin succeeds and from another origin fails.

---

## 7. Frontend Verification Checklist (Per Screen)

- [ ] Renders with data.
- [ ] Shows a loading state before data arrives.
- [ ] Shows an empty state when there is no data.
- [ ] Shows a retryable error state on network failure.
- [ ] Shows field errors on validation failure.
- [ ] No console errors or warnings.
- [ ] Works at a narrow mobile width without horizontal scroll.
- [ ] Keyboard focus order is sensible; interactive elements are reachable.
- [ ] Text is readable at default zoom; images have alternative text.
- [ ] No secret in the built bundle.

---

## 8. Database Verification Checklist

- [ ] Migration applies cleanly to an empty database.
- [ ] Migration is idempotent where the tooling requires it.
- [ ] Constraints reject invalid rows.
- [ ] RLS denies access that should be denied and allows access that should be allowed.
- [ ] Indexes exist for the documented filters.
- [ ] Seed script produces the demo state.
- [ ] Connection from the backend uses the pooled string.

---

## 9. Demo Path Checklist (Run Before Submission)

- [ ] Clean browser profile, no local storage, no cached session.
- [ ] Deployed frontend and deployed backend are the intended commits.
- [ ] Cold start handled: first request succeeds or shows a loading state that resolves.
- [ ] Primary user journey completes without manual repair.
- [ ] Each `MUST` requirement is exercised at least once.
- [ ] Failure path demonstrated where the requirements ask for error handling.
- [ ] Database contains only the intended demo data.
- [ ] No placeholder text or dead buttons on the demonstrated path.
- [ ] Time the full run; record the duration.

---

## 10. Regression Checklist

Run after any change that touches shared code, the API client, or the schema:

- [ ] Backend health endpoint responds.
- [ ] Previously verified endpoints still return their documented shapes.
- [ ] Previously verified screens still load.
- [ ] No new console errors.
- [ ] Database migrations still apply in order from empty.

---

## 11. Bug Severity and Handling

| Severity | Definition | Action |
| --- | --- | --- |
| S1 — Blocker | Demo path cannot run | Fix before any other work |
| S2 — Major | A `MUST` requirement fails or data is wrong | Fix before demo |
| S3 — Minor | A `SHOULD` requirement fails, or degraded UX | Fix if time allows; record if not |
| S4 — Cosmetic | Visual or text issue outside the core path | Record; fix only with spare time |

Every known bug is listed in `PROJECT_MEMORY.md` with its severity and status. A task with an open S1 or S2 in its own scope cannot be marked `COMPLETED`.

---

## 12. Verification Record Template

```markdown
### Verification — <date> — T-###

| Item | Command or step | Result | Evidence |
| --- | --- | --- | --- |
| <check> | <command> | PASS / FAIL | <output excerpt, screenshot name, or response> |

**Environment:** local | deployed
**Commit:** <hash>
```

---

## 13. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created; commands pending stack selection | Documentation setup |
