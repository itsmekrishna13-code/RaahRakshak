# 01 — Project Requirements

Status: `PENDING` — the hackathon problem statement has not been released.

This document is the single source of truth for what the system must do. Nothing outside this document is a requirement. Every task, table, and endpoint must trace back to an ID defined here.

---

## 1. How To Use This Document

1. When the problem statement arrives, complete sections 2 to 7 using only information present in the statement and in answers from the project owner.
2. Assign stable IDs: `FR-###` for functional, `NFR-###` for non-functional, `CON-###` for constraints, `Q-###` for open questions.
3. Never delete a requirement ID after work starts; mark it `DROPPED` with a reason instead.
4. If the statement is silent on something important, add it to section 8 as an open question rather than inventing an answer.

Requirement status values: `DRAFT`, `APPROVED`, `IMPLEMENTED`, `VERIFIED`, `DROPPED`.

---

## 2. Problem Statement Summary

| Field | Value |
| --- | --- |
| Statement source | `PENDING` |
| Release date | `PENDING` |
| Core problem to solve | `PENDING` |
| Why it matters | `PENDING` |
| Evaluation criteria | `PENDING` |

Write the summary in your own words after reading the statement, then re-read the statement to confirm nothing was added or omitted.

---

## 3. Users and Roles

| Role | Description | Permissions | Status |
| --- | --- | --- | --- |
| `PENDING` | `PENDING` | `PENDING` | `PENDING` |

Do not define a role that the statement does not imply.

---

## 4. Functional Requirements

Each requirement must be individually testable.

| ID | Requirement | Actor | Priority | Status |
| --- | --- | --- | --- | --- |
| FR-001 | `PENDING` | `PENDING` | `PENDING` | DRAFT |

Priority values: `MUST`, `SHOULD`, `COULD`. Only `MUST` items are required for the demo to count as working.

---

## 5. Non-Functional Requirements

| ID | Requirement | Target | Status |
| --- | --- | --- | --- |
| NFR-001 | `PENDING` | `PENDING` | DRAFT |

Consider at minimum: response time target, expected concurrent users during the demo, mobile support, accessibility baseline, data retention, availability expectations during judging.

---

## 6. Constraints

| ID | Constraint | Impact |
| --- | --- | --- |
| CON-001 | Backend must run on Render | Deployment and process model must match Render's options |
| CON-002 | Frontend must run on Vercel | Build output and environment variable naming depend on the chosen framework |
| CON-003 | Database must be Supabase (PostgreSQL) | Schema, access control, and connection strategy follow Supabase conventions |
| CON-004 | Frontend and backend are separate applications | All communication goes through the documented HTTP API |
| CON-005 | Hackathon time budget is fixed | Scope must remain small; prefer complete features over partial breadth |

---

## 7. Scope

### 7.1 In Scope

- `PENDING`

### 7.2 Out of Scope

- `PENDING`

State explicit exclusions. Out-of-scope items protect the team from scope creep during judging week.

---

## 8. Open Questions

Mirror of the open questions in `PROJECT_CONTEXT.md`. Resolve before the related task starts.

| ID | Question | Blocks | Status |
| --- | --- | --- | --- |
| Q-01 | `PENDING` | `PENDING` | OPEN |

---

## 9. Acceptance Criteria For The Whole Project

The project is demo-ready only when:

- Every `MUST` requirement is `VERIFIED`.
- The demo path runs from a clean database without manual repair.
- No placeholder text, dead buttons, or fake data responses remain in the demo path.
- The deployed frontend and deployed backend are the versions being demonstrated.

---

## 10. Change Log

| Date | Change | By |
| --- | --- | --- |
| 2026-12-09 | Document created as a pending template | Documentation setup |
