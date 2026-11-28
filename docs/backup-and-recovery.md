# Backup & Recovery

## 1. Objectives

RPO ≤ 1 hour and RTO ≤ 30 minutes are **targets**, not measured results. Validate them with a
restore drill before relying on them.

## 2. What the script does

`scripts/backup-db.sh` (`set -euo pipefail`, `umask 077`):

1. Creates a private temp directory with `mktemp -d` and cleans it via an `EXIT` trap.
2. Runs `pg_dump -F p` to a temp file (never directly to the final path).
3. Compresses to a temp `.sql.gz` and verifies it with `gzip -t`.
4. Writes `SHA-256` checksum for the **final filename** and publishes both files with `mv` only
   after validation.
5. Re-verifies the published archive with `sha256sum -c` from the backup directory.
6. Prunes archives and checksums older than `RETENTION_DAYS` (default 30).

```bash
PGHOST=localhost PGPORT=5432 PGUSER=sms PGDATABASE=sms \
PGPASSWORD='<db-password>' BACKUP_DIR=/var/backups/sms-postgres \
./scripts/backup-db.sh
```

## 3. Restore procedure

1. Stop writers:
   ```bash
   docker compose -f docker-compose.prod.yml stop backend
   ```
2. Verify the archive and checksum:
   ```bash
   cd /var/backups/sms-postgres
   sha256sum -c sms_backup_TARGET.sql.gz.sha256
   gzip -t sms_backup_TARGET.sql.gz
   ```
3. Restore into an empty database:
   ```bash
   gunzip -c sms_backup_TARGET.sql.gz | psql -h localhost -U sms -d sms
   ```
4. Apply any migrations newer than the backup:
   ```bash
   pnpm --filter @sms/backend prisma:deploy
   ```
5. Restart and probe:
   ```bash
   docker compose -f docker-compose.prod.yml start backend
   curl -f http://localhost:4000/health/ready
   ```

## 4. Uploads and Redis

- Database dumps do **not** include files in the `uploads_data` volume. Back up that volume
  separately (for example with `docker run --rm -v <volume>:/data -v <backup-dir>:/backup ... tar`).
- Redis holds cache and BullMQ queue state. AOF is enabled, but queue recovery requires backing up
  `/data` as well; enqueue operations should be idempotent.
- Keep backup storage off the database host and test restores periodically.
