# Development Plan

Two-day plan, adapted from the project blueprint. One feature at a time: explain → plan → write → test → explain back → commit.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Monorepo: `backend/` (NestJS) and `frontend/` (React + Vite) in one repository | One link for reviewers, one `docker compose up` |
| D2 | Local PostgreSQL 18 during development; Docker Compose added on Day 2 | PostgreSQL is already installed, so we start faster |
| D3 | First import saves a starting price record (`oldPrice = null`) for every variant. Later imports add a record only when the price changed | The task says to record the price on every import and compare with the most recent record. The first record is the baseline |
| D4 | Validation with `class-validator` DTOs | Standard in NestJS, already known |
| D5 | Errors always returned as `{ "error": { "code", "message" } }` through one global exception filter | Required by the task; one place to keep the format consistent |
| D6 | No Redis or queues | Not required; avoid extra infrastructure |

## Steps

| # | Step | Status |
|---|---|---|
| 0 | Requirements checklist + database design | Done |
| 1 | Project setup: NestJS, Prisma, first migration, validation, error filter | Done |
| 2 | Stores module: add (normalize domain, verify, metadata, no duplicates), list, delete | Done |
| 3 | Shopify client: timeouts, 401/403/404/429/HTML errors, retry with backoff | Done |
| 4 | Normalizer: Shopify JSON → internal model (one place) + unit tests | Done |
| 5 | Import module: all pages, delay, batched upserts in transactions, ImportRun, store status | Done |
| 6 | Price tracking: append-only history, write only on change + tests | Done |
| 7 | Products API: search, filters, sorting, pagination + total; detail; price history | Done |
| 8 | Dashboard endpoint | Done |
| 9 | Frontend: stores, catalog (state in URL), product detail, dashboard | Built; waiting for a visual check in the browser |
| 10 | Docker Compose, `.env.example`, README with architecture and screenshots | Docker Compose tested (db + backend + frontend start with one command); README done; screenshots to do |

**Day 1 (2026-12-18):** steps 0–6. **Day 2 (2026-12-19):** steps 7–10.

If time runs short, cut frontend polish first. Never cut import or price tracking (40% of the grade).

## Definition of done (per step)

- Meets its acceptance criteria in `REQUIREMENTS.md`
- Tested (manually and/or automated), with the real result reported
- Type-check and lint pass
- Explained back in my own words
- Committed
