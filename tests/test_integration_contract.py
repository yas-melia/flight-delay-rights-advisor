"""Integration contract: RAG's five fields reach the original seven-field model API."""
import json

import httpx
from fastapi.testclient import TestClient

from app.api import config as app_config, main, services
from llm import chat, config as rag_config, tools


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


def test_compare_departure_times_through_chat(monkeypatch, tmp_path):
    flight = {
        "airline": "AA", "origin_airport": "JFK", "destination_airport": "LAX",
        "flight_date": "2015-12-23",
    }
    times = ["08:30", "17:30"]
    calls = [
        {
            "id": time, "type": "function",
            "function": {
                "name": "predict_delay",
                "arguments": json.dumps(dict(flight, scheduled_departure=time)),
            },
        }
        for time in times
    ]

    def llm(messages, allow_tools):
        if messages[-1]["role"] == "user":
            assert allow_tools
            assert "at most 4 options" in messages[0]["content"]
            return {"role": "assistant", "tool_calls": calls}
        return {"role": "assistant", "content": "08:30 lebih rendah daripada 17:30."}

    def predict(**fields):
        probability = {"08:30": 0.37, "17:30": 0.60}[fields["scheduled_departure"]]
        return {"probability": probability, "label": int(probability >= 0.5), "model_version": "test"}

    monkeypatch.setattr(rag_config, "TRACE_LOG", str(tmp_path / "trace.jsonl"))
    monkeypatch.setattr(chat, "_assistant", chat.Assistant(llm, predict=predict))
    main.chat_limiter.reset()
    with TestClient(main.app) as client:
        response = client.post("/chat", json={
            "session_id": "compare-times",
            "message": "Bandingkan risiko delay AA JFK ke LAX pada 2015-12-23 jam 08:30 dan 17:30.",
        })
    assert response.status_code == 200
    trace = response.json()["tool_trace"]
    assert [step["arguments"]["scheduled_departure"] for step in trace] == times
    assert [step["result"]["probability"] for step in trace] == [0.37, 0.60]
