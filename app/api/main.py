"""Gatewise FastAPI server: /health, /predict, /chat, /departures."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config, services
from .rate_limit import SlidingWindowRateLimiter
from .schemas import (
    ChatRequest,
    ChatResponse,
    DeparturesResponse,
    ErrorResponse,
    HealthResponse,
    PredictRequest,
    PredictResponse,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
log = logging.getLogger("gatewise.api")

app = FastAPI(
    title="Gatewise: Flight Delay Passenger Rights Advisor API",
    version="1.0.0",
    description=(
        "API prediksi keterlambatan keberangkatan (>= 15 menit) dan chatbot hak penumpang "
        "(US DOT & EU 261/2004)."
    ),
    root_path=config.API_ROOT_PATH,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

general_limiter = SlidingWindowRateLimiter(
    max_requests=config.RATE_LIMIT_PER_MINUTE,
    window_seconds=60,
)
chat_limiter = SlidingWindowRateLimiter(
    max_requests=config.RATE_LIMIT_CHAT_PER_MINUTE,
    window_seconds=60,
)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _enforce_rate_limit(limiter: SlidingWindowRateLimiter, request: Request) -> None:
    allowed, retry_after = limiter.allow(_client_ip(request))
    if not allowed:
        raise services.APIError(
            status_code=429,
            error_code="RATE_LIMIT_EXCEEDED",
            message=f"Terlalu banyak permintaan. Coba lagi dalam {retry_after} detik.",
        )


@app.exception_handler(services.APIError)
async def api_error_handler(_: Request, exc: services.APIError) -> JSONResponse:
    body = ErrorResponse(error_code=exc.error_code, message=exc.message)
    return JSONResponse(status_code=exc.status_code, content=body.model_dump())


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    messages = []
    for err in exc.errors():
        loc = ".".join(str(part) for part in err.get("loc", []) if part != "body")
        msg = err.get("msg", "Invalid value")
        messages.append(f"{loc}: {msg}" if loc else msg)
    body = ErrorResponse(
        error_code="VALIDATION_ERROR",
        message="; ".join(messages) or "Input tidak valid",
    )
    return JSONResponse(status_code=422, content=body.model_dump())


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error: %s", exc)
    body = ErrorResponse(
        error_code="INTERNAL_SERVER_ERROR",
        message="Terjadi kesalahan internal pada server",
    )
    return JSONResponse(status_code=500, content=body.model_dump())


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health() -> HealthResponse:
    """Healthcheck endpoint untuk Docker, Caddy, dan monitoring deployment."""
    checks = services.check_dependencies()
    unhealthy = any(check.status == "unavailable" for check in checks.values())
    return HealthResponse(
        status="degraded" if unhealthy else "ok",
        checks=checks,
    )


@app.post(
    "/predict",
    response_model=PredictResponse,
    responses={422: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    tags=["prediction"],
)
def predict(payload: PredictRequest, request: Request) -> PredictResponse:
    """Prediksi probabilitas delay keberangkatan >= 15 menit."""
    _enforce_rate_limit(general_limiter, request)
    return services.run_prediction(payload)


@app.post(
    "/chat",
    response_model=ChatResponse,
    responses={
        400: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    tags=["chat"],
)
def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    """Chat interaktif dengan tool calling (retrieve & predict_delay)."""
    _enforce_rate_limit(chat_limiter, request)
    return services.run_chat(payload.session_id, payload.message)


@app.get(
    "/departures",
    response_model=DeparturesResponse,
    tags=["departures"],
)
def departures(
    request: Request,
    origin: str | None = Query(default=None, min_length=3, max_length=3),
    limit: int = Query(default=10, ge=1, le=20),
    month: int = Query(default=2, ge=0, le=12, description="0=Semua 2015, 1-12=Jan-Des"),
) -> DeparturesResponse:
    """Daftar penerbangan untuk Departure Board Gatewise dengan risiko delay."""
    _enforce_rate_limit(general_limiter, request)
    return services.get_departures(origin=origin, limit=limit, month=month)
