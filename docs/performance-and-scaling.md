# Performance & Scaling

## 1. Workload model

100,000 registered users is a registration count, not a concurrent-user target. The k6 profile
ramps to 1,000 synthetic VUs; the earlier documentation's 1,500–2,500 concurrent sessions and
300–800 RPS were planning estimates, not measured results.

| Metric | Target (unverified) | Source |
| :--- | :--- | :--- |
| p95 latency | < 300 ms | k6 threshold on successful requests |
| p99 latency | < 800 ms | k6 threshold on successful requests |
| Error rate | < 1% | `http_req_failed` threshold |
| Check rate | 100% | k6 checks |

## 2. Current deployment

```mermaid
flowchart TD
    LB[Managed LB] --> NG[Nginx :80]
    NG --> API[1 NestJS replica]
    NG --> WEB[1 Next.js replica]
    API --> PG[(PostgreSQL 16)]
    API --> RD[(Redis 7)]
    API --> VOL[(Local uploads volume)]
```

The production Compose file runs one replica of each service with CPU/memory limits and healthchecks.
It does not deploy PgBouncer, multiple API instances, a Socket.IO Redis adapter, or a BullMQ worker.

## 3. Scaling considerations

- **Statelessness**: JWTs carry no tenant state, but uploads are local. Horizontal API scaling
  requires shared storage or an S3 adapter before private files can be read by every replica.
- **Database**: `DATABASE_URL` is the pooled/application connection; `DATABASE_URL_UNPOOLED` is the
  Prisma `directUrl` used for migrations. For high replica counts, add PgBouncer or a managed
  pooler and keep connection limits consistent.
- **Redis**: `CacheService` uses Redis for principal caching and falls back to memory only when
  Redis is unavailable. Rate limiting relies on the in-process Throttler plus Nginx zones; true
  distributed throttling is not yet implemented.
- **Realtime**: Socket.IO rooms are per-process until the Redis adapter is configured.
- **Jobs**: enqueueing works in-process, but no worker container is deployed; jobs can accumulate.

## 4. What the load test proves

`scripts/load-test.k6.js` reports measured p95, p99, error rate, check rate, and request count for
its configured profile. It does **not** prove support for 100,000 concurrent users, and CLI
`--vus`/`--duration` are not used to override its scenario. Run it against a staging environment
that matches production topology before drawing capacity conclusions.
