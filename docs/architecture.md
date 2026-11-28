# Architecture

## 1. Workspace

```
frontend/   Next.js 15 App Router UI (port 3000)
backend/    NestJS 11 API (port 4000), Prisma schema and migrations
docs/       Documentation and ADRs
scripts/    Backup, load-test, and seed helpers
infrastructure/nginx/  Reverse proxy configuration
```

Package manager is pnpm 11.21.0 (`packageManager` in the root manifest); CI uses Node 22.13 and
the Docker images use Node 22. No new npm dependencies are required by the deployment work.

## 2. Request lifecycle

```mermaid
flowchart LR
    A[Client] --> B[Nginx: TLS at LB, HTTP here]
    B --> C[CorrelationIdMiddleware]
    C --> D[ThrottlerGuard]
    D --> E[JwtAuthGuard + AuthorizationService]
    E --> F[PermissionsGuard]
    F --> G[ValidationPipe]
    G --> H[Controller / service]
    H --> I[AuditInterceptor]
    I --> J[TransformInterceptor]
    J --> K[AllExceptionsFilter on error]
```

- `JwtAuthGuard` validates the access token and builds a server-authoritative principal from DB
  memberships and permissions. The JWT contains only identity/session fields.
- Tenant context is selected from `x-organization-id`, `x-school-id`, `x-campus-id`, and
  `x-academic-year-id` headers and validated against memberships.
- Success responses are wrapped as `{ success, data, meta? }`; health responses keep the Terminus
  shape. Errors are normalized to a JSON envelope with `code` and `requestId`.

## 3. Data and caches

- Prisma 6 / PostgreSQL: local Compose uses PostgreSQL 16; production Compose also uses 16.
- Money is stored as integer minor units. Most tenant-owned tables carry `organizationId`.
- Redis 7 (AOF) backs `CacheService` and BullMQ. `CacheService` falls back to in-memory when Redis
  is unavailable, which is safe only for single-instance development.
- Principal records are cached for 60 seconds; role changes must invalidate them.

## 4. Files, jobs, and realtime

- Local storage writes under `backend/uploads`; Compose mounts a named volume at
  `/app/backend/uploads`. Private downloads use HMAC-signed URLs.
- BullMQ is available in the backend package for async jobs (see ADR-004). The current Compose
  stack does not run a separate worker replica.
- Socket.IO notification gateway is in-process; scaling to multiple API replicas requires the
  Redis adapter, which is not configured here.

## 5. Deployment topology

```mermaid
flowchart TD
    LB[Managed LB / ingress: TLS + HSTS] --> NG[Nginx :80]
    NG -->|/api/, /socket.io/| API[NestJS :4000]
    NG -->|/, /_next/static/| WEB[Next.js :3000]
    API --> PG[(PostgreSQL 16)]
    API --> RD[(Redis 7)]
    API --> VOL[(uploads volume)]
```

See [deployment.md](deployment.md) for required environment variables and TLS assumptions.
