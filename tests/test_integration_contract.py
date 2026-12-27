"""Integration contract: RAG's five fields reach the original seven-field model API."""
import httpx
from fastapi.testclient import TestClient

from app.api import config as app_config, main, services
from llm import config as rag_config, tools


def test_rag_bayu_and_original_ml_contract(monkeypatch):
    from src.schemas import FlightFeatures

    payload = {
        "airline": "AA", "origin_airport": "JFK", "destination_airport": "LAX",
        "flight_date": "2015-12-23", "scheduled_departure": "08:30",
    }
    captured = []

    def dispatch(url, json, timeout):
        if url == "http://api:8000/predict":
            return client.post("/predict", json=json)
        assert url == "http://ml-api:8000/predict"
        features = FlightFeatures(**json)
        captured.append(features)
        assert (features.month, features.day_of_week, features.distance) == (12, 3, 2475)
        return httpx.Response(
            200, json={"probability": 0.373, "threshold": 0.5, "delayed_ge_15": False, "label": 0},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(app_config, "MODEL_SERVICE_URL", "http://ml-api:8000")
    monkeypatch.setattr(rag_config, "PREDICT_URL", "http://api:8000/predict")
    monkeypatch.setattr(services, "resolve_distance", lambda origin, destination: 2475)
    monkeypatch.setattr(httpx, "post", dispatch)
    main.general_limiter.reset()
    with TestClient(main.app) as client:
        result = tools.predict_delay(**payload)
    assert len(captured) == 1
    assert result == {"probability": 0.373, "label": 0, "model_version": "flight-delay@champion"}
