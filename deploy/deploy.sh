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
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
    echo "[OK] API /health merespons 200."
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
