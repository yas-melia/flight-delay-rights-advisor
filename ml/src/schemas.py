"""Skema input Pydantic untuk endpoint /predict."""
from pydantic import BaseModel, ConfigDict, Field


class FlightFeatures(BaseModel):
    """Fitur yang tersedia sebelum keberangkatan. Validasi ketat via Pydantic."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "month": 12,
                "day_of_week": 5,
                "scheduled_departure": "15:05",
                "airline": "EV",
                "origin_airport": "DFW",
                "destination_airport": "PIA",
                "distance": 672,
            }
        }
    )

    month: int = Field(ge=1, le=12, description="Bulan (1-12)")
    day_of_week: int = Field(ge=1, le=7, description="Hari ISO (Senin=1 .. Minggu=7)")
    scheduled_departure: str = Field(
        pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$",
        description="Jam jadwal keberangkatan format HH:MM",
    )
    airline: str = Field(min_length=2, max_length=2, description="Kode IATA maskapai")
    origin_airport: str = Field(min_length=3, max_length=3, description="IATA bandara asal")
    destination_airport: str = Field(min_length=3, max_length=3, description="IATA bandara tujuan")
    distance: int = Field(gt=0, description="Jarak (mil)")

    def to_row(self) -> dict:
        """Ubah ke satu baris fitur siap-pakai (kolom = config.FEATURES)."""
        return {
            "month": self.month,
            "day_of_week": self.day_of_week,
            "scheduled_hour": int(self.scheduled_departure[:2]),
            "airline": self.airline.upper(),
            "origin_airport": self.origin_airport.upper(),
            "destination_airport": self.destination_airport.upper(),
            "distance": self.distance,
        }
