"""Definisi tool untuk LLM serta validasi dan eksekusinya."""

import re
from datetime import datetime

import httpx

from . import config

CARRIERS = {
    "AA": "American", "AS": "Alaska", "B6": "JetBlue", "DL": "Delta",
    "EV": "Atlantic Southeast", "F9": "Frontier", "HA": "Hawaiian",
    "MQ": "American Eagle", "NK": "Spirit", "OO": "SkyWest", "UA": "United",
    "US": "US Airways", "VX": "Virgin America", "WN": "Southwest",
}  # fmt: skip

STUB_VERSION = "stub"

# Sama dengan nama kolom tabel flights_clean, termasuk di request POST /predict.
FLIGHT_FIELDS = (
    "airline",
    "origin_airport",
    "destination_airport",
    "flight_date",
    "scheduled_departure",
)

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "retrieve",
            "description": (
                "Search the source documents: US DOT pages on passenger rights (bumping and "
                "oversales, airline commitments for delays and cancellations, refunds), EU "
                "Regulation (EC) No 261/2004 (denied boarding, cancellation, delay, compensation, "
                "care, refunds, scope), and a 2024 US DOT audit of flight delay data (causes, data "
                "quality). Use it for every question about passenger rights, which rules apply, or "
                "US flight delay causes and data. Results mix US and EU documents. "
                "Not for greetings, delay predictions, or unrelated topics."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": (
                            "ALWAYS in English, even when the user writes in another language. "
                            "One short phrase of 4 to 10 words about ONE issue, for example "
                            "'reimbursement when moved to a lower class'. Leave out the "
                            "regulation's name, article numbers and cities; name the airline only "
                            "for a US airline's own commitments. Make "
                            "separate calls for separate issues."
                        ),
                    }
                },
                "required": ["query"],
                "additionalProperties": False,
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "predict_delay",
            "description": (
                "Predict the probability that a US domestic flight departs at least 15 minutes "
                "late. Call it only when all five details are known. Never guess a missing "
                "detail; ask the user instead. To compare options, call it once per option; only "
                "the compared detail may use example values, which you must disclose."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "airline": {
                        "type": "string",
                        "enum": list(CARRIERS),
                        "description": "IATA code: "
                        + ", ".join(f"{code}={name}" for code, name in CARRIERS.items()),
                    },
                    "origin_airport": {"type": "string", "description": "Origin airport IATA code"},
                    "destination_airport": {
                        "type": "string",
                        "description": "Destination airport IATA code",
                    },
                    "flight_date": {
                        "type": "string",
                        "description": "Local departure date, YYYY-MM-DD",
                    },
                    "scheduled_departure": {
                        "type": "string",
                        "description": "Scheduled local departure time, 24-hour HH:MM",
                    },
                },
                "required": [
                    "airline",
                    "origin_airport",
                    "destination_airport",
                    "flight_date",
                    "scheduled_departure",
                ],
                "additionalProperties": False,
            },
        },
    },
]


class ToolError(Exception):
    def __init__(self, error_code: str, message: str):
        super().__init__(message)
        self.error_code = error_code
        self.message = message


def _matches(value: str, pattern: str, date_format: str) -> bool:
    try:
        datetime.strptime(value, date_format)
    except ValueError:
        return False
    return re.fullmatch(pattern, value) is not None


def validate_flight(arguments: dict) -> dict:
    flight = {name: str(arguments.get(name) or "").strip() for name in FLIGHT_FIELDS}
    missing = [name for name, value in flight.items() if not value]
    if missing:
        raise ToolError("MISSING_DETAILS", f"Ask the user for: {', '.join(missing)}")
    for name in ("airline", "origin_airport", "destination_airport"):
        flight[name] = flight[name].upper()
    if flight["airline"] not in CARRIERS:
        raise ToolError("UNSUPPORTED_AIRLINE", f"Supported airlines: {', '.join(CARRIERS)}")
    for name in ("origin_airport", "destination_airport"):
        if not re.fullmatch(r"[A-Z]{3}", flight[name]):
            raise ToolError("INVALID_AIRPORT", f"{name} must be a 3-letter IATA code")
    if flight["origin_airport"] == flight["destination_airport"]:
        raise ToolError("INVALID_ROUTE", "origin and destination must be different")
    if not _matches(flight["flight_date"], r"\d{4}-\d{2}-\d{2}", "%Y-%m-%d"):
        raise ToolError("INVALID_DATE", "flight_date must be a real date in YYYY-MM-DD format")
    if not _matches(flight["scheduled_departure"], r"\d{2}:\d{2}", "%H:%M"):
        raise ToolError("INVALID_TIME", "scheduled_departure must be 24-hour HH:MM")
    return flight


def predict_delay(
    airline: str,
    origin_airport: str,
    destination_airport: str,
    flight_date: str,
    scheduled_departure: str,
) -> dict:
    """Panggil /predict. Tanpa PREDICT_URL, kembalikan nilai stub yang ditandai jelas."""
    if not config.PREDICT_URL:
        return {"probability": 0.5, "label": 0, "model_version": STUB_VERSION}
    flight = {
        "airline": airline,
        "origin_airport": origin_airport,
        "destination_airport": destination_airport,
        "flight_date": flight_date,
        "scheduled_departure": scheduled_departure,
    }
    try:
        response = httpx.post(config.PREDICT_URL, json=flight, timeout=15)
        body = response.json()
        if response.is_client_error and "error_code" in body:
            raise ToolError(body["error_code"], str(body.get("message", ""))[:300])
        response.raise_for_status()
        return {key: body[key] for key in ("probability", "label", "model_version")}
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        raise ToolError("PREDICTION_UNAVAILABLE", "The prediction service failed") from error
