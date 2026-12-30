"""Integrasi layanan backend: prediksi MLflow, LLM/RAG chat, departure board, dan health check."""

from __future__ import annotations

import hashlib
import logging
from datetime import date, datetime
from typing import Any

import httpx

from . import config
from .schemas import (
    SUPPORTED_AIRLINES,
    ChatResponse,
    DepartureItem,
    DeparturesResponse,
    PredictRequest,
    PredictResponse,
    ServiceCheck,
)

log = logging.getLogger("gatewise.services")
_SUMMARY_CACHE: dict[str, tuple[int, int]] = {}

# Jarak rute populer AS (dalam mil) sebagai fallback jika PostgreSQL tidak aktif
KNOWN_ROUTE_DISTANCES: dict[tuple[str, str], int] = {
    ("ATL", "JFK"): 760,
    ("ATL", "LAX"): 1947,
    ("ATL", "MCO"): 404,
    ("ATL", "ORD"): 606,
    ("BOS", "DCA"): 399,
    ("BOS", "JFK"): 187,
    ("BOS", "LAX"): 2611,
    ("DEN", "LAX"): 862,
    ("DEN", "ORD"): 888,
    ("DEN", "SFO"): 967,
    ("DFW", "JFK"): 1391,
    ("DFW", "LAX"): 1235,
    ("DFW", "ORD"): 802,
    ("DFW", "PIA"): 672,
    ("EWR", "LAX"): 2454,
    ("EWR", "ORD"): 719,
    ("JFK", "LAX"): 2475,
    ("JFK", "MIA"): 1089,
    ("JFK", "ORD"): 740,
    ("JFK", "SFO"): 2586,
    ("LAS", "LAX"): 236,
    ("LAX", "ORD"): 1744,
    ("LAX", "SEA"): 954,
    ("LAX", "SFO"): 337,
    ("MIA", "ORD"): 1197,
    ("ORD", "SFO"): 1846,
    ("SEA", "SFO"): 679,
}
DEFAULT_DISTANCE_MILES = 850

# Sampel jadwal departure board untuk fallback bila PostgreSQL belum terisi
SAMPLE_DEPARTURES: list[dict[str, str]] = [
    {
        "flight_code": "AA 105",
        "airline": "AA",
        "origin_airport": "JFK",
        "destination_airport": "LAX",
        "scheduled_departure": "08:30",
        "gate": "B14",
    },
    {
        "flight_code": "DL 412",
        "airline": "DL",
        "origin_airport": "ATL",
        "destination_airport": "ORD",
        "scheduled_departure": "10:15",
        "gate": "A22",
    },
    {
        "flight_code": "UA 892",
        "airline": "UA",
        "origin_airport": "ORD",
        "destination_airport": "SFO",
        "scheduled_departure": "13:40",
        "gate": "C08",
    },
    {
        "flight_code": "WN 2310",
        "airline": "WN",
        "origin_airport": "DEN",
        "destination_airport": "LAX",
        "scheduled_departure": "15:20",
        "gate": "C31",
    },
    {
        "flight_code": "B6 615",
        "airline": "B6",
        "origin_airport": "JFK",
        "destination_airport": "SFO",
        "scheduled_departure": "17:45",
        "gate": "T5-12",
    },
    {
        "flight_code": "NK 741",
        "airline": "NK",
        "origin_airport": "EWR",
        "destination_airport": "ORD",
        "scheduled_departure": "19:10",
        "gate": "A05",
    },
    {
        "flight_code": "AS 309",
        "airline": "AS",
        "origin_airport": "SEA",
        "destination_airport": "SFO",
        "scheduled_departure": "20:05",
        "gate": "N09",
    },
    {
        "flight_code": "EV 5120",
        "airline": "EV",
        "origin_airport": "DFW",
        "destination_airport": "PIA",
        "scheduled_departure": "21:15",
        "gate": "E18",
    },
]


