"""Modul loader: memuat model champion dari MLflow Registry saat aplikasi start."""
from functools import lru_cache

import mlflow

from . import config, registry


@lru_cache(maxsize=1)
def load_champion_model():
    """Muat pipeline sklearn champion dari registry (models:/flight-delay@champion)."""
    mlflow.set_tracking_uri(config.TRACKING_URI)
    uri = f"models:/{config.MODEL_NAME}@{config.CHAMPION_ALIAS}"
    return mlflow.sklearn.load_model(uri)


@lru_cache(maxsize=1)
def load_threshold() -> float:
    """Threshold keputusan champion (disimpan sebagai tag versi model)."""
    return registry.champion_threshold()
