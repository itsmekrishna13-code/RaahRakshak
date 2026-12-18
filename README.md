# RaahRakshak 
"Har raah ho safe, har safar ho aasan — Raah Rakshak hai smart safety ki nayi pehchan."

---

# Hackathon Project — Documentation Workspace

This repository is the working environment for a hackathon project. The problem statement has **not been released yet**, so this repository currently contains only the documentation system, not an application.

**Status:** Documentation system ready. Application implementation: `PENDING` problem statement.

---

## Purpose

Provide a single, consistent, agent-readable source of truth so that:

- Any AI coding agent can start or resume work without relying on chat history.
- Requirements, architecture, API contract, and deployment steps never drift apart.
- Every task is small, tracked, verified, and reported.

---

## Fixed Technology Preferences

| Area | Choice | Status |
| --- | --- | --- |
| AI coding environment | OpenCode | Fixed |
| Coding workflow | Superpowers methodology | Fixed (principles applied) |
| Database | Supabase (PostgreSQL) | Fixed |
| Backend deployment | Render | Fixed |
| Frontend deployment | Vercel | Fixed |
| Application shape | Separate frontend and backend apps connected through APIs | Fixed |
| Backend language / framework | — | `PENDING` — decided only after the problem statement is available |
| Frontend framework | — | `PENDING` — decided only after the problem statement is available |

---

## Repository Map

```
.
├── AGENTS.md                     # Binding rules for all AI coding agents
├── README.md                     # This file: entry point and map
├── PROJECT_CONTEXT.md            # What we know, what is pending, constraints
├── PROJECT_MEMORY.md             # Living project memory (status, decisions, state)
├── TASKS.md                      # Task board with IDs, dependencies, acceptance criteria
├── PROGRESS.md                   # Chronological progress log by phase
├── HANDOFF.md                    # Handoff brief for the next AI model
├── .env.example                  # Variable names and placeholders only, no secrets
└── docs/
    ├── 01_PROJECT_REQUIREMENTS.md
    ├── 02_TECH_STACK.md
    ├── 03_SYSTEM_ARCHITECTURE.md
    ├── 04_DATABASE_SCHEMA.md
    ├── 05_BACKEND_API.md
    ├── 06_FRONTEND_INTEGRATION.md
    ├── 07_SECURITY.md
    ├── 08_DEPLOYMENT.md
    ├── 09_TESTING.md
    ├── 10_DEVELOPMENT_PHASES.md
    └── reports/
        ├── README.md
        └── TASK_REPORT_TEMPLATE.md
```

---

## Document Index

| Document | Answers |
| --- | --- |
| `AGENTS.md` | How an agent must behave, what is forbidden, when a task is done |
| `PROJECT_CONTEXT.md` | Why this repo exists, fixed constraints, open unknowns |
| `PROJECT_MEMORY.md` | Current status, decisions, known bugs, next action |
| `TASKS.md` | What to build next, in what order, with what acceptance criteria |
| `PROGRESS.md` | What has been achieved, phase by phase, with dates |
| `HANDOFF.md` | Everything a new AI model needs to continue |
| `docs/01_PROJECT_REQUIREMENTS.md` | Requirements capture template and current requirement status |
| `docs/02_TECH_STACK.md` | Approved stack, versions, decision log |
| `docs/03_SYSTEM_ARCHITECTURE.md` | Components, boundaries, request and auth flows |
| `docs/04_DATABASE_SCHEMA.md` | Table conventions, schema template, RLS policy template |
| `docs/05_BACKEND_API.md` | API contract, envelope, errors, endpoint registry |
| `docs/06_FRONTEND_INTEGRATION.md` | API base URL, CORS, client-side integration rules |
| `docs/07_SECURITY.md` | Secret handling, validation, auth, access control checklist |
| `docs/08_DEPLOYMENT.md` | Supabase, Render, Vercel procedures and verification |
| `docs/09_TESTING.md` | Test levels, commands, smoke and regression checklists |
| `docs/10_DEVELOPMENT_PHASES.md` | Phase plan with exit gates |
| `docs/reports/README.md` | Report naming and lifecycle rules |
| `docs/reports/TASK_REPORT_TEMPLATE.md` | The 13-section report template |

---

## How to Start a Work Session

1. Read `AGENTS.md`.
2. Read `PROJECT_CONTEXT.md`, `PROJECT_MEMORY.md`, `TASKS.md`, `HANDOFF.md`.
3. Open the `docs/` file relevant to the task.
4. Follow the task workflow in `AGENTS.md` section 3.

## How to Hand Off to Another AI Model

1. Make sure `PROJECT_MEMORY.md`, `PROGRESS.md`, and `TASKS.md` are current.
2. Update `HANDOFF.md` with the exact next action.
3. The next model starts from `HANDOFF.md`, not from a chat log.

---

## Language Policy

- Repository content: professional English only.
- Chat with the project owner: short, simple Hinglish.

---

## Ground Rules

- No application code exists yet, by design.
- No credentials, URLs, or identifiers are invented anywhere in this repository.
- Anything unknown is written as `PENDING`.
