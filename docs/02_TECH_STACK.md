# 02 — Technology Stack

This document records approved technology choices and the reasons for them. Anything not listed as approved is not approved.

---

## 1. Fixed Choices

| Layer | Choice | Version | Status |
| --- | --- | --- | --- |
| AI coding environment | OpenCode | current | FIXED |
| Coding workflow | Superpowers methodology | — | FIXED |
| Database | Supabase (PostgreSQL) | managed | FIXED |
| Backend hosting | Render | — | FIXED |
| Frontend hosting | Vercel | — | FIXED |
| App shape | Separate frontend and backend applications | — | FIXED |
| Version control | Git | current | FIXED |
| Documentation language | Professional English | — | FIXED |

---

## 2. Undecided Choices

These are intentionally blank. They may be decided only after the problem statement is analysed in `docs/01_PROJECT_REQUIREMENTS.md`.

| Layer | Choice | Decision task | Status |
| --- | --- | --- | --- |
| Backend language | `PENDING` | T-003 | NOT DECIDED |
| Backend framework | `PENDING` | T-003 | NOT DECIDED |
| Backend package manager | `PENDING` | T-003 | NOT DECIDED |
| API style (REST / RPC / GraphQL) | `PENDING` — REST is the default assumption | T-003 | NOT DECIDED |
| Frontend framework | `PENDING` | T-004 | NOT DECIDED |
| Frontend styling approach | `PENDING` | T-004 | NOT DECIDED |
| Authentication provider | `PENDING` — Supabase Auth is the default candidate | T-004 | NOT DECIDED |
| Background jobs / queues | `PENDING` — only if requirements demand it | T-003 | NOT DECIDED |

---

## 3. Decision Criteria

When choosing a framework, score each candidate against:

1. **Requirement fit** — does it do what `docs/01_PROJECT_REQUIREMENTS.md` requires without workarounds?
2. **Time to first working slice** — hackathon budget matters more than elegance.
3. **Team familiarity** — the owner must be able to debug it during the demo.
4. **Hosting compatibility** — must run on Render (backend) or Vercel (frontend) without paid add-ons.
5. **Dependency weight** — fewer moving parts is better.
6. **Debuggability** — can a failure be diagnosed from logs alone?

Record the comparison, not just the winner.

---

## 4. Decision Log

| ID | Date | Decision | Alternatives considered | Rationale |
| --- | --- | --- | --- | --- |
| D-001 | 2026-12-09 | Separate frontend and backend applications with an HTTP API boundary | Single monolith | Fixed by the project owner; enables independent deployment and clearer ownership |
| D-002 | 2026-12-09 | Supabase (PostgreSQL) as the only database | Other managed Postgres, local Postgres | Fixed by the project owner; provides managed Postgres with access control built in |
| D-003 | 2026-12-09 | Repository documentation in English only | Mixed language | Keeps documentation usable by any agent or reviewer |
| D-004 | 2026-12-09 | Backend and frontend frameworks left undecided | Choosing immediately | Requirements are unknown; choosing now would be an assumption |

Add a row for every architectural commitment. Never edit a past row; supersede it with a new one.

---

## 5. Version Pinning Rules

- Pin exact versions in the dependency manifest once a framework is chosen.
- Do not use `latest` in any dependency specification.
- Record the runtime version (for example, a language version) in `docs/08_DEPLOYMENT.md` and configure it on Render and Vercel to match.
- Update versions deliberately and record the change in the decision log.

---

## 6. Dependency Policy

- Prefer the standard library and the framework's built-in features.
- Every new dependency must be justified in the task that introduces it, in `docs/reports/TASK-XXX.md`.
- No dependency may be added solely for convenience if it can be written in a few lines.
- Never install packages globally for project functionality.
- Review licenses: all dependencies must permit use in a hackathon submission.

---

## 7. Tooling

| Tool | Purpose | Status |
| --- | --- | --- |
| OpenCode | Development agent and editor integration | FIXED |
| Git | Version control | FIXED |
| Supabase dashboard | Database administration | FIXED |
| Render dashboard | Backend deployment | FIXED |
| Vercel dashboard | Frontend deployment | FIXED |
| Backend linter/formatter | `PENDING` — aligns with T-003 | NOT DECIDED |
| Frontend linter/formatter | `PENDING` — aligns with T-004 | NOT DECIDED |
| Automated test runner | `PENDING` — aligns with T-003 and T-004 | NOT DECIDED |

---

## 8. Superpowers Workflow Mapping

The Superpowers methodology is applied as a workflow discipline. Individual skills are used only if they are confirmed available in the current environment; they must not be assumed.

| Superpowers stage | Applied here as | Artifact |
| --- | --- | --- |
| Understand requirements | Requirement capture | `docs/01_PROJECT_REQUIREMENTS.md` |
| Brainstorm and plan | Candidate comparison | This document, sections 2 and 4 |
| Design architecture | Component and boundary design | `docs/03_SYSTEM_ARCHITECTURE.md` |
| Break work into tasks | Task decomposition | `TASKS.md` |
| Implement incrementally | One task at a time | `AGENTS.md` section 3 |
| Test changes | Verification per task | `docs/09_TESTING.md` |
| Review code | Self-review against acceptance criteria | `docs/reports/TASK-XXX.md` |
| Document results | Task reports | `docs/reports/` |
