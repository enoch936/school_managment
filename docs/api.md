# REST API Reference

Base path: `/api/v1` (global prefix `api`, URI version `1`). Swagger is served at `/api/docs`.
Health probes are excluded from the prefix: `GET /health` (liveness) and `GET /health/ready`
(readiness). A database-backed duplicate lives at `GET /api/v1/monitoring/health`.

## 1. Conventions

- **Authentication**: `Authorization: Bearer <access_token>` or the `sms_access_token` HttpOnly
  cookie. Refresh uses `sms_refresh_token` or the request body.
- **JWT payload**: exactly `sub`, `email`, `sid` (session id), `type: 'access'`. It contains no
  tenant, role, or permission claims.
- **Tenant context**: the server loads memberships and permissions from PostgreSQL, then applies
  the validated `x-organization-id`, `x-school-id`, `x-campus-id`, and `x-academic-year-id`
  headers. Client-supplied IDs are validated against memberships; they never grant access by
  themselves.
- **Success envelope**: `{ "success": true, "data": T, "meta"?: PaginationMeta }`. Health routes
  keep their Terminus `{ status, info, error, details }` shape.
- **Error envelope**: `{ "statusCode", "code", "message", "details"?, "path", "requestId"?,
  "timestamp" }`. This is not RFC 7807.

## 2. Endpoint groups

| Group | Prefix | Notes |
| :--- | :--- | :--- |
| Auth & identity | `/api/v1/auth` | `register`, `login`, `refresh`, `logout`, `me`, `forgot-password`, `reset-password`, `change-password`, `verify-email`, `mfa/setup`, `mfa/confirm`, `mfa/disable` |
| Authorization | `/api/v1/contexts`, `/api/v1/roles` | Available contexts, active context, role management |
| Schools | `/api/v1/schools` | Schools, campuses, academic years, classes, subjects |
| Users & people | `/api/v1/users`, `/api/v1/students`, `/api/v1/guardians`, `/api/v1/staff` | Core SIS and HR directories |
| Academic operations | `/api/v1/timetables`, `/api/v1/attendance`, `/api/v1/assignments`, `/api/v1/examinations` | Timetables, attendance, LMS, grading |
| Finance | `/api/v1/finance` | Fee structures, invoices, payments; integer minor units |
| Resources | `/api/v1/library`, `/api/v1/transport`, `/api/v1/reports` | Books, fleet, analytics and CSV export |
| Sensitive records & audit | `/api/v1/discipline-health`, `/api/v1/audit` | Role and relationship gates apply |
| Notifications | `/api/v1/notifications`, WebSocket `/notifications` | Socket.IO namespace at `/socket.io/` |
| Storage | `/api/v1/storage` | `POST /upload`, `GET /download` with HMAC-signed links |
| Operational APIs | `/api/v1/admissions`, `/documents`, `/inventory`, `/payroll`, `/communication`, `/jobs` | Present and covered by local unit tests |

## 3. Authentication details

- Access JWT TTL is 15 minutes (`JWT_ACCESS_TTL`); refresh TTL is 30 days (`JWT_REFRESH_TTL`).
- Password hashing is Argon2id with `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`.
- Refresh tokens are opaque, stored as SHA-256 hashes in families; rotation reuse revokes the
  family.
- Access cookie: HttpOnly, `SameSite=Lax`, `Secure` when `COOKIE_SECURE=true`. Refresh cookie:
  HttpOnly, `SameSite=Strict`, same `Secure` setting. **Cookies are not signed.**
- `COOKIE_DOMAIN` is validated and supplied by deployment configuration, but the current cookie
  helper does not set the `domain` attribute.

## 4. Examples

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"..."}'

curl http://localhost:4000/api/v1/students?page=1\&pageSize=20 \
  -H 'Authorization: Bearer <access_token>' \
  -H 'x-organization-id: <org-uuid>'
```

Use `/api/proxy/...` through the Next.js app for same-origin browser calls; `next.config.ts`
rewrites that path to `API_UPSTREAM_URL` and forwards the tenant headers set by `src/lib/api/client.ts`.
