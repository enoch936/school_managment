# User Roles & Permissions

The seeded catalog contains **25 system roles** from `backend/src/common/constants/roles.ts` and the
permission keys from `permissions.ts`. Values shown below are the actual lowercase keys used in the
database and code (not uppercase display names).

## 1. System roles

`platform_super_admin`, `school_owner`, `school_admin`, `campus_admin`, `principal`,
`vice_principal`, `registrar`, `admissions_officer`, `academic_coordinator`, `department_head`,
`teacher`, `assistant_teacher`, `student`, `parent`, `accountant`, `cashier`, `hr_manager`,
`payroll_officer`, `librarian`, `transport_manager`, `nurse`, `counselor`, `examination_officer`,
`it_support`, `auditor`.

Organizations may create additional roles scoped to their `organizationId`; system roles have
`organizationId: null`.

## 2. Permission taxonomy

Permissions are `resource:action` strings. Current keys include:

- Platform/tenancy: `platform:manage`, `organization:read|manage`, `school:read|manage`,
  `campus:read|manage`
- Users/roles: `user:read|manage`, `role:read|manage`
- Academics: `academic-year:read|manage`, `academics:override-closed-year`, `class:read|manage`,
  `subject:read|manage`, `admission:read|manage`, `timetable:read|manage`
- People: `student:read|manage`, `guardian:read|manage`, `teacher:read|manage`, `staff:read|manage`
- Operations: `attendance:read|record|approve`, `assignment:read|manage`, `exam:read|manage`,
  `grade:read|manage|publish`
- Finance: `fee:read|manage`, `invoice:read|manage`, `payment:read|manage`, `payroll:read|manage`
- Resources: `library:read|manage`, `transport:read|manage`, `inventory:read|manage`
- Communication: `announcement:read|manage`, `message:send`
- Sensitive/reporting: `discipline:read|manage`, `health:read|manage`, `report:read|export`,
  `audit:read`, `document:read|manage`

## 3. Enforcement

- `PermissionsGuard` checks `@RequirePermissions(...)` decorators. Platform admins bypass the
  permission check, but sensitive-record access is audited.
- `AuthorizationService` loads role permissions from `RolePermission` and memberships from
  `Membership` / `UserRole`; the JWT carries none of this data.
- `ResourceAuthorizationService` adds relationship checks (self, guardian link, teacher
  assignment), school/campus scope, academic-year mutability, and record-state rules.

See [authentication-and-authorization.md](authentication-and-authorization.md) for token and cookie
details.
