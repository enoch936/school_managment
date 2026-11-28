# ADR 003: Storage Abstraction with Expiring Signed URLs

## Status

Accepted; implementation scope clarified in this phase.

## Context

Student health, discipline, and identity documents must not be exposed through public bucket URLs.
Deployment targets range from self-hosted local disks to S3-compatible object storage.

## Decision

- Define a `StorageService` interface so domain code does not depend on a physical backend.
- Bind the production implementation to `LocalStorageService` with files under `backend/uploads`.
  S3/Cloudinary credentials are present in environment configuration, but an S3 adapter is **not**
  wired in the current module.
- `POST /api/v1/storage/upload` accepts base64 content, restricts MIME types and size (5 MiB),
  checks file signatures, and stores files with safe generated keys.
- `GET /api/v1/storage/download` verifies an HMAC-SHA256 signature over `userId:key:expiration`.
  Links are clamped to 30–900 seconds (default 300). The signing secret is
  `STORAGE_SIGNING_SECRET`, with a fallback to `JWT_ACCESS_SECRET` when unset.
- Private links are user-bound; public-folder links are not. Downloads are forced to
  `attachment` with `no-store` and restrictive CSP headers. There is no static `/uploads` route in
  Nginx.

## Consequences

- Private files are only reachable through the authenticated API and an unexpired signature.
- The local adapter requires a persistent volume; production Compose mounts `uploads_data` at
  `/app/backend/uploads`.
- Horizontal scaling needs shared storage (or an S3 adapter) before multiple API replicas can read
  the same files.
