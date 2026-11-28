# Implementation Status & Verification Ledger

This ledger reflects the current working tree after the latest review fixes. Commands were run locally
with pnpm; GitHub Actions has not run for this revision.

## 1. Current verification

| Check | Command | Result |
| :--- | :--- | :--- |
| Formatting | `pnpm format` then `pnpm format:check` | Passed; all matched files use Prettier style |
| Typecheck | `pnpm typecheck` | Passed for backend and frontend |
| Lint | `pnpm lint` | Passed with 0 errors; backend has 22 `no-explicit-any` warnings, frontend clean |
| Backend unit | `pnpm test` | 20 suites / 87 tests passed |
| Frontend unit | `pnpm test` | 4 files / 14 tests passed |
| Backend e2e | `pnpm --filter @sms/backend test:e2e` | 1 test passed; Jest reported an open-handle warning after completion |
| Frontend e2e | `pnpm --filter @sms/frontend test:e2e` | 3 Playwright tests passed locally |
| Build | `pnpm build` | NestJS build and Next.js production build passed; 25 static pages generated |
| Prisma schema | `pnpm --filter @sms/backend exec prisma validate` | Passed |
| Prisma client | `pnpm --filter @sms/backend prisma:generate` | Passed after adding `organizationId` fields |

The generated Prisma client was stale after the schema change and was regenerated. The earlier
`AnnouncementQueryDto` test helper error was fixed by using a real `new AnnouncementQueryDto()`.

## 2. Implemented surface

- Original modules: auth, authorization, schools, academics, students, guardians, examinations,
  finance, library, transport, reports, attendance, staff, timetables, assignments,
  discipline-health, dashboard, notifications, monitoring, audit, storage.
- Added operational modules: admissions, documents, inventory, payroll, communication, jobs, and
  extended storage with signed downloads.
- New Prisma models in migration `20261128000000_extended_operations`:
  `AdmissionApplication`, `AdmissionChecklistItem`, `Certificate`, `SchoolAsset`,
  `PurchaseRequest`, `PayrollRun`, `Payslip`.
- Recent review fixes are covered by regression tests in `jobs.service.spec.ts`,
  `communication.service.spec.ts`, `inventory.service.spec.ts`, `payroll.service.spec.ts`,
  `students.service.spec.ts`, `client.test.ts`, and the touched service specs.

There are 21 App Router `page.tsx` files: public landing, three auth pages, and seventeen portal
pages. Several portal pages remain thin data-display shells; see `feature-matrix.md`.

## 3. Recent fixes

- Jobs: enqueue failures persist `FAILED` with `QUEUE_UNAVAILABLE`; processors claim `QUEUED` jobs
  atomically, avoid overwriting cancelled jobs, and complete only from `RUNNING`; export filters
  are validated and applied; signed download URL endpoint added.
- Communication: announcements are visible to non-managers only when published and audience-matched;
  messages and notifications are tenant-scoped with legacy `null` rows still readable.
- Inventory and payroll: stock movement is an atomic conditional update; deductions above earnings
  are rejected.
- Assets: `updateSchoolAsset()` already blocks updates to `DISPOSED` assets.
- Storage and documents: sensitive uploads require ownership, keys are owner-scoped, upload roles are
  enforced, the 4 MiB body-safe cap is applied, and document create/update checks key ownership.
- Frontend: auth bootstraps on mount, persisted user/principal state was removed, concurrent 401s
  share one refresh, malformed responses raise `ApiError`, downloads retry refresh once, upload size
  matches the backend, role changes refresh permissions/contexts, and student photos use a signed
  backend endpoint.

## 4. Known gaps and unverified work

- Docker CLI is available, but the daemon was unavailable: `failed to connect to the docker API at
  npipe:////./pipe/dockerDesktopLinuxEngine`. No image builds or container runs were performed.
- `docker compose -f docker-compose.prod.yml config --quiet` failed without
  `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, and `STORAGE_SIGNING_SECRET` values.
- Migration `20261128000000_extended_operations` was not applied to a live database; no live
  Postgres integration, migration, backup/restore, or load test was run.
- Background workers only start at boot when Redis is reachable; Redis started later requires an app
  restart.
- `JobStatus` has no `CANCELLED`; cancellation remains `FAILED` with a `CANCELLED` marker.
- Announcement `ROLE` and `STUDENT` targets reuse the schema `classId` field.
- `COOKIE_DOMAIN` is validated and supplied by Compose, but `cookie.util.ts` does not set the cookie
  `domain` attribute.
- Document view/download actions and upload orphan cleanup are not implemented. Tenant cache safety
  is currently handled by `queryClient.removeQueries()` on active context change, not per-query
  school-scoped keys.
- Backend e2e passes but Jest reports an open handle after completion; the Nest app is closed in
  `afterAll`, so this likely comes from remaining infrastructure clients.
- Student Portal capabilities are now bound by `docs/student-portal-specification.md`, and the baseline permission catalog/seed roles are integrated. Most advanced workflows still need authoritative backend models, endpoints, tenant-scoped UI, and tests before they can be reported as implemented.
- `scripts/load-test.k6.js` is a synthetic ramped probe, not proof of 100k-user capacity.

## 5. CI

`.github/workflows/ci.yml` uses Node 22.13.0 and pnpm 11.21.0, installs with `--frozen-lockfile`,
runs the full `pnpm format:check`, validates and generates Prisma, typechecks, lints, tests and builds
both workspaces, runs backend e2e, installs the Chromium browser for Playwright, and runs frontend
e2e. CI supply dummy secrets for validation; it does not start Postgres, Redis, or a container daemon.
