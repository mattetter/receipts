#!/usr/bin/env bash
# Nightly database backup. Runs ON the VPS from cron (see deploy/README.md).
# Writes a compressed dump and keeps the last 14 days.
set -euo pipefail

REPO=/home/matt/receipts
OUT=/home/matt/backups/receipts
mkdir -p "$OUT"

docker compose -f "$REPO/deploy/compose.yaml" --env-file "$REPO/deploy/.env" \
	exec -T db pg_dump -U receipts -Fc receipts > "$OUT/receipts-$(date +%F).dump"

find "$OUT" -name 'receipts-*.dump' -mtime +14 -delete
