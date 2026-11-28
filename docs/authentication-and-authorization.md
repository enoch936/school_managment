# Authentication & Authorization

## 1. Authentication

- Passwords: Argon2id via `PasswordService` with `memoryCost: 19456`, `timeCost: 2`,
  `parallelism: 1`.
- Access token: signed JWT, 15-minute TTL by default. Payload fields are **only** `sub`, `email`,
  `sid`, and `type: 'access'`.
- Refresh token: opaque token, 30-day TTL, stored as SHA-256 hash in a token family. Rotation is
  single-use; reuse revokes the family and active sessions.
- Cookies: `sms_access_token` (HttpOnly, `SameSite=Lax`) and `sms_refresh_token` (HttpOnly,
  `SameSite=Strict`). Both use `Secure` when `COOKIE_SECURE=true`. **They are not signed cookies**;
  their contents are validated as JWT/opaque tokens by the server.
- MFA: TOTP setup/confirm/disable endpoints using `otplib`; recovery codes are generated on
  confirmation.
- Public flows: register, login, refresh, forgot/reset password, verify email. Authenticated flows:
  logout, `me`, change-password, MFA management.

## 2. Authorization

- RBAC: `Role` → `Permission` through `RolePermission`; users receive roles through `Membership`
  and `UserRole`. Permission keys use `resource:action`.
- `PermissionsGuard` enforces `@RequirePermissions(...)`; platform admins bypass permission checks
  but sensitive-record access is audited.
- The principal is rebuilt from DB state on each request (60-second cache) and includes
  memberships, role keys, permissions, and the validated active context.

## 3. Tenant context

- The JWT has no tenant claims. `x-organization-id`, `x-school-id`, `x-campus-id`, and
  `x-academic-year-id` headers are used to select an active context.
- `AuthorizationService` validates those headers against DB memberships and owning schools before
  applying them; `@ActiveTenant()` reads the result from the request principal.
- `ResourceAuthorizationService` adds relationship checks for students, guardians, teachers,
  campuses, academic years, and sensitive health/discipline records.

## 4. Configuration notes

- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `STORAGE_SIGNING_SECRET` are separate secrets;
  the storage signer falls back to the access secret only if unset.
- `COOKIE_DOMAIN` is accepted by environment validation and set in Compose, but the current
  `cookie.util.ts` does not emit a `domain` attribute.
