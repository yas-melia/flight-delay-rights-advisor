"""Helper MLflow Model Registry: cek keberadaan champion, registrasi, dan alias."""
import logging

import mlflow
from mlflow import MlflowClient

from . import config

log = logging.getLogger(__name__)


def client() -> MlflowClient:
    mlflow.set_tracking_uri(config.TRACKING_URI)
    return MlflowClient()


def champion_exists() -> bool:
    """True bila model terdaftar punya alias @champion (dipakai untuk cek auto-train)."""
    try:
        client().get_model_version_by_alias(config.MODEL_NAME, config.CHAMPION_ALIAS)
        return True
    except Exception:  # noqa: BLE001
        return False


def set_champion(run_uri: str, threshold: float) -> str:
    """Daftarkan model dari run, set alias @champion, dan simpan threshold pada tag versi."""
    c = client()
    mv = mlflow.register_model(model_uri=run_uri, name=config.MODEL_NAME)
    c.set_registered_model_alias(config.MODEL_NAME, config.CHAMPION_ALIAS, mv.version)
    c.set_model_version_tag(config.MODEL_NAME, mv.version, "threshold", str(threshold))
    log.info("Terdaftar %s v%s dengan alias @%s (threshold=%s)",
             config.MODEL_NAME, mv.version, config.CHAMPION_ALIAS, threshold)
    return mv.version


def champion_threshold() -> float:
    """Ambil threshold keputusan yang tersimpan pada model champion."""
    mv = client().get_model_version_by_alias(config.MODEL_NAME, config.CHAMPION_ALIAS)
    return float(mv.tags.get("threshold", 0.5))
