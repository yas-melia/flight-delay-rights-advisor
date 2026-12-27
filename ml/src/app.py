"""FastAPI serving: memuat model champion saat start, lalu melayani /predict."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from . import config, predict
from .schemas import FlightFeatures

log = logging.getLogger("api")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

STATE = {"ready": False, "error": None}


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Muat model dari registry saat app start (sekali saja)."""
    try:
        predict.load_champion_model()
        predict.load_threshold()
        STATE["ready"] = True
        log.info("Model champion '%s' dimuat dari registry", config.MODEL_NAME)
    except Exception as exc:  # noqa: BLE001
        STATE["error"] = str(exc)
        log.error("Gagal memuat model champion: %s", exc)
    yield


app = FastAPI(title="Flight Delay Advisor", version="1.0", lifespan=lifespan)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok" if STATE["ready"] else "model_unavailable",
        "model": config.MODEL_NAME,
        "alias": config.CHAMPION_ALIAS,
        "error": STATE["error"],
    }


@app.post("/predict")
def do_predict(features: FlightFeatures) -> dict:
    """Prediksi delay keberangkatan >= 15 menit untuk satu penerbangan."""
    if not STATE["ready"]:
        raise HTTPException(status_code=503, detail="Model belum tersedia")
    return predict.predict_delay(features)
