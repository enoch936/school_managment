# ADR 004: Signed Storage Downloads and BullMQ Background Jobs

## Status

Accepted; background-job implementation is in progress in this phase.

## Context

Private documents need short-lived, user-bound access links without exposing a static file route.
Long-running work (imports, exports, notification fan-out, certificate generation) should not hold
an HTTP request open or be lost during a rolling deploy.

## Decision

### Signed storage downloads

- The storage signer uses HMAC-SHA256 over `userId:key:expiresAt` with `STORAGE_SIGNING_SECRET`
  (fallback: `JWT_ACCESS_SECRET`).
- Uploads return a relative download URL with `key`, `exp`, `sig`, and optional `userId`; the
  controller verifies the signature, expiry, and caller identity before streaming the file as an
  attachment.
- Expiry is clamped to 30–900 seconds, default 300. Files are never served by Nginx from a
  `/uploads` location.

### Background jobs

- Use BullMQ on the existing Redis 7 instance for queue-backed work; Redis AOF is enabled in
  production Compose.
- Jobs must be idempotent, carry tenant context explicitly (organization/school IDs), and avoid
  embedding secrets in job payloads.
- API processes enqueue; worker processes consume and close their queue connections on `SIGTERM`.
  The backend image uses `STOPSIGNAL SIGTERM` and Compose allows a 30-second graceful stop.
- Failed jobs remain in the queue for inspection/retry; destructive jobs require explicit
  operator action.

## Consequences

- Storage links are revocable by expiry and secret rotation; rotating `JWT_ACCESS_SECRET` without
  setting `STORAGE_SIGNING_SECRET` invalidates outstanding links.
- Job correctness depends on Redis availability and durable worker deployment. The current
  production Compose stack has no separate worker service, so jobs enqueued there may remain
  pending until a worker is deployed.
- The `jobs` API group is covered by local unit tests; live Redis worker deployment remains unverified.
