# Database Schema

## 1. Overview

Prisma 6 manages a PostgreSQL database. Local and production Compose both use PostgreSQL **16**
(`postgres:16-alpine`). The datasource declares `url = env("DATABASE_URL")` and
`directUrl = env("DATABASE_URL_UNPOOLED")`; the latter is required for migrations.

```mermaid
erDiagram
    Organization ||--o{ School : owns
    Organization ||--o{ Membership : scopes
    School ||--o{ Campus : contains
    School ||--o{ AcademicYear : conducts
    AcademicYear ||--o{ Class : schedules
    Class ||--o{ Enrollment : contains
    Student ||--o{ Enrollment : joins
    Student ||--o{ AttendanceRecord : attends
    Student ||--o{ Invoice : receives
    Invoice ||--o{ PaymentAllocation : settles
    Payment ||--o{ PaymentAllocation : funds
    School ||--o{ SchoolAsset : tracks
    School ||--o{ PurchaseRequest : requests
    Staff ||--o{ Payslip : paid_by
    PayrollRun ||--o{ Payslip : contains
    Student ||--o{ AdmissionApplication : applies
    AdmissionApplication ||--o{ AdmissionChecklistItem : requires
```

## 2. Conventions

- Primary keys are UUID strings (`@default(uuid())`), reducing enumeration risk but not replacing
  authorization checks.
- Tenant-owned rows are reachable from `Organization`, usually through `organizationId` and/or a
  `schoolId` foreign key. The application supplies those predicates from the validated principal;
  there is no database RLS policy.
- Money uses integer **minor units** (`totalMinor`, `balanceMinor`, `amountMinor`, etc.) with ETB as
  the default currency.
- Many entities use soft deletion via `deletedAt`.
- Most temporal fields use `@db.Timestamptz(6)`.

## 3. Core entity catalog

| Entity | Responsibility | Notable constraint |
| :--- | :--- | :--- |
| `Organization` | Tenant root | Unique slug |
| `School`, `Campus` | Institution hierarchy | Unique `(organizationId, code)`, `(schoolId, code)` |
| `User`, `UserOrganization`, `Membership`, `UserRole` | Identity and tenancy | Membership unique by user/org/school/campus/role |
| `Role`, `Permission`, `RolePermission` | RBAC catalog | Unique `(organizationId, key)` for roles |
| `Session`, `RefreshToken`, `MfaFactor` | Auth state | Refresh tokens stored hashed, in families |
| `AcademicYear`, `Term`, `Class`, `Subject`, `Section` | Academic structure | Per-school scoping |
| `Student`, `Enrollment`, `Guardian`, `StudentGuardian` | SIS and relationships | Unique student numbers, enrollment per year |
| `AttendanceRecord`, `Assignment`, `Submission`, `Exam`, `ExamAttempt` | Learning records | Status/date indexes |
| `Invoice`, `Payment`, `PaymentAllocation`, `FeeStructure` | Finance | Idempotency keys and minor units |
| `Book`, `BookCopy`, `Loan`, `Vehicle`, `Route`, `RouteStop` | Library and transport | Barcodes / route assignments |
| `AuditEvent`, `Notification`, `Message` | Audit and communication | Organization-scoped indexes |

## 4. Extended operations migration

Migration `20261128000000_extended_operations` adds seven models:

| Model | Purpose |
| :--- | :--- |
| `AdmissionApplication` | Applicant pipeline linked to a school |
| `AdmissionChecklistItem` | Per-application requirements |
| `Certificate` | Issued student/institution certificates |
| `SchoolAsset` | Inventory/facilities asset records |
| `PurchaseRequest` | Procurement approval workflow |
| `PayrollRun` | Payroll period and approval state |
| `Payslip` | Per-staff payroll line items |

These models were added by another agent in this phase. Their API groups are present but no test
results are asserted here. See [implementation-status.md](implementation-status.md).
