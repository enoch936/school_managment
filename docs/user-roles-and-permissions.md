# User Roles & Permissions

The seeded catalog contains **27 system roles** from `backend/src/common/constants/roles.ts` and the
permission keys from `permissions.ts`. Values shown below are the actual lowercase keys used in the
database and code (not uppercase display names).

## 1. System roles

`platform_super_admin`, `school_owner`, `school_admin`, `campus_admin`, `principal`,
`vice_principal`, `registrar`, `admissions_officer`, `academic_coordinator`, `department_head`,
`teacher`, `assistant_teacher`, `student`, `class_representative`, `student_council`, `parent`,
`accountant`, `cashier`, `hr_manager`, `payroll_officer`, `librarian`, `transport_manager`, `nurse`,
`counselor`, `examination_officer`, `it_support`, `auditor`.

Organizations may create additional roles scoped to their `organizationId`; system roles have
`organizationId: null`.

## 2. Permission taxonomy

Permissions are `resource:action` strings. Current keys include:

- Platform/tenancy: `platform:manage`, `organization:read|manage`, `school:read|manage`,
  `campus:read|manage`
- Users/roles: `user:read|manage`, `role:read|manage`
- Academics: `academic-year:read|manage`, `academics:override-closed-year`, `class:read|manage`,
  `subject:read|manage`, `admission:read|manage`, `timetable:read|manage`
- People: `student:read|manage`, `guardian:read|manage`, `teacher:read|manage`, `staff:read|manage`,
  `profile:read`, `profile:update-request`, `digital-id:read`, `personal-calendar:read`
- Operations: `attendance:read|record|approve`, `assignment:read|submit|manage`, `exam:read|manage`,
  `exam-paper:read`, `answer-key:read`, `grade:read|manage|publish`, `appeal:create|read`,
  `service-request:create|read`, `learning-material:read`
- Finance: `fee:read|manage`, `fee-waiver:request`, `invoice:read|manage`, `payment:read|manage`,
  `payroll:read|manage`
- Resources: `library:read|reserve|renew|report|manage`, `transport:read|request|manage`,
  `inventory:read|manage`
- Communication: `announcement:read|manage`, `message:read|send|report`,
  `class-representative:read`, `class-discussion:read|write|manage`, `event:read|register`,
  `club:read|join`, `student-council:read`, `election:vote`, `poll:vote`, `feedback:submit`
- Sensitive/reporting: `discipline:read|manage`, `health:read|manage`, `counseling:request`,
  `safety:report`, `report:read|export`, `audit:read`, `document:read|request|manage`,
  `notification:read|manage`, `goal:manage`, `study-plan:manage`, `portfolio:manage`

## 3. Student portal baseline

`student`, `class_representative`, and `student_council` receive the mandatory Student Portal baseline from `backend/prisma/seed.ts`. The baseline grants read/submit/request/vote capabilities for the student's own authorized records and records them in [student-portal-specification.md](student-portal-specification.md).

- `student`: full personal academic workspace, own published records, teacher messaging, assignments, appeals, requests, events, clubs, library, transport, wellbeing requests, notifications, analytics, and identity.
- `class_representative`: baseline plus `class-discussion:manage`; no grade, attendance, confidential record, or private conversation access.
- `student_council`: baseline plus `class-discussion:manage` and council visibility; no administrative permissions.

Prohibited for all student-derived roles: editing official grades or attendance, approving own appeals, accessing other students' private records, accessing unreleased examinations or answer keys, and viewing restricted health records.

## 4. Enforcement

- `PermissionsGuard` checks `@RequirePermissions(...)` decorators. Platform admins bypass the
  permission check, but sensitive-record access is audited.
- `AuthorizationService` loads role permissions from `RolePermission` and memberships from
  `Membership` / `UserRole`; the JWT carries none of this data.
- `ResourceAuthorizationService` adds relationship checks (self, guardian link, teacher
  assignment), school/campus scope, academic-year mutability, and record-state rules.

See [authentication-and-authorization.md](authentication-and-authorization.md) for token and cookie
details.
