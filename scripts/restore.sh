#!/usr/bin/env bash
# Restores a backup created by scripts/backup.sh.
#   pnpm restore backups/<timestamp>                 → into the configured database (asks first)
#   RESTORE_DB=scratch pnpm restore backups/<stamp>  → into another database (restore test)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && set -a && . ./.env && set +a

SOURCE="${1:?usage: pnpm restore backups/<timestamp>}"
: "${POSTGRES_DB:=gruendungsplattform}"
: "${POSTGRES_OWNER:=gp_owner}"
TARGET_DB="${RESTORE_DB:-$POSTGRES_DB}"
[ -f "${SOURCE}/database.sql.gz" ] || { echo "no database.sql.gz in ${SOURCE}" >&2; exit 1; }

if [ "$TARGET_DB" = "$POSTGRES_DB" ] && [ "${RESTORE_CONFIRM:-}" != "yes" ]; then
  read -r -p "This overwrites database '${TARGET_DB}'. Type 'yes' to continue: " answer
  [ "$answer" = "yes" ] || { echo "aborted"; exit 1; }
fi

echo "[restore] ${SOURCE}/database.sql.gz → ${TARGET_DB}"
docker compose exec -T postgres psql -q -U "$POSTGRES_OWNER" -d postgres \
  -c "select 1 from pg_database where datname = '${TARGET_DB}'" | grep -q 1 \
  || docker compose exec -T postgres createdb -U "$POSTGRES_OWNER" "$TARGET_DB"
docker compose exec -T postgres psql -q -U "$POSTGRES_OWNER" -d "$TARGET_DB" -c "create extension if not exists vector" >/dev/null
gunzip -c "${SOURCE}/database.sql.gz" | docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_OWNER" -d "$TARGET_DB" >/dev/null

STORAGE_PATH="${STORAGE_FS_PATH:-.data/storage}"
if [ -f "${SOURCE}/files.tar.gz" ] && [ "$TARGET_DB" = "$POSTGRES_DB" ]; then
  echo "[restore] files → ${STORAGE_PATH}"
  mkdir -p "$STORAGE_PATH" && tar -xzf "${SOURCE}/files.tar.gz" -C "$STORAGE_PATH"
fi

echo "[restore] re-applying grants for the runtime role"
[ "$TARGET_DB" = "$POSTGRES_DB" ] && pnpm db:migrate >/dev/null
echo "[restore] done"
