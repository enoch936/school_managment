#!/usr/bin/env bash
set -euo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-/var/backups/sms-postgres}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="${BACKUP_DIR}/sms_backup_${TIMESTAMP}.sql.gz"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

PG_HOST="${PGHOST:-localhost}"
PG_PORT="${PGPORT:-5432}"
PG_USER="${PGUSER:-sms}"
PG_DATABASE="${PGDATABASE:-sms}"

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/sms-backup.XXXXXX")"
trap 'rm -rf "${TMP_DIR}"' EXIT
TMP_SQL="${TMP_DIR}/backup.sql"
TMP_GZ="${TMP_DIR}/backup.sql.gz"
TMP_SHA="${TMP_DIR}/backup.sha256"

mkdir -p "${BACKUP_DIR}"

echo "[INFO] Starting database backup for '${PG_DATABASE}' at ${TIMESTAMP}..."
PGPASSWORD="${PGPASSWORD:-}" pg_dump -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -F p "${PG_DATABASE}" -f "${TMP_SQL}"
gzip -c "${TMP_SQL}" > "${TMP_GZ}"

if ! gzip -t "${TMP_GZ}"; then
  echo "[ERROR] Backup archive integrity check failed; no final file was published." >&2
  exit 1
fi

HASH="$(sha256sum "${TMP_GZ}" | awk '{print $1}')"
printf '%s  %s\n' "${HASH}" "$(basename "${BACKUP_FILE}")" > "${TMP_SHA}"
mv "${TMP_GZ}" "${BACKUP_FILE}"
mv "${TMP_SHA}" "${CHECKSUM_FILE}"

if ! (cd "${BACKUP_DIR}" && sha256sum -c "$(basename "${CHECKSUM_FILE}")"); then
  echo "[ERROR] Published backup failed SHA-256 verification." >&2
  exit 1
fi

FILE_SIZE="$(du -h "${BACKUP_FILE}" | cut -f1)"
echo "[INFO] Backup created at '${BACKUP_FILE}' (Size: ${FILE_SIZE})"
echo "[INFO] SHA-256 checksum written to '${CHECKSUM_FILE}'"

echo "[INFO] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -name "sms_backup_*.sql.gz" -type f -mtime "+${RETENTION_DAYS}" -exec rm -f {} +
find "${BACKUP_DIR}" -name "sms_backup_*.sql.gz.sha256" -type f -mtime "+${RETENTION_DAYS}" -exec rm -f {} +
echo "[INFO] Backup procedure finished successfully."
