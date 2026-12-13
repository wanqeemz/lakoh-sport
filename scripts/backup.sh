#!/usr/bin/env bash
# Daily backup of the live database and customer uploads. Runs ON the server from cron:
#   /etc/cron.d/lakoh-backup: 0 19 * * * UTC (= 3am Malaysia time)
# Keeps the last $KEEP_DAYS days in $BACKUP_DIR and in Google Drive (lakoh-backups). Log: $BACKUP_DIR/backup.log
#
# Restore the database (replaces what is there):
#   gunzip -c db-YYYYMMDD-HHMM.sql.gz | docker exec -i lakoh-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot lakoh_sport'
# Restore uploads:
#   docker exec -i lakoh-api tar -xzf - -C /app < uploads-YYYYMMDD-HHMM.tgz
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/srv/backups/lakoh}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(TZ=Asia/Kuala_Lumpur date +%Y%m%d-%H%M)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cd "$BACKUP_DIR"

# Database: one consistent snapshot, written to a temp file first so a failed dump never looks complete.
docker exec lakoh-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --routines --triggers --default-character-set=utf8mb4 lakoh_sport' \
  | gzip > "db-$STAMP.sql.gz.part"
mv "db-$STAMP.sql.gz.part" "db-$STAMP.sql.gz"

# Uploads (product photos, logos, custom jersey files, chat attachments).
docker exec lakoh-api tar -czf - -C /app uploads > "uploads-$STAMP.tgz.part"
mv "uploads-$STAMP.tgz.part" "uploads-$STAMP.tgz"

chmod 600 "db-$STAMP.sql.gz" "uploads-$STAMP.tgz"

# Drop old backups.
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db-*.sql.gz' -o -name 'uploads-*.tgz' \) -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.part' -mmin +120 -delete

echo "$(date -Is) ok db=$(du -h "db-$STAMP.sql.gz" | cut -f1) uploads=$(du -h "uploads-$STAMP.tgz" | cut -f1)" >> backup.log

# Off-site copy to Google Drive (folder lakoh-backups), when rclone has a "gdrive" remote
# (/root/.config/rclone/rclone.conf). A failure here is logged but keeps the local backup.
if command -v rclone >/dev/null && rclone listremotes 2>/dev/null | grep -qx 'gdrive:'; then
  if rclone copy "$BACKUP_DIR" gdrive:lakoh-backups --include "db-$STAMP.sql.gz" --include "uploads-$STAMP.tgz" \
     && rclone delete gdrive:lakoh-backups --min-age "${KEEP_DAYS}d" --drive-use-trash=false; then
    echo "$(date -Is) drive ok" >> backup.log
  else
    echo "$(date -Is) drive FAILED" >> backup.log
  fi
fi
