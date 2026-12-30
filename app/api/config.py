"""Konfigurasi aplikasi Gatewise API dari environment variables."""

import os


def _int_env(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


APP_ENV = os.getenv("APP_ENV", "development")
API_PORT = _int_env("API_PORT", 8000)
API_ROOT_PATH = os.getenv("API_ROOT_PATH", "").strip().rstrip("/")

# CORS
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]

# Rate limiting (melindungi kuota & biaya OpenRouter LLM)
RATE_LIMIT_PER_MINUTE = _int_env("RATE_LIMIT_PER_MINUTE", 20)
RATE_LIMIT_CHAT_PER_MINUTE = _int_env("RATE_LIMIT_CHAT_PER_MINUTE", 10)

# Upstream services (kosong = fallback stub / lokal)
MODEL_SERVICE_URL = os.getenv("MODEL_SERVICE_URL", "").strip().rstrip("/")
QDRANT_URL = os.getenv("QDRANT_URL", "").strip().rstrip("/")
MLFLOW_TRACKING_URI = os.getenv("MLFLOW_TRACKING_URI", "").strip().rstrip("/")

# PostgreSQL (user read-only untuk lookup jarak rute & jadwal sampel)
PGHOST = os.getenv("PGHOST", "").strip()
PGPORT = _int_env("PGPORT", 5432)
PGDATABASE = os.getenv("PGDATABASE", "gatewise").strip()
PGUSER = os.getenv("PGUSER", "gatewise_reader").strip()
PGPASSWORD = os.getenv("APP_PASSWORD", os.getenv("PGPASSWORD", "")).strip()

# LLM / OpenRouter
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "").strip()
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "anthropic/claude-sonnet-5.5").strip()
MAX_MESSAGE_CHARS = _int_env("MAX_MESSAGE_CHARS", 1000)
