# Threat Model

## 1. Attack surface

```mermaid
flowchart TD
    A[External or insider actor] -->|Credential stuffing| B[Auth endpoints]
    A -->|Header/ID tampering| C[Tenant-aware services]
    A -->|Malicious upload| D[Storage]
    A -->|Replay / job flood| E[Redis + BullMQ]
    A -->|HTTP flood| F[Nginx + Throttler]
    B --> B1[Argon2id + TOTP + throttling]
    C --> C1[DB memberships + resource checks]
    D --> D1[MIME/signature checks + signed URLs]
    E --> E1[Idempotency + queue limits needed]
    F --> F1[limit_req zones + rate limits]
```

## 2. STRIDE summary

| Category | Asset | Threat | Control in code/config |
| :--- | :--- | :--- | :--- |
| Spoofing | User identity | Stolen credentials, replayed refresh token | Argon2id (19456/2/1), TOTP, hashed rotating refresh families with reuse detection, signed JWT |
| Tampering | Grades, invoices | Parameter tampering, race conditions | Server-side RBAC, Prisma transactions, minor units, state-mutation guards |
| Repudiation | Sensitive actions | Actor denies action | `AuditInterceptor` and explicit platform-admin sensitive-access audit events |
| Information disclosure | PII, health records | Cross-tenant IDOR, log leakage | DB-validated tenant headers, relationship checks, Pino redaction, signed user-bound downloads |
| Denial of service | Availability | Floods, expensive queries | Nginx `limit_req`, app throttler, pagination, resource limits in Compose |
| Elevation of privilege | Admin controls | Client injects role/org claims | JWT has no role/tenant claims; permissions and memberships come from DB |

## 3. Notes and residual risks

- **Cookies are not signed**; only their token contents are validated. Transport security is
  provided by the TLS-terminating load balancer, not by Nginx in the Compose stack.
- Tenant isolation is application-enforced; no Postgres RLS backstop exists. New modules must be
  reviewed for query scoping.
- Signed storage URLs use HMAC-SHA256 with `STORAGE_SIGNING_SECRET` (fallback JWT secret), expire
  within 900 seconds, and bind private links to a user. No static file route is exposed.
- BullMQ payloads are not encrypted at rest beyond Redis configuration; keep secrets out of job
  data and deploy workers with graceful shutdown. Worker deployment is not part of the current
  Compose stack.
- `COOKIE_DOMAIN` is validated but not applied as a cookie attribute; browser cookie scope follows
  the response host.
