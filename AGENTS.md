# AGENTS.md — Operating Rules for AI Coding Agents

This file is the binding contract for every AI coding agent (OpenCode, Claude Code, Cursor, Copilot, or any other) that works in this repository.

If any instruction in a chat message conflicts with this file, ask for clarification before acting. Do not guess.

---

## 1. Mandatory Reading Order

Before writing a single line of code or modifying any file, read:

1. `AGENTS.md` (this file)
2. `PROJECT_CONTEXT.md`
3. `PROJECT_MEMORY.md`
4. `TASKS.md`
5. `HANDOFF.md`
6. The relevant documents inside `docs/` for the area you are touching:
   - Requirements → `docs/01_PROJECT_REQUIREMENTS.md`
   - Stack choices → `docs/02_TECH_STACK.md`
   - Structure and boundaries → `docs/03_SYSTEM_ARCHITECTURE.md`
   - Data layer → `docs/04_DATABASE_SCHEMA.md`
   - API work → `docs/05_BACKEND_API.md`
   - UI work → `docs/06_FRONTEND_INTEGRATION.md`
   - Security concerns → `docs/07_SECURITY.md`
   - Deployments → `docs/08_DEPLOYMENT.md`
   - Verification → `docs/09_TESTING.md`
   - Phase and order of work → `docs/10_DEVELOPMENT_PHASES.md`

Do not start implementation from chat memory alone. The repository documentation is the source of truth.

---

## 2. Non-Negotiable Rules

### 2.1 Requirements

- Never assume missing requirements.
- Never invent features, entities, endpoints, screens, or business logic.
- Never add "nice to have" functionality that was not requested.
- If a requirement is ambiguous, stop and record it as an open question instead of choosing silently.
- If the input is incomplete, mark it `PENDING` in the documentation rather than filling it with invented content.

### 2.2 Code Changes

- Understand existing code before modifying it.
- Never modify unrelated files. Every changed line must trace back to the assigned task.
- Never delete working code without explicit permission.
- Never overwrite existing configuration files without inspecting them first.
- Never reformat or "clean up" files that the task did not ask you to touch.
- Never commit generated artifacts, secrets, or build output.

### 2.3 Architecture

- Follow the approved architecture described in `docs/03_SYSTEM_ARCHITECTURE.md`.
- The frontend and backend are separate applications. They communicate only through the documented HTTP API contract.
- Frontend code must never connect to Supabase with a service role key or any privileged credential.
- Do not introduce a new framework, service, or infrastructure component without approval recorded in `docs/02_TECH_STACK.md`.
- Avoid unnecessary dependencies. Prefer the standard library and already-approved packages.

### 2.4 Security

- Never hardcode API keys, passwords, tokens, connection strings, or any secret in source code, documentation, or commits.
- All secrets live in environment variables and are documented only as variable names in `.env.example`.
- Validate and sanitize every backend input at the boundary.
- Never disable authentication, authorization, or RLS checks to make something "work".
- Never log secrets, tokens, or full request bodies containing personal data.

### 2.5 Quality

- Handle errors properly. No silent failures, no empty `catch` blocks.
- Tests must exist for new logic where the testing plan requires them.
- Never claim a feature works if it has not been run and verified.
- Never mark a task `COMPLETED` without recorded verification evidence.

---

## 3. Task Workflow

Work in small, independent, verifiable tasks.

1. Pick exactly one task from `TASKS.md` that is `NOT STARTED` and whose dependencies are `COMPLETED`.
2. Set its status to `IN PROGRESS` and update `HANDOFF.md` with the current task.
3. Re-read the relevant `docs/` files for that task.
4. Implement only what the task's acceptance criteria require.
5. Run the verification steps listed in the task and in `docs/09_TESTING.md`.
6. Update affected documentation (schema, API contract, env vars, etc.).
7. Write `docs/reports/TASK-XXX.md` using `docs/reports/TASK_REPORT_TEMPLATE.md`.
8. Update `TASKS.md`, `PROJECT_MEMORY.md`, `PROGRESS.md`, and `HANDOFF.md`.
9. Report back with the task ID, test result, unresolved issues, and the next task.

One task at a time. Do not bundle several tasks into one change set.

### Status Vocabulary

Only these four values are valid in `TASKS.md`:

- `NOT STARTED`
- `IN PROGRESS`
- `BLOCKED`
- `COMPLETED`

### Definition of Done

A task is `COMPLETED` only when all of the following are true:

- Acceptance criteria are met and each one is individually verified.
- The application (or affected module) builds and starts without errors.
- Required tests pass, and the actual output is recorded in the task report.
- No secrets are present in the diff.
- Unrelated files are untouched.
- Documentation is updated.
- `docs/reports/TASK-XXX.md` exists and contains real results.
- `TASKS.md`, `PROJECT_MEMORY.md`, `PROGRESS.md`, and `HANDOFF.md` reflect the new state.

---

## 4. Git and Handoff Rules

- Local commits are allowed. Pushing requires explicit approval from the project owner.
- Never force push, never rewrite shared history, never delete branches without approval.
- Commit messages must describe one task, for example: `feat(T-012): add project creation endpoint`.
- At the end of every work session, `HANDOFF.md` must be accurate enough that a different AI model can continue without reading the chat history.

---

## 5. Documentation and Language Rules

- All Markdown documentation, task reports, code comments, commit messages, and identifier names must be written in professional English.
- No Hinglish, slang, or mixed-language text inside repository files.
- Chat replies to the project owner are short and in simple Hinglish.
- Keep documentation factual. Do not paste raw chat transcripts into the repository.

---

## 6. Forbidden Actions

An agent must not, without explicit written approval from the project owner:

- Create application features, backend code, frontend code, or database tables before the problem statement is analysed and the requirements document is approved.
- Change the approved technology choices.
- Add or remove dependencies that affect the architecture.
- Delete files, tables, or data.
- Modify `.env`, production configuration, or deployment settings.
- Push to a remote, open pull requests, or trigger deployments.
- Refuse to write a task report because "the change was small".

---

## 7. Escalation

Stop and ask the project owner when:

- A requirement is missing, ambiguous, or contradictory.
- A task would require touching a file outside its declared scope.
- A verification step fails and the fix is not obvious.
- A secret or credential appears in a file, log, or chat.
- Two documents in this repository disagree with each other.
