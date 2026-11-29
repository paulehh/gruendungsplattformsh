#!/usr/bin/env bash
# Backup of the PostgreSQL database (and the local file storage, if used), K1/K2.
#   pnpm backup   → backups/<timestamp>/{database.sql.gz,files.tar.gz}[.gpg]
# Restore with: pnpm restore backups/<timestamp>
#
# Run it on a schedule outside the app (systemd timer or cron, see docs/betrieb.md):
# a dump needs a database role that bypasses row level security, which the app
# never gets (ADR 0022). Settings (from .env or the environment):
#   BACKUP_DIR                  target directory (default: backups)
#   BACKUP_KEEP_DAYS            delete backups older than this (default: 30)
#   BACKUP_PASSPHRASE_FILE      encrypt with gpg (AES-256) using this passphrase file
#   BACKUP_REQUIRE_ENCRYPTION   "true": refuse to write unencrypted backups
# Every run is recorded in the table backup_run; admins see it under /admin/backup.
# For S3 storage, back up the bucket with the tools of your storage provider.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

: "${POSTGRES_DB:=gruendungsplattform}"
: "${POSTGRES_OWNER:=gp_owner}"
: "${BACKUP_DIR:=backups}"
: "${BACKUP_KEEP_DAYS:=30}"
PASSFILE="${BACKUP_PASSPHRASE_FILE:-}"
[[ "$BACKUP_KEEP_DAYS" =~ ^[0-9]+$ ]] || { echo "BACKUP_KEEP_DAYS must be a number" >&2; exit 1; }

if [ -n "$PASSFILE" ]; then
  [ -r "$PASSFILE" ] || { echo "BACKUP_PASSPHRASE_FILE is not readable" >&2; exit 1; }
  ENCRYPTED=true
elif [ "${BACKUP_REQUIRE_ENCRYPTION:-false}" = "true" ]; then
  echo "BACKUP_REQUIRE_ENCRYPTION is set, but BACKUP_PASSPHRASE_FILE is missing" >&2
  exit 1
else
  ENCRYPTED=false
  echo "[backup] warning: backups are not encrypted (set BACKUP_PASSPHRASE_FILE)" >&2
fi

psql_owner() {
  docker compose exec -T postgres psql -q -t -A -v ON_ERROR_STOP=1 \
    -U "$POSTGRES_OWNER" -d "$POSTGRES_DB" "$@"
}

# Writes stdin to <file> – or encrypted to <file>.gpg.
seal() {
  if [ "$ENCRYPTED" = true ]; then
    gpg --batch --yes --quiet --symmetric --cipher-algo AES256 \
      --passphrase-file "$PASSFILE" --output "$1.gpg"
  else
    cat > "$1"
  fi
}
size_of() { if [ -f "$1.gpg" ]; then stat -c %s "$1.gpg"; elif [ -f "$1" ]; then stat -c %s "$1"; else echo null; fi; }

STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="${BACKUP_DIR}/${STAMP}"
mkdir -p "$TARGET"
chmod 700 "$TARGET"

RUN_ID="$(psql_owner -c "insert into backup_run (name, encrypted, keep_days) values ('${STAMP}', ${ENCRYPTED}, ${BACKUP_KEEP_DAYS}) returning id" | head -n 1)"
STEP=pg_dump
finish_failed() {
  psql_owner -c "update backup_run set status = 'failed', error_code = '${STEP}', finished_at = now() where id = '${RUN_ID}'" >/dev/null || true
  echo "[backup] failed during ${STEP}" >&2
}
trap finish_failed ERR

echo "[backup] database ${POSTGRES_DB} → ${TARGET}/database.sql.gz$([ "$ENCRYPTED" = true ] && echo .gpg)"
docker compose exec -T postgres pg_dump --clean --if-exists --no-owner -U "$POSTGRES_OWNER" "$POSTGRES_DB" \
  | gzip | seal "${TARGET}/database.sql.gz"

STEP=files
STORAGE_PATH="${STORAGE_FS_PATH:-.data/storage}"
if [ "${STORAGE_DRIVER:-fs}" = "fs" ] && [ -d "$STORAGE_PATH" ]; then
  echo "[backup] files ${STORAGE_PATH} → ${TARGET}/files.tar.gz$([ "$ENCRYPTED" = true ] && echo .gpg)"
  tar -czf - -C "$STORAGE_PATH" . | seal "${TARGET}/files.tar.gz"
fi

STEP=record
psql_owner -c "update backup_run set status = 'ok', finished_at = now(), database_bytes = $(size_of "${TARGET}/database.sql.gz"), files_bytes = $(size_of "${TARGET}/files.tar.gz") where id = '${RUN_ID}'" >/dev/null
trap - ERR

# Retention: only directories named like a backup, older than BACKUP_KEEP_DAYS.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9][0-1][0-9][0-3][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]' \
  -mtime +"$BACKUP_KEEP_DAYS" -print -exec rm -rf {} + | sed 's/^/[backup] deleted old backup /'

echo "[backup] done: ${TARGET} ($(du -sh "$TARGET" | cut -f1))"
