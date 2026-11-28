# Deployment

## 1. Toolchain and images

- Local/CI toolchain: Node 22.13, pnpm 11.21.0 (`packageManager` in the root manifest).
- Both Dockerfiles use multi-stage `node:22-slim` builds with pnpm 11.21.0 via Corepack, run as a
  non-root user, and use `SIGTERM` for graceful shutdown.
- Backend build runs `prisma generate`; its healthcheck probes `GET /health`.
- Frontend healthcheck probes `/`. No container images were built during this documentation pass:
  the Docker daemon was unavailable. Dockerfile correctness is static-only.

## 2. Production Compose stack

`docker-compose.prod.yml` builds the backend and frontend from the repository root context and
runs PostgreSQL 16 + Redis 7 (AOF), Nginx, and the two apps on one internal bridge network.

```mermaid
flowchart TD
    LB[Managed LB: TLS + HSTS] --> NG[Nginx :80]
    NG --> API[backend :4000]
    NG --> WEB[frontend :3000]
    API --> PG[(postgres:16-alpine)]
    API --> RD[(redis:7-alpine)]
    API --> UP[(uploads_data volume)]
```

- Only Nginx publishes a host port (`80`). TLS is **not** terminated in this container: no `443`
  mapping and no certificate mount exist. Terminate TLS and add HSTS at a managed load balancer or
  ingress; it should forward `X-Forwarded-Proto`, which Nginx passes upstream.
- Persistent volumes: `postgres_data`, `redis_data`, `uploads_data` mounted at
  `/app/backend/uploads`. There is no `/uploads` static route; private files are downloaded via
  signed `/api/v1/storage/download` URLs.
- `depends_on` waits for Postgres and Redis health before starting the backend, and for backend /
  frontend health before starting Nginx. Restart policy is `unless-stopped`; CPU and memory limits
  are set per service.
- `NEXT_PUBLIC_API_URL` is intentionally empty so browser calls use the same-origin
  `/api/proxy/*` rewrite to `API_UPSTREAM_URL=http://backend:4000`. Set `NEXT_PUBLIC_SOCKET_URL`
  to the public HTTPS origin so Socket.IO connects through `/socket.io/`.

## 3. Required environment

Set these in the deployment environment (Compose fails fast if unset):

`POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`STORAGE_SIGNING_SECRET`, `COOKIE_DOMAIN`.

Optional with defaults: `POSTGRES_DB`, `POSTGRES_USER`, `COOKIE_SECURE` (default `true`),
`CORS_ORIGINS`, `NEXT_PUBLIC_SOCKET_URL`. Secrets must be at least 32 characters for the JWT
settings; generate them with `openssl rand -base64 48`.

`DATABASE_URL` and `DATABASE_URL_UNPOOLED` are both supplied to the backend (the Prisma datasource
declares `directUrl`). The Compose defaults point at the bundled Postgres service. For an external
pooled database, replace both values consistently. `COOKIE_DOMAIN` is validated but the current
cookie helper does not set the cookie `domain` attribute.

## 4. Deploy sequence

```bash
docker compose -f docker-compose.prod.yml config -q
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec backend pnpm --filter @sms/backend prisma:deploy
```

Health endpoints:

- `GET /health` — liveness, no dependencies.
- `GET /health/ready` — readiness, includes database.
- `GET /api/v1/monitoring/health` — database health behind the API prefix.

Swagger (`/api/docs`) is enabled by default; disable it in `main.ts` if it must not be public.

## 5. Platform notes

- `render.yaml` targets the Render web service with its own managed Postgres/Redis values; it is
  an alternative to Compose, not a source for Compose secrets.
- `frontend/vercel.json` uses the workspace install/build commands; set public runtime variables in
  the Vercel project for that deployment path.
- Scaling beyond one API replica requires shared storage (or an S3 adapter), the Socket.IO Redis
  adapter, and a deployed BullMQ worker. See [ADR-004](decisions/ADR-004-signed-storage-and-background-jobs.md).
