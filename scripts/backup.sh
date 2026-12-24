#!/usr/bin/env bash
set -euo pipefail

# MongoDB automated backup script with 14-day retention
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
MONGO_URI="${MONGO_URI:-mongodb://localhost:27017/school_erp}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"

echo "[$TIMESTAMP] Starting MongoDB backup..."
mongodump --uri="$MONGO_URI" --archive="$BACKUP_DIR/school_erp_${TIMESTAMP}.gz" --gzip

echo "[$TIMESTAMP] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "school_erp_*.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "[$TIMESTAMP] Backup complete: $BACKUP_DIR/school_erp_${TIMESTAMP}.gz"
