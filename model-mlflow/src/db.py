"""Memuat data bersih. Utama dari PostgreSQL (flights_clean), fallback snapshot CSV."""
import logging

import pandas as pd

from . import config

log = logging.getLogger(__name__)


def load_flights_clean() -> pd.DataFrame:
    """Baca tabel flights_clean. Trainer terhubung sebagai gatewise_reader (read-only)."""
    try:
        import psycopg2

        with psycopg2.connect(**config.PG) as conn:
            df = pd.read_sql(f"SELECT * FROM {config.TABLE}", conn)
        log.info("Dimuat %d baris dari PostgreSQL (%s)", len(df), config.TABLE)
        return df
    except Exception as exc:  # noqa: BLE001
        if not config.CSV_SNAPSHOT.exists():
            raise
        log.warning("PostgreSQL tidak tersedia (%s); fallback ke %s", exc, config.CSV_SNAPSHOT)
        return pd.read_csv(config.CSV_SNAPSHOT)
