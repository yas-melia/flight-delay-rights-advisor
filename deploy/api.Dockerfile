# syntax=docker/dockerfile:1.7
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_SYSTEM_PYTHON=1 \
    UV_NO_CACHE=1

# Install uv (manajer dependensi sesuai PRD)
COPY --from=ghcr.io/astral-sh/uv:0.6.6 /uv /usr/local/bin/uv

WORKDIR /app

# Install dependensi API terlebih dahulu untuk memanfaatkan layer cache
COPY app/api/pyproject.toml /app/app/api/pyproject.toml
RUN uv pip install --system /app/app/api

# Salin kode aplikasi API (tanpa secret)
COPY app/api /app/app/api

# Jika modul llm sudah tergabung di repo, ikut salin & pasang dependensinya
RUN --mount=type=bind,source=.,target=/ctx \
    if [ -d /ctx/llm ]; then \
        cp -r /ctx/llm /app/llm && \
        if [ -f /app/llm/requirements.txt ]; then \
            uv pip install --system -r /app/llm/requirements.txt; \
        fi; \
    fi

# Jalankan sebagai non-root user
RUN useradd --create-home --shell /usr/sbin/nologin appuser && \
    mkdir -p /app/logs && \
    chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
    CMD python -c "import urllib.request, sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).status == 200 else 1)"

CMD ["sh", "-c", "uvicorn app.api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
