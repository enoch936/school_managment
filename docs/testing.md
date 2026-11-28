# Testing

## 1. Commands

| Level | Command | Notes |
| :--- | :--- | :--- |
| Backend unit | `pnpm --filter @sms/backend test` | Jest + ts-jest |
| Backend e2e | `pnpm --filter @sms/backend test:e2e` | Supertest; `/health` smoke test with Prisma stubbed, no DB required |
| Frontend unit | `pnpm --filter @sms/frontend test` | Vitest + jsdom |
| Frontend e2e | `pnpm --filter @sms/frontend test:e2e` | Playwright smoke tests; CI installs Chromium |
| Typecheck | `pnpm -r typecheck` | Strict TypeScript |
| Lint | `pnpm -r lint` | ESLint per workspace |
| Format | `pnpm format:check` | Full Prettier check for source, config, docs, and scripts |
| Prisma schema | `pnpm --filter @sms/backend exec prisma validate` | Requires `DATABASE_URL` |
| Load probe | `k6 run scripts/load-test.k6.js` | Ramped synthetic traffic, not a capacity proof |

## 2. Baseline

Current local results: backend **20 suites / 87 tests**, frontend **4 files / 14 tests**, backend
e2e **1 test**, and frontend e2e **3 tests**. Typecheck, full format check, both builds, Prisma
validate/generate, and lint passed; lint has 0 errors and 22 backend `no-explicit-any` warnings.

Coverage includes finance minor-unit arithmetic, grading, pagination, authorization contexts and
resource checks, schools, staff, students, timetables, assignments, discipline-health, queue
failures and filters, announcement visibility, message/notification tenancy, atomic inventory
movement, payroll validation, storage ownership, signed student photos, and frontend auth refresh.

## 3. CI

`.github/workflows/ci.yml` uses Node **22.13.0** and pnpm **11.21.0**, installs with
`--frozen-lockfile`, runs the full `pnpm format:check`, Prisma validate/generate, backend typecheck,
lint, unit tests, e2e tests, build, then frontend typecheck, lint, unit tests, build, Playwright
Chromium install, and frontend e2e. A failing command fails the job. CI supplies dummy secrets for
validation; it does not start Postgres, Redis, or a container daemon.

## 4. New-phase modules

`admissions`, `documents`, `inventory`, `payroll`, `communication`, `jobs`, and the extended
`storage` API are present and covered by the current local unit runs. Live Postgres integration,
migration application, backup/restore, containers, and load testing remain unverified; see
`implementation-status.md`.

## 5. Load testing

The k6 script uses a `ramping-vus` scenario and reports p95, p99, error rate, check rate, and
request count from its own results. `--vus`/`--duration` are not used; choose `LOAD_TEST_PROFILE`
(`smoke` or `ramp`) and optionally set `API_BASE_URL` and `API_TOKEN`. Thresholds are targets for
that synthetic profile, not evidence that the system serves 100,000 concurrent users.
