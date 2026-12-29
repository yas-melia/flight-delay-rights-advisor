"""Unit & contract tests untuk Gatewise FastAPI (/health, /predict, /chat, /departures)."""

import sys

import pytest
from fastapi.testclient import TestClient

from app.api import main


@pytest.fixture(autouse=True)
def reset_limiters():
    """Reset rate limiter sebelum setiap test agar antar-test tidak saling mempengaruhi."""
    main.general_limiter.reset()
    main.chat_limiter.reset()
    yield


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    # Uji kontrak API secara mandiri, termasuk saat modul RAG terpasang.
    monkeypatch.setitem(sys.modules, "llm", None)
    return TestClient(main.app)


def test_health_ok(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] in {"ok", "degraded"}
    assert body["service"] == "gatewise-api"
    assert "checks" in body


def test_predict_valid_returns_contract(client: TestClient):
    payload = {
        "airline": "aa",
        "origin_airport": "jfk",
        "destination_airport": "lax",
        "flight_date": "2026-12-23",
        "scheduled_departure": "17:30",
    }
    resp = client.post("/predict", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {"probability", "label", "model_version"}
    assert 0.0 <= body["probability"] <= 1.0
    assert body["label"] in {0, 1}
    assert body["model_version"] == "stub"


def test_predict_same_origin_destination_returns_error_contract(client: TestClient):
    payload = {
        "airline": "AA",
        "origin_airport": "JFK",
        "destination_airport": "JFK",
        "flight_date": "2026-12-23",
        "scheduled_departure": "10:00",
    }
    resp = client.post("/predict", json=payload)
    assert resp.status_code == 422
    body = resp.json()
    assert body["error_code"] == "VALIDATION_ERROR"
    assert "origin_airport" in body["message"]


def test_predict_unsupported_airline_rejected(client: TestClient):
    payload = {
        "airline": "ZZ",
        "origin_airport": "JFK",
        "destination_airport": "LAX",
        "flight_date": "2026-12-23",
        "scheduled_departure": "10:00",
    }
    resp = client.post("/predict", json=payload)
    assert resp.status_code == 422
    body = resp.json()
    assert body["error_code"] == "VALIDATION_ERROR"


def test_predict_invalid_date_rejected(client: TestClient):
    payload = {
        "airline": "AA",
        "origin_airport": "JFK",
        "destination_airport": "LAX",
        "flight_date": "2026-02-31",
        "scheduled_departure": "10:00",
    }
    resp = client.post("/predict", json=payload)
    assert resp.status_code == 422
    assert resp.json()["error_code"] == "VALIDATION_ERROR"


def test_chat_greeting_returns_contract(client: TestClient):
    resp = client.post("/chat", json={"session_id": "test-session-1", "message": "Halo Gatewise"})
    assert resp.status_code == 200
    body = resp.json()
    assert set(body.keys()) == {"answer", "sources", "prediction", "tool_trace"}
    assert isinstance(body["answer"], str) and len(body["answer"]) > 0
    assert body["sources"] == []
    assert body["prediction"] is None
    assert body["tool_trace"] == []


def test_chat_empty_message_returns_error_contract(client: TestClient):
    resp = client.post("/chat", json={"session_id": "test-session-1", "message": "   "})
    assert resp.status_code == 422
    body = resp.json()
    assert body["error_code"] == "VALIDATION_ERROR"
    assert "message" in body


def test_departures_endpoint_and_filter(client: TestClient):
    resp = client.get("/departures")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["departures"]) > 0
    first = body["departures"][0]
    assert {"flight_code", "airline", "origin_airport", "destination_airport", "probability", "risk_level"}.issubset(
        first.keys()
    )

    filtered = client.get("/departures?origin=JFK")
    assert filtered.status_code == 200
    for item in filtered.json()["departures"]:
        assert item["origin_airport"] == "JFK"

    not_found = client.get("/departures?origin=ZZZ")
    assert not_found.status_code == 200
    assert not_found.json()["departures"] == []


def test_chat_rate_limit_enforced(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(main.chat_limiter, "max_requests", 2)
    for _ in range(2):
        ok = client.post("/chat", json={"session_id": "rl-test", "message": "Halo"})
        assert ok.status_code == 200

    blocked = client.post("/chat", json={"session_id": "rl-test", "message": "Halo lagi"})
    assert blocked.status_code == 429
    body = blocked.json()
    assert body["error_code"] == "RATE_LIMIT_EXCEEDED"
    assert "message" in body
