#!/bin/bash

# Nightly backup of the Health Hub database and blood pressure photos.
# Reads MONGO_URI and PHOTO_DIR from server/.env. Example cron entry:
#   23 3 * * * /home/healthhub/scripts/backup.sh >> /var/log/healthhub-backup.log 2>&1
#
# Settings (environment, all optional):
#   BACKUP_DIR              where archives go (default /root/backups/healthhub)
#   BACKUP_RETENTION_DAYS   archives older than this are deleted (default 7)
#   MONGO_CONTAINER         run mongodump inside this Docker container instead of locally
#
# Restore: mongorestore --uri "$MONGO_URI" --archive=healthhub-<day>.archive.gz --gzip --drop
#          tar -xzf healthhub-photos-<day>.tar.gz -C <directory that holds PHOTO_DIR>

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$APP_DIR/server/.env"
BACKUP_DIR="${BACKUP_DIR:-/root/backups/healthhub}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
DAY="$(date +%F)"

read_env() {
    grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'
}

MONGO_URI="$(read_env MONGO_URI)"
PHOTO_DIR="$(read_env PHOTO_DIR)"
PHOTO_DIR="${PHOTO_DIR:-data/bp-photos}"
if [ -z "$MONGO_URI" ]; then
    echo "$(date -Is) ERROR: MONGO_URI missing in $ENV_FILE"
    exit 1
fi

# Health data: only root may read the archives.
umask 077
mkdir -p "$BACKUP_DIR"

DB_ARCHIVE="$BACKUP_DIR/healthhub-$DAY.archive.gz"
if [ -n "${MONGO_CONTAINER:-}" ]; then
    # Inside the container the database listens on its default port.
    CONTAINER_URI="$(echo "$MONGO_URI" | sed -E 's#@[^/]+/#@127.0.0.1:27017/#')"
    docker exec "$MONGO_CONTAINER" mongodump --uri "$CONTAINER_URI" --archive --gzip --quiet > "$DB_ARCHIVE"
else
    mongodump --uri "$MONGO_URI" --archive="$DB_ARCHIVE" --gzip --quiet
fi

PHOTO_PATH="$(cd "$APP_DIR/server" && realpath -m "$PHOTO_DIR")"
if [ -d "$PHOTO_PATH" ]; then
    tar -czf "$BACKUP_DIR/healthhub-photos-$DAY.tar.gz" -C "$(dirname "$PHOTO_PATH")" "$(basename "$PHOTO_PATH")"
fi

# Rotation: older archives go, so deleted accounts vanish from backups too.
find "$BACKUP_DIR" -maxdepth 1 -name 'healthhub-*.gz' -mtime "+$((BACKUP_RETENTION_DAYS - 1))" -delete

echo "$(date -Is) Backup done: $(ls -1 "$BACKUP_DIR" | grep -c "$DAY") file(s) for $DAY"
