# ADR 001: Logical Multi-Tenancy via Server-Side Principal Scoping

## Status

Accepted; clarified in this phase.

## Context

Multiple organizations, schools, and campuses share one database. A JWT that carries tenant IDs
would be stale after membership changes and would tempt services to trust client input.

## Decision

- Use a shared database and shared schema with logical isolation by `organizationId`,
  `schoolId`, and `campusId`.
- The JWT payload is limited to `sub`, `email`, `sid`, and `type`.
- `JwtAuthGuard` builds a principal from DB memberships and role permissions on every request
  (short Redis cache). Active context is selected from `x-organization-id`, `x-school-id`,
  `x-campus-id`, and `x-academic-year-id` headers and validated against those memberships.
- Service queries and resource-authorization helpers apply the resulting scope.

## Consequences

- Tenant changes take effect within the principal cache TTL; no token claim rewrite is needed.
- Isolation is an application responsibility. Every new query must keep tenant predicates; there
  is no Postgres RLS backstop and no absolute guarantee against IDOR bugs.
- Platform-admin behavior is explicit: bypasses tenant selection but audits sensitive access.
