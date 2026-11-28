# Security Controls

This document describes controls present in code and deployment configuration, not an assertion of
formal ASVS certification.

## 1. Identity and sessions

- Passwords: Argon2id, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`.
- Access JWT: 15-minute TTL; payload fields are `sub`, `email`, `sid`, `type`. No role or tenant
  claims.
- Refresh token: opaque, SHA-256 hashed, 30-day TTL, rotating families with reuse detection.
- Cookies: HttpOnly; access `SameSite=Lax`, refresh `SameSite=Strict`; `Secure` controlled by
  `COOKIE_SECURE`. Cookies are **not signed**.
- TOTP MFA and recovery codes are available. Logical download links are HMAC-signed separately.

## 2. Authorization and tenant isolation

- Global `ThrottlerGuard`, `JwtAuthGuard`, and `PermissionsGuard`; `@Public()` endpoints opt out.
- Permissions are loaded from the database, never from the JWT, and cached briefly.
- Tenant context comes from DB memberships validated against `x-organization-id`, `x-school-id`,
  `x-campus-id`, and `x-academic-year-id` headers.
- Resource checks cover school/campus scope, student relationships, closed academic years, and
  health/discipline records. Platform-admin sensitive access is audited.
- ValidationPipe uses `whitelist: true` and `forbidNonWhitelisted: true` to block unknown DTO
  fields; Prisma uses parameterized queries.

## 3. Transport and proxy

- TLS and HSTS terminate at the managed load balancer/ingress. Nginx listens on HTTP only and
  forwards `X-Forwarded-Proto` from the balancer.
- Nginx applies `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, and a CSP on every location via an included snippet. The CSP permits
  inline scripts/styles required by Next.js; it does not enable `unsafe-eval`.
- Rate-limit zones: 5 r/s for `/api/v1/auth/`, 50 r/s for other `/api/` routes. `client_max_body_size`
  is 25 MB; the API enforces a smaller 6 MB JSON limit and 5 MiB upload limit.
- Pino redacts authorization and cookie headers, set-cookie, and sensitive request body fields.

## 4. File storage

- Files are stored locally under `backend/uploads` on a dedicated Docker volume. S3/Cloudinary
  settings exist in env configuration but no S3 adapter is currently bound.
- Uploads restrict MIME types and verify file signatures; keys are generated with UUIDs.
- Private downloads require a valid HMAC-SHA256 signature, expiry (30–900 seconds), and matching
  user; `STORAGE_SIGNING_SECRET` is configurable. Responses use `no-store`, `attachment`, and a
  restrictive CSP. No static `/uploads` path is exposed.

## 5. Known limitations

- `COOKIE_DOMAIN` is not applied to cookies by the current helper.
- Helmet and CSP configuration must be reviewed when adding inline scripts or third-party widgets.
- Isolation relies on service-level query scoping; there is no database RLS backstop.
