"""Skema Pydantic untuk kontrak API Gatewise (/predict, /chat, /health, /departures)."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

SUPPORTED_AIRLINES: dict[str, str] = {
    "AA": "American Airlines",
    "AS": "Alaska Airlines",
    "B6": "JetBlue Airways",
    "DL": "Delta Air Lines",
    "EV": "Atlantic Southeast Airlines",
    "F9": "Frontier Airlines",
    "HA": "Hawaiian Airlines",
    "MQ": "American Eagle Airlines",
    "NK": "Spirit Airlines",
    "OO": "SkyWest Airlines",
    "UA": "United Airlines",
    "US": "US Airways",
    "VX": "Virgin America",
    "WN": "Southwest Airlines",
}


class ErrorResponse(BaseModel):
    """Format error standar sesuai kontrak PRD."""

    error_code: str
    message: str


class PredictRequest(BaseModel):
    """Input POST /predict sesuai kontrak antarmuka PRD."""

    airline: str = Field(
        ..., min_length=2, max_length=2, description="Kode IATA maskapai (mis. AA)"
    )
    origin_airport: str = Field(
        ..., min_length=3, max_length=3, description="Kode IATA bandara asal (mis. JFK)"
    )
    destination_airport: str = Field(
        ..., min_length=3, max_length=3, description="Kode IATA bandara tujuan (mis. LAX)"
    )
    flight_date: str = Field(
        ..., pattern=r"^\d{4}-\d{2}-\d{2}$", description="Tanggal keberangkatan lokal YYYY-MM-DD"
    )
    scheduled_departure: str = Field(
        ...,
        pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$",
        description="Jam keberangkatan terjadwal 24-jam HH:MM",
    )

    @field_validator("airline", "origin_airport", "destination_airport")
    @classmethod
    def uppercase_iata(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned.isalnum():
            raise ValueError("Kode IATA harus alfanumerik")
        return cleaned

    @field_validator("airline")
    @classmethod
    def check_supported_airline(cls, value: str) -> str:
        if value not in SUPPORTED_AIRLINES:
            supported = ", ".join(sorted(SUPPORTED_AIRLINES))
            raise ValueError(f"Maskapai '{value}' tidak didukung. Pilihan: {supported}")
        return value

    @field_validator("flight_date")
    @classmethod
    def check_real_date(cls, value: str) -> str:
        try:
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("flight_date harus berupa tanggal valid YYYY-MM-DD") from exc
        return value

    @model_validator(mode="after")
    def check_distinct_airports(self) -> "PredictRequest":
        if self.origin_airport == self.destination_airport:
            raise ValueError("origin_airport dan destination_airport tidak boleh sama")
        return self


class PredictResponse(BaseModel):
    """Output POST /predict sesuai kontrak antarmuka PRD."""

    probability: float = Field(..., ge=0.0, le=1.0)
    label: int = Field(..., ge=0, le=1)
    model_version: str


class ChatRequest(BaseModel):
    """Input POST /chat sesuai kontrak antarmuka PRD."""

    session_id: str = Field(..., min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=2000)

    @field_validator("session_id", "message")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field tidak boleh kosong")
        return cleaned


class SourceItem(BaseModel):
    """Potongan dokumen sumber yang disitasi dalam jawaban."""

    number: int
    title: str = ""
    section: str = ""
    url: str = ""
    text: str = ""
    score: float | None = None


class ToolTraceItem(BaseModel):
    """Jejak keputusan pemanggilan tool oleh LLM."""

    step: int
    tool: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    status: str
    result: Any = None
    latency_ms: int = 0


class ChatResponse(BaseModel):
    """Output POST /chat sesuai kontrak antarmuka PRD."""

    answer: str
    sources: list[SourceItem] = Field(default_factory=list)
    prediction: dict[str, Any] | None = None
    tool_trace: list[ToolTraceItem] = Field(default_factory=list)


class DepartureItem(BaseModel):
    """Satu baris jadwal penerbangan untuk panel Departure Board Gatewise."""

    flight_code: str
    airline: str
    airline_name: str
    origin_airport: str
    destination_airport: str
    flight_date: str
    scheduled_departure: str
    gate: str
    probability: float = Field(..., ge=0.0, le=1.0)
    label: int = Field(..., ge=0, le=1)
    risk_level: str
    model_version: str


class DeparturesResponse(BaseModel):
    """Daftar penerbangan untuk Departure Board."""

    departures: list[DepartureItem]
    source: str
    total_flights: int | None = None
    total_routes: int | None = None


class ServiceCheck(BaseModel):
    status: str
    detail: str | None = None


class HealthResponse(BaseModel):
    """Output GET /health."""

    status: str
    service: str = "gatewise-api"
    version: str = "1.0.0"
    checks: dict[str, ServiceCheck] = Field(default_factory=dict)