class APIError(Exception):
    """Error terstruktur yang diubah menjadi {error_code, message}."""

    def __init__(self, status_code: int, error_code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.message = message


def _risk_level(probability: float) -> str:
    if probability >= 0.5:
        return "high"
    if probability >= 0.25:
        return "moderate"
    return "low"


def _lookup_route_distance_db(origin: str, destination: str) -> int | None:
    """Ambil jarak rata-rata rute dari tabel flights_clean (user read-only)."""
    if not config.PGHOST or not config.PGPASSWORD:
        return None
    try:
        import psycopg

        conninfo = (
            f"host={config.PGHOST} port={config.PGPORT} dbname={config.PGDATABASE} "
            f"user={config.PGUSER} password={config.PGPASSWORD} connect_timeout=3"
        )
        with psycopg.connect(conninfo) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT ROUND(AVG(distance))::int
                    FROM flights_clean
                    WHERE (origin_airport = %s AND destination_airport = %s)
                       OR (origin_airport = %s AND destination_airport = %s)
                    """,
                    (origin, destination, destination, origin),
                )
                row = cur.fetchone()
                if row and row[0]:
                    return int(row[0])
    except Exception as exc:  # noqa: BLE001
        log.debug("Lookup distance dari PostgreSQL gagal: %s", exc)
    return None


def resolve_distance(origin: str, destination: str) -> int:
    """Tentukan jarak rute dalam mil: PostgreSQL -> tabel rute populer -> default."""
    db_dist = _lookup_route_distance_db(origin, destination)
    if db_dist:
        return db_dist
    pair = tuple(sorted((origin, destination)))
    return KNOWN_ROUTE_DISTANCES.get(pair, DEFAULT_DISTANCE_MILES)


def _stub_predict(req: PredictRequest) -> PredictResponse:
    """Prediksi stub deterministik (ditandai model_version='stub') saat layanan ML belum aktif."""
    seed = (
        f"{req.airline}:{req.origin_airport}:{req.destination_airport}:"
        f"{req.flight_date}:{req.scheduled_departure}"
    )
    digest = int(hashlib.sha256(seed.encode()).hexdigest()[:8], 16)
    hour = int(req.scheduled_departure[:2])
    # Penerbangan sore/malam cenderung memiliki risiko delay lebih tinggi
    hour_bias = 0.08 if hour >= 16 else (0.03 if hour >= 12 else -0.04)
    raw_prob = 0.14 + (digest % 55) / 100.0 + hour_bias
    prob = round(min(max(raw_prob, 0.05), 0.92), 4)
    return PredictResponse(
        probability=prob,
        label=int(prob >= 0.5),
        model_version="stub",
    )


def run_prediction(req: PredictRequest) -> PredictResponse:
    """Jalankan prediksi melalui layanan model MLflow atau fallback stub."""
    if not config.MODEL_SERVICE_URL:
        return _stub_predict(req)

    parsed_date = datetime.strptime(req.flight_date, "%Y-%m-%d")
    payload = {
        "month": parsed_date.month,
        "day_of_week": parsed_date.isoweekday(),
        "scheduled_departure": req.scheduled_departure,
        "airline": req.airline,
        "origin_airport": req.origin_airport,
        "destination_airport": req.destination_airport,
        "distance": resolve_distance(req.origin_airport, req.destination_airport),
    }

    url = f"{config.MODEL_SERVICE_URL}/predict"
    try:
        response = httpx.post(url, json=payload, timeout=15.0)
        if response.status_code == 503:
            raise APIError(503, "MODEL_UNAVAILABLE", "Model prediksi belum siap di MLflow registry")
        if response.is_client_error:
            detail = response.text[:300]
            raise APIError(422, "MODEL_INPUT_ERROR", f"Input ditolak layanan model: {detail}")
        response.raise_for_status()
        body = response.json()
        prob = float(body["probability"])
        label = int(body.get("label", int(prob >= float(body.get("threshold", 0.5)))))
        version = str(body.get("model_version") or "flight-delay@champion")
        return PredictResponse(probability=round(prob, 4), label=label, model_version=version)
    except APIError:
        raise
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        log.warning("Gagal memanggil layanan model (%s): %s", url, exc)
        raise APIError(
            503, "PREDICTION_UNAVAILABLE", "Layanan prediksi tidak dapat dihubungi"
        ) from exc


def run_chat(session_id: str, message: str) -> ChatResponse:
    """Teruskan percakapan ke modul llm.chat jika tersedia, atau fallback mode standalone."""
    if len(message) > config.MAX_MESSAGE_CHARS:
        raise APIError(
            400,
            "MESSAGE_TOO_LONG",
            f"Pesan maksimal {config.MAX_MESSAGE_CHARS} karakter",
        )

    try:
        from llm import chat as llm_chat  # type: ignore[import-not-found]
    except ImportError:
        llm_chat = None

    if llm_chat is not None:
        try:
            result: dict[str, Any] = llm_chat.chat(session_id, message)
            return ChatResponse(**result)
        except Exception as exc:  # noqa: BLE001
            error_code = getattr(exc, "error_code", None)
            if error_code:
                status = 400 if error_code in {"INVALID_INPUT", "MESSAGE_TOO_LONG"} else 502
                raise APIError(status, str(error_code), str(getattr(exc, "message", exc))) from exc
            log.exception("Error tak terduga di modul llm.chat")
            raise APIError(
                500, "CHAT_INTERNAL_ERROR", "Terjadi kesalahan saat memproses chat"
            ) from exc

    # Fallback mode standalone (ketika branch feat/agent-rag belum digabung ke workspace ini)
    return _standalone_chat_fallback(message)


def _standalone_chat_fallback(message: str) -> ChatResponse:
    """Respons fallback yang aman dan jujur ketika modul llm belum terpasang."""
    lower = message.lower()
    if any(word in lower for word in ("halo", "hai", "hello", "hi", "terima kasih", "thanks")):
        return ChatResponse(
            answer=(
                "Halo! Saya Gatewise, asisten prediksi keterlambatan penerbangan dan hak "
                "penumpang. Anda dapat menanyakan peluang delay penerbangan domestik AS atau "
                "aturan hak penumpang (US DOT / EU 261)."
            ),
            sources=[],
            prediction=None,
            tool_trace=[],
        )

    return ChatResponse(
        answer=(
            "Modul LLM/RAG belum terhubung di environment ini (mode standalone API). "
            "Silakan gunakan panel Prediksi Delay atau jalankan stack lengkap via docker compose "
            "dengan OPENROUTER_API_KEY aktif."
        ),
        sources=[],
        prediction=None,
        tool_trace=[],
    )


def get_departures(origin: str | None = None, limit: int = 10) -> DeparturesResponse:
    """Ambil daftar penerbangan untuk Departure Board lengkap dengan delay risk."""
    today_str = date.today().isoformat()
    origin_filter = origin.strip().upper() if origin else None

    rows: list[dict[str, str]] = []
    source = "curated"
    total_flights: int | None = None
    total_routes: int | None = None

    if config.PGHOST and config.PGPASSWORD:
        try:
            import psycopg

            conninfo = (
                f"host={config.PGHOST} port={config.PGPORT} dbname={config.PGDATABASE} "
                f"user={config.PGUSER} password={config.PGPASSWORD} connect_timeout=3"
            )
            with psycopg.connect(conninfo) as conn:
                with conn.cursor() as cur:
                    if origin_filter:
                        cur.execute(
                            """
                            SELECT airline, flight_number, origin_airport, destination_airport,
                                   scheduled_departure
                            FROM flights_clean
                            WHERE month = 12 AND origin_airport = %s
                            LIMIT %s
                            """,
                            (origin_filter, limit),
                        )
                    else:
                        cur.execute(
                            """
                            SELECT airline, flight_number, origin_airport, destination_airport,
                                   scheduled_departure
                            FROM flights_clean
                            WHERE month = 12
                            LIMIT %s
                            """,
                            (limit,),
                        )
                    db_rows = cur.fetchall()
                    for idx, r in enumerate(db_rows):
                        rows.append(
                            {
                                "flight_code": f"{r[0]} {r[1]}",
                                "airline": str(r[0]),
                                "origin_airport": str(r[2]),
                                "destination_airport": str(r[3]),
                                "scheduled_departure": str(r[4]),
                                "gate": f"G{idx + 10}",
                            }
                        )
                    if rows:
                        source = "postgres"
                        cache_key = origin_filter or "__ALL__"
                        if cache_key in _SUMMARY_CACHE:
                            total_flights, total_routes = _SUMMARY_CACHE[cache_key]
                        else:
                            if origin_filter:
                                cur.execute(
                                    """
                                    SELECT COUNT(*), COUNT(DISTINCT destination_airport)
                                    FROM flights_clean
                                    WHERE month = 12 AND origin_airport = %s
                                    """,
                                    (origin_filter,),
                                )
                            else:
                                cur.execute(
                                    """
                                    SELECT
                                        COUNT(*),
                                        COUNT(DISTINCT origin_airport || '-' || destination_airport)
                                    FROM flights_clean
                                    WHERE month = 12
                                    """
                                )
                            summary = cur.fetchone()
                            if summary:
                                total_flights = int(summary[0])
                                total_routes = int(summary[1])
                                _SUMMARY_CACHE[cache_key] = (total_flights, total_routes)
        except Exception as exc:  # noqa: BLE001
            log.debug("Query departures dari PostgreSQL gagal, pakai fallback: %s", exc)

    if not rows:
        candidates = SAMPLE_DEPARTURES
        if origin_filter:
            candidates = [f for f in candidates if f["origin_airport"] == origin_filter]
        rows = candidates[:limit]

    items: list[DepartureItem] = []
    for row in rows:
        req = PredictRequest(
            airline=row["airline"],
            origin_airport=row["origin_airport"],
            destination_airport=row["destination_airport"],
            flight_date=today_str,
            scheduled_departure=row["scheduled_departure"],
        )
        try:
            pred = run_prediction(req)
        except APIError:
            pred = _stub_predict(req)

        items.append(
            DepartureItem(
                flight_code=row["flight_code"],
                airline=row["airline"],
                airline_name=SUPPORTED_AIRLINES.get(row["airline"], row["airline"]),
                origin_airport=row["origin_airport"],
                destination_airport=row["destination_airport"],
                flight_date=today_str,
                scheduled_departure=row["scheduled_departure"],
                gate=row["gate"],
                probability=pred.probability,
                label=pred.label,
                risk_level=_risk_level(pred.probability),
                model_version=pred.model_version,
            )
        )

    if total_flights is None:
        total_flights = len(items)
        total_routes = len({(i.origin_airport, i.destination_airport) for i in items})

    return DeparturesResponse(
        departures=items,
        source=source,
        total_flights=total_flights,
        total_routes=total_routes,
    )


def check_dependencies() -> dict[str, ServiceCheck]:
    """Periksa status dependency untuk GET /health."""
    checks: dict[str, ServiceCheck] = {}

    # 1. Model service
    if config.MODEL_SERVICE_URL:
        try:
            resp = httpx.get(f"{config.MODEL_SERVICE_URL}/health", timeout=3.0)
            ok = resp.status_code == 200
            checks["model"] = ServiceCheck(
                status="ok" if ok else "degraded",
                detail=f"HTTP {resp.status_code}",
            )
        except httpx.HTTPError as exc:
            checks["model"] = ServiceCheck(status="unavailable", detail=str(exc))
    else:
        checks["model"] = ServiceCheck(status="stub", detail="MODEL_SERVICE_URL belum diisi")

    # 2. Qdrant
    if config.QDRANT_URL:
        try:
            resp = httpx.get(f"{config.QDRANT_URL}/readyz", timeout=3.0)
            checks["qdrant"] = ServiceCheck(
                status="ok" if resp.status_code == 200 else "degraded",
                detail=f"HTTP {resp.status_code}",
            )
        except httpx.HTTPError as exc:
            checks["qdrant"] = ServiceCheck(status="unavailable", detail=str(exc))
    else:
        checks["qdrant"] = ServiceCheck(status="unconfigured")

    # 3. LLM module / OpenRouter key
    try:
        import llm  # type: ignore[import-not-found]  # noqa: F401

        llm_installed = True
    except ImportError:
        llm_installed = False

    if llm_installed and config.OPENROUTER_API_KEY:
        checks["llm"] = ServiceCheck(status="ok", detail=config.OPENROUTER_MODEL)
    elif llm_installed:
        checks["llm"] = ServiceCheck(status="degraded", detail="OPENROUTER_API_KEY belum diisi")
    else:
        checks["llm"] = ServiceCheck(status="standalone", detail="Modul llm belum terpasang")

    return checks
