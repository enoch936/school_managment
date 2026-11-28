# Operations Runbook

## 1. Health checks

| URL | Meaning |
| :--- | :--- |
| `GET /health` | Liveness; no dependency checks. Used by the backend container healthcheck. |
| `GET /health/ready` | Readiness; checks PostgreSQL via Terminus. |
| `GET /api/v1/monitoring/health` | Database health behind the API prefix. |
| `GET /` on port 3000 | Frontend liveness; used by its container healthcheck. |

```bash
curl -f http://localhost:4000/health
curl -f http://localhost:4000/health/ready
curl -f http://localhost/api/v1/monitoring/health
```

Terminus payloads are `{ status, info, error, details }`; they are not wrapped in the API success
envelope.

## 2. Common commands

Use the production file explicitly: `docker compose -f docker-compose.prod.yml <command>`.

- Logs: `docker compose -f docker-compose.prod.yml logs --tail=200 backend`
- Restart one service: `docker compose -f docker-compose.prod.yml restart backend`
- Apply migrations: `docker compose -f docker-compose.prod.yml exec backend pnpm --filter @sms/backend prisma:deploy`
- Roll back a deploy by redeploying the previous image tag; do not run `prisma migrate dev` or
  `prisma db push` against production.
- Backups: run `scripts/backup-db.sh` and verify the `.sha256` file; back up `uploads_data` and
  Redis `/data` separately.

## 3. SOP: JWT / signing secret rotation

1. Generate new values (`openssl rand -base64 48`) for the affected secret(s).
2. Update the deployment environment. Rotating `JWT_ACCESS_SECRET` invalidates current access
   tokens and, if `STORAGE_SIGNING_SECRET` is unset, outstanding signed download links.
3. Rolling-restart backend instances; refresh sessions will require re-authentication if the
   refresh secret changed.

## 4. SOP: Redis cache incident

`FLUSHDB` removes cached principals (safe; rebuilt from DB) **and** BullMQ queue state (not safe).
Prefer targeted key deletion. If a flush is unavoidable, confirm no pending jobs exist first.

## 5. SOP: high error rate

1. Check proxy status codes:
   `docker compose -f docker-compose.prod.yml exec nginx tail -n 100 /var/log/nginx/access.log`
2. Check backend logs for `ERROR` entries and `requestId` values.
3. Check `/health/ready` for database reachability and Postgres connection usage.
4. Confirm Redis health; an unavailable cache falls back to per-process memory and breaks
   cross-replica consistency.
5. Confirm `COOKIE_SECURE`, `CORS_ORIGINS`, and `NEXT_PUBLIC_SOCKET_URL` match the public origin
   behind the TLS-terminating load balancer.

## 6. Known constraints

- Nginx terminates no TLS: the load balancer owns certificates and HSTS.
- One API replica and local uploads are deployed by Compose; scaling requires the changes described
  in [performance-and-scaling.md](performance-and-scaling.md).
- Background-job APIs are present and unit-tested; check queue depth before deploying workers.
