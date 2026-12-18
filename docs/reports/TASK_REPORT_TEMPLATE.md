# TASK-XXX — <Task Title>

Copy this file to `docs/reports/TASK-XXX.md` and fill every section. Replace all angle-bracket placeholders. Write in professional English. Do not include secrets or personal data.

---

## 1. Task ID and Title

- **Task ID:** T-XXX
- **Title:** <title as written in TASKS.md>
- **Phase:** <phase number and name from docs/10_DEVELOPMENT_PHASES.md>
- **Date started:** YYYY-MM-DD
- **Date completed:** YYYY-MM-DD
- **Owner:** <agent or person>

---

## 2. Objective

<The objective from TASKS.md, restated in one or two sentences. What must be true when this task is done.>

---

## 3. Implementation Summary

<What was actually done, in order. Enough detail that another engineer can follow the reasoning without reading the diff. Mention the key files and the shape of the change.>

---

## 4. Files Created

| Path | Purpose |
| --- | --- |
| <path> | <why it exists> |

Write "None" if no file was created.

---

## 5. Files Modified

| Path | Change |
| --- | --- |
| <path> | <what changed and why> |

Write "None" if no file was modified.

---

## 6. Dependencies Added or Changed

| Dependency | Version | Reason | Alternative rejected |
| --- | --- | --- | --- |
| <name> | <exact version> | <why needed> | <what was considered instead> |

Write "None" if the manifest is unchanged. Every new dependency must be justified here.

---

## 7. Technical Decisions

| Decision | Options considered | Chosen | Rationale |
| --- | --- | --- | --- |
| <decision> | <options> | <choice> | <why> |

Record decisions that a future reader might otherwise second-guess or reverse.

---

## 8. Testing Performed

<List each verification performed: unit tests, integration tests, API checks, manual steps, build checks. For each, name the exact command or step.>

| Check | Command or step | Level |
| --- | --- | --- |
| <check> | `<command>` | unit / integration / api / e2e / manual |

---

## 9. Actual Test Results

<Paste the real output summary. Never write "should pass" or "looks fine". If a check failed, show the failure.>

```
<actual command output excerpt>
```

| Check | Result | Evidence |
| --- | --- | --- |
| <check> | PASS / FAIL / SKIPPED | <output excerpt or screenshot name> |

---

## 10. Problems Encountered

| Problem | Impact | Resolution |
| --- | --- | --- |
| <problem> | <what it blocked> | <how it was resolved, or that it remains> |

Write "None" if there were none.

---

## 11. Unresolved Issues

| Issue | Severity | Owner decision needed |
| --- | --- | --- |
| <issue> | S1 / S2 / S3 / S4 | <yes / no> |

Write "None" if the task is fully closed. Any open S1 or S2 in scope means the task is not `COMPLETED`.

---

## 12. Next Recommended Task

- **Task ID:** T-XXX
- **Why next:** <dependency or priority reason>
- **Preconditions met:** <yes / no, and what is missing>

---

## 13. Git Commit Information

- **Repository state:** <git repository / not a git repository>
- **Commit hash:** <hash or "N/A — repository is not under version control">
- **Commit message:** <message, in the form `feat(T-XXX): ...`>
- **Branch:** <branch or N/A>
- **Pushed:** <no — requires owner approval / yes, approved by owner>

---

## Acceptance Criteria Verification

| # | Criterion from TASKS.md | Verified | Evidence |
| --- | --- | --- | --- |
| 1 | <criterion> | Yes / No | <how> |
