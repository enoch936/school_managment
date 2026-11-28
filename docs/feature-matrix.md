# Functional Feature Matrix (A–T)

Legend: **API present** = backend code exists and is covered by local unit tests;
**UI shell** = a route exists but may only render data; **DB present** = Prisma model exists.
Status reflects local verification only, not live database or full browser workflow verification.
"Complete" is intentionally avoided where no end-to-end workflow was run.

| Section | Module | Backend API | Frontend UI | Database | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| A | Organization & school management | `/schools`, `/authorization/contexts` | `/organization` shell | `Organization`, `School`, `Campus` | API + DB present |
| B | Authentication & identity (JWT/MFA) | `/auth` | `/login`, `/register`, `/forgot-password`, `/settings` | `User`, `Session`, `RefreshToken`, `MfaFactor` | API + DB present; auth unit/e2e tested |
| C | Student information system | `/students` | `/students` | `Student`, `Enrollment` | API + DB present; signed photo tested |
| D | Admissions & enrollment | `/admissions` | Not built | `AdmissionApplication`, `AdmissionChecklistItem` | API + DB present; API tested |
| E | Parents & guardians | `/guardians` | `/guardians` | `Guardian`, `StudentGuardian` | API + DB present |
| F | Staff & HR / payroll | `/staff`; `/payroll` | `/staff` shell | `Staff`, `Teacher`; `PayrollRun`, `Payslip` | APIs present; payroll tested |
| G | Academic structure | `/academic-years`, `/classes`, `/subjects` | `/academics` | `AcademicYear`, `Class`, `Subject` | API + DB present |
| H | Timetables & scheduling | `/timetables` | `/timetables` | `TimetableEntry` | API + DB present |
| I | Attendance management | `/attendance` | `/attendance` | `AttendanceRecord` | API + DB present |
| J | Assignments & LMS | `/assignments` | `/assignments` | `Assignment`, `Submission` | API + DB present |
| K | Examinations & grading | `/examinations` | `/examinations` | `Exam`, `ExamAttempt` | API + DB present |
| L | Finance, billing & invoicing (ETB) | `/finance` | `/finance` | `Invoice`, `Payment`, `PaymentAllocation` | API + DB present |
| M | Library management | `/library` | `/library` | `Book`, `BookCopy`, `Loan` | API + DB present |
| N | Transport management | `/transport` | `/transport` | `Vehicle`, `Route`, `RouteStop` | API + DB present |
| O | Inventory & facilities | `/inventory` | Not built | `SchoolAsset`, `PurchaseRequest` | API + DB present; atomic movement tested |
| P | Communication & notifications | `/notifications`, `/communication`, `/jobs` | Toast/socket integration only | `Notification`, `Message` | APIs present; tenant tests passed |
| Q | Discipline & health records | `/discipline-health` | `/discipline-health` | `DisciplineCase`, `HealthRecord` | API + DB present |
| R | Documents & certificates | `/documents`, `/storage` | Student document upload/list only | `Certificate`; local files | API present; ownership tested |
| S | Reports & analytics | `/reports` | `/reports` | Read models via Prisma aggregations | API + DB present |
| T | Platform administration & audit | `/audit`, `/monitoring/health` | `/audit` | `AuditEvent` | API + DB present |

## Mandatory Student Portal specification

The Student Portal is governed by [student-portal-specification.md](student-portal-specification.md). The baseline permission catalog and seeded student-derived roles are integrated, but the listed workflows remain planned until authoritative backend endpoints, tenant-scoped UI, and tests exist. Do not present them as complete in this matrix.

## Verification notes

- Current local results: backend **20 suites / 87 tests**, frontend **4 files / 14 tests**,
  backend e2e **1 test**, frontend e2e **3 tests**.
- Typecheck, lint, format check, builds, Prisma validate/generate, and both e2e suites passed.
  Lint has 0 errors and 22 backend `no-explicit-any` warnings.
- The production Compose file does not deploy a separate BullMQ worker container; see
  [ADR-004](decisions/ADR-004-signed-storage-and-background-jobs.md).
- No live Postgres integration, migration application, backup/restore, container build, or load test
  was run; see [implementation-status.md](implementation-status.md).
