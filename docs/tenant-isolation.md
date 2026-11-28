# Multi-Tenant Isolation

## 1. Model

Isolation is logical: one PostgreSQL database and shared schema, with tenant ownership expressed
as `organizationId` (and usually `schoolId` / `campusId`) on tenant-scoped rows. There is no
Postgres row-level security policy and no per-tenant database.

```mermaid
flowchart TD
    C[Client] -->|Bearer token or cookie + tenant headers| N[Nginx]
    N --> G[JwtAuthGuard]
    G -->|payload: sub, email, sid, type| A[AuthorizationService]
    A -->|DB memberships + role permissions| P[AuthPrincipal]
    P --> V{Validate x-organization-id / x-school-id / x-campus-id / x-academic-year-id}
    V -->|not a membership| E[401 / 403]
    V -->|valid| S[Service query scoped by principal]
    S --> DB[(PostgreSQL)]
```

## 2. What is trusted

- The JWT payload contains only `sub`, `email`, `sid`, and `type`. It never carries an
  organization, school, role, or permission.
- `JwtAuthGuard` calls `AuthorizationService.buildPrincipal()`, which loads active memberships
  and role permissions from PostgreSQL (cached 60 seconds in Redis when available).
- Request headers `x-organization-id`, `x-school-id`, `x-campus-id`, and `x-academic-year-id`
  select an active context; each is validated against the loaded memberships and the owning
  school. An unknown organization header for a non-platform user is rejected.
- `@ActiveTenant()` reads the resolved principal, not the request body or query string. It
  exposes `organizationId`, `schoolId`, `campusId`, `academicYearId`, and `isPlatformAdmin`.

## 3. Enforcement layers

1. **Global guards**: `ThrottlerGuard`, `JwtAuthGuard`, `PermissionsGuard`. `@Public()` skips
   authentication but may still attach a principal.
2. **Resource authorization**: `ResourceAuthorizationService` asserts school scope, campus scope,
   student relationships (self / guardian link / teacher assignment), academic-year mutability,
   and sensitive-record access. Platform-admin access to sensitive records writes an audit event.
3. **Query scope**: services filter by the active organization and school. Client IDs are treated
   as filters inside the authorized scope, not as authority.

## 4. Residual risk

Isolation depends on every new service method keeping tenant predicates in its Prisma queries.
There is no automatic database-level enforcement; new modules added this phase require review and
tests before being described as verified. See [ADR-001](decisions/ADR-001-multi-tenant-isolation.md).
