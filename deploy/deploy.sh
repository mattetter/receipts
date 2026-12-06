#!/usr/bin/env bash
# Deploy the latest pushed code. Run from your laptop: ./deploy/deploy.sh
# It SSHes to the VPS, pulls main, rebuilds the app image, and restarts it.
set -euo pipefail

HOST=matt@mattetter.com
DIR=receipts   # repo location on the VPS, relative to ~

ssh "$HOST" "cd $DIR && git pull --ff-only && docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build && docker image prune -f"
echo "Deployed. Check https://receipts.mattetter.com"
