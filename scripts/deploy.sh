#!/usr/bin/env bash
# Runs ON the server, called by .github/workflows/deploy.yml after the code is uploaded.
# Rebuilds and restarts the Docker containers (database migrations run when the API starts),
# then waits until the store and the API answer.
set -euo pipefail

APP_DIR="${APP_DIR:-/srv/apps/haqim}"
cd "$APP_DIR"

for f in .env lakoh-sport-backend/.env; do
  [ -f "$f" ] || { echo "Missing $APP_DIR/$f (see docker-compose.yml)"; exit 1; }
done

echo "==> Building and starting containers"
docker compose up -d --build --remove-orphans

echo "==> Waiting for the API and the store"
ok=""
for i in $(seq 1 40); do
  if curl -fsS http://127.0.0.1:8402/api/health >/dev/null 2>&1 \
     && curl -fsS -o /dev/null http://127.0.0.1:8401/ 2>/dev/null; then
    ok=1; break
  fi
  sleep 3
done

if [ -z "$ok" ]; then
  echo "!! Not healthy after 2 minutes. Recent logs:"
  docker compose ps
  docker compose logs --tail 40 api web
  exit 1
fi

docker compose ps
echo "==> Deployed $(date)"
