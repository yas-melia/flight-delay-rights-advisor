#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"

if [ ! -f ".env" ]; then
  echo "[ERROR] File .env tidak ditemukan. Salin dari .env.example dan isi nilainya dulu."
  exit 1
fi

echo "[1/4] Validasi konfigurasi Docker Compose (${COMPOSE_FILE})..."
docker compose -f "${COMPOSE_FILE}" config -q

echo "[2/4] Build dan jalankan service (dengan restart otomatis)..."
docker compose -f "${COMPOSE_FILE}" up -d --build --remove-orphans

echo "[3/4] Menunggu endpoint /health siap..."
API_HOST_PORT="${PREDICT_HOST_PORT:-8001}"
if [ -f ".env" ]; then
  ENV_PORT=$(grep -E '^PREDICT_HOST_PORT=' .env | tail -n 1 | cut -d '=' -f2 | tr -d '\r')
  if [ -n "${ENV_PORT}" ]; then
    API_HOST_PORT="${ENV_PORT}"
  fi
fi

for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${API_HOST_PORT}/health" >/dev/null 2>&1; then
    echo "[OK] API /health merespons 200 di port ${API_HOST_PORT}."
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "[ERROR] API /health tidak merespons setelah 60 detik."
    docker compose -f "${COMPOSE_FILE}" logs --tail=50 api
    exit 1
  fi
  sleep 2
done

echo "[4/4] Status container aktif:"
docker compose -f "${COMPOSE_FILE}" ps
