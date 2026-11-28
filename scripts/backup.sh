#!/usr/bin/env bash
# Backup of the PostgreSQL database (and the local file storage, if used).
#   pnpm backup            → backups/<timestamp>/{database.sql.gz,files.tar.gz}
# Restore with: pnpm restore backups/<timestamp>
# For S3 storage, back up the bucket with the tools of your storage provider.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

: "${POSTGRES_DB:=gruendungsplattform}"
: "${POSTGRES_OWNER:=gp_owner}"
STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="backups/${STAMP}"
mkdir -p "$TARGET"

echo "[backup] database ${POSTGRES_DB} → ${TARGET}/database.sql.gz"
docker compose exec -T postgres pg_dump --clean --if-exists --no-owner -U "$POSTGRES_OWNER" "$POSTGRES_DB" \
  | gzip > "${TARGET}/database.sql.gz"

STORAGE_PATH="${STORAGE_FS_PATH:-.data/storage}"
if [ "${STORAGE_DRIVER:-fs}" = "fs" ] && [ -d "$STORAGE_PATH" ]; then
  echo "[backup] files ${STORAGE_PATH} → ${TARGET}/files.tar.gz"
  tar -czf "${TARGET}/files.tar.gz" -C "$STORAGE_PATH" .
fi

echo "[backup] done: ${TARGET} ($(du -sh "$TARGET" | cut -f1))"
