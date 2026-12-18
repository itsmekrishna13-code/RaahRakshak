# Task Reports

One report per task, written in professional English, containing real results rather than intentions.

---

## 1. Purpose

A task report is the permanent record of what changed, why, how it was verified, and what remains. It is the primary artifact a reviewer or the next AI model reads after `HANDOFF.md`.

Reports are not summaries of chat. They contain only what is true after the work is done.

---

## 2. Naming and Location

- Path: `docs/reports/TASK-XXX.md`, where `XXX` is the numeric part of the task ID (`T-007` → `TASK-007.md`).
- One report per task. Never append a second task's work to an existing report.
- Never rename or delete a report after it is written. A correction is a new dated section inside the report.

---

## 3. Lifecycle

1. **Before implementation** — confirm the task is `IN PROGRESS` in `TASKS.md`.
2. **During implementation** — collect the evidence: commands run, output, decisions, problems.
3. **After verification** — write the report from the template `TASK_REPORT_TEMPLATE.md`.
4. **After the report** — update `TASKS.md`, `PROJECT_MEMORY.md`, `PROGRESS.md`, and `HANDOFF.md`.
5. Only then is the task `COMPLETED`.

---

## 4. Rules

1. Write the report even for small tasks. "The change was small" is not a reason to skip it.
2. Never write a result that was not observed.
3. Record failures and skipped checks explicitly.
4. Never include secrets, tokens, connection strings, or personal data.
5. Reference files by path; reference requirements by ID.
6. Keep it factual and concise; the report is not an essay.
7. If the task touched a document that contains a contract (API, schema, environment variables), state exactly what changed there.

---

## 5. Report Index

Update this table when a report is added.

| Task ID | Title | Status | Date |
| --- | --- | --- | --- |
| T-001 | Create hackathon documentation system | COMPLETED | 2026-12-09 |

---

## 6. Cross-Document Consistency

A report is inconsistent if any of these disagree with it:

- Task status in `TASKS.md`
- Phase state in `PROGRESS.md`
- Summary in `PROJECT_MEMORY.md`
- Next action in `HANDOFF.md`

When they disagree, the report and the source documents must be reconciled in the same session, and the discrepancy is recorded.
