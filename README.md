# School Management System (SMS)

Multi-tenant school management platform: Next.js 15 (App Router), NestJS 11, Prisma 6, PostgreSQL
16, Redis 7, and role/relationship-based tenant isolation.

## 1. Toolchain

- Node **22.13** (CI), Node 22 images (Docker), pnpm **11.21.0** (`packageManager`).
- Local Compose runs PostgreSQL 16, Redis 7, and MailHog. Production Compose uses PostgreSQL 16,
  Redis 7 (AOF), Nginx, and built app images.
- No container builds were executed during the latest infrastructure pass: the Docker daemon was
  unavailable. Build correctness is static-only.

## 2. Layout

```
frontend/                 Next.js app and API proxy
backend/                  NestJS API, Prisma schema, migrations
infrastructure/nginx/     Reverse proxy config and shared security headers
scripts/                  Backup, load test, seed helper, dev setup
docs/                     Architecture, security, operations docs, ADRs
docker-compose.yml        Local infrastructure only
docker-compose.prod.yml   Full production stack
render.yaml               Alternative Render deployment
```

## 3. Quick start

```bash
pnpm install --frozen-lockfile
cp .env.example .env                 # fill in local secrets
docker compose up -d                 # Postgres 16, Redis, MailHog
pnpm --filter @sms/backend prisma:generate
pnpm --filter @sms/backend prisma:migrate
pnpm --filter @sms/backend prisma:seed
pnpm dev
```

- Web: `http://localhost:3000`
- API: `http://localhost:4000/api/v1`
- Swagger: `http://localhost:4000/api/docs`
- Liveness: `http://localhost:4000/health`; readiness: `http://localhost:4000/health/ready`

## 4. Common commands

| Command | Purpose |
| :--- | :--- |
| `pnpm dev` | Run both apps in watch mode |
| `pnpm build` | Build both workspaces |
| `pnpm typecheck` / `pnpm lint` | Static checks |
| `pnpm test` / `pnpm test:e2e` | Unit tests for both workspaces; backend e2e smoke test |
| `pnpm --filter @sms/frontend test:e2e` | Frontend Playwright smoke tests (browser install required) |
| `pnpm format:check` | Full Prettier check |
| `pnpm db:migrate` / `pnpm db:deploy` | Development / production migrations |
| `k6 run scripts/load-test.k6.js` | Synthetic ramped load probe (not a 100k-user proof) |

## 5. Production essentials

- Required Compose secrets: `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`,
  `JWT_REFRESH_SECRET`, `STORAGE_SIGNING_SECRET`, `COOKIE_DOMAIN`.
- TLS and HSTS terminate at a managed load balancer; Nginx publishes only port 80 and forwards
  `X-Forwarded-Proto`.
- Uploads persist in the `uploads_data` volume; private files are downloaded through signed
  `/api/v1/storage/download` URLs.
- See [deployment.md](docs/deployment.md) before deploying and [implementation-status.md](docs/implementation-status.md)
  for verified vs. in-progress scope.

## 6. Documentation

- [Architecture](docs/architecture.md) · [API](docs/api.md) · [Database](docs/database-schema.md)
- [Authentication](docs/authentication-and-authorization.md) · [Tenant isolation](docs/tenant-isolation.md) · [Security](docs/security.md)
- [Threat model](docs/threat-model.md) · [Testing](docs/testing.md) · [Deployment](docs/deployment.md)
- [Backup & recovery](docs/backup-and-recovery.md) · [Operations](docs/operations-runbook.md) · [Performance](docs/performance-and-scaling.md)
- [Feature matrix](docs/feature-matrix.md) · [Implementation status](docs/implementation-status.md)
- [Student Portal master specification](docs/student-portal-specification.md) · [Roles & permissions](docs/user-roles-and-permissions.md)
- [ADRs](docs/decisions/) — including [ADR-004](docs/decisions/ADR-004-signed-storage-and-background-jobs.md)
