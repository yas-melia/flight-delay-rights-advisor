"""Fungsi prediksi dengan validasi input Pydantic."""
import pandas as pd

from . import config
from .model_loader import load_champion_model, load_threshold
from .schemas import FlightFeatures


def predict_delay(features: FlightFeatures) -> dict:
    """Prediksi probabilitas delay keberangkatan >= 15 menit dan keputusan labelnya."""
    model = load_champion_model()
    threshold = load_threshold()

    row = pd.DataFrame([features.to_row()], columns=config.FEATURES)
    probability = float(model.predict_proba(row)[:, 1][0])

    return {
        "probability": round(probability, 4),
        "threshold": threshold,
        "delayed_ge_15": bool(probability >= threshold),
        "label": int(probability >= threshold),
    }
