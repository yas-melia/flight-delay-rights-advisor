"""Konfigurasi terpusat untuk training dan serving."""
import os
from pathlib import Path

# --- MLflow ---
TRACKING_URI = os.getenv("MLFLOW_TRACKING_URI", "http://mlflow:5000")
EXPERIMENT = os.getenv("MLFLOW_EXPERIMENT", "flight-delay-dep15")
MODEL_NAME = os.getenv("MODEL_NAME", "flight-delay")
CHAMPION_ALIAS = os.getenv("CHAMPION_ALIAS", "champion")

# --- Sumber data (utama: PostgreSQL tabel flights_clean) ---
TABLE = os.getenv("FLIGHTS_TABLE", "flights_clean")
PG = {
    "host": os.getenv("PGHOST", "postgres"),
    "port": int(os.getenv("PGPORT", "5432")),
    "dbname": os.getenv("PGDATABASE", "gatewise"),
    "user": os.getenv("PGUSER", "gatewise_reader"),
    "password": os.getenv("PGPASSWORD") or os.getenv("APP_PASSWORD", ""),
}

# Fallback bila PostgreSQL tidak tersedia (mis. training lokal dari CSV).
CSV_SNAPSHOT = Path(os.getenv("CSV_SNAPSHOT", "/reports/flights_clean.csv.gz"))
# Data mentah (dipakai EDA untuk analisis arrival delay yang tidak ada di tabel bersih).
DATA_DIR = Path(os.getenv("DATA_DIR", "/data"))
RAW_FLIGHTS = DATA_DIR / "flights.csv"

REPORTS = Path(os.getenv("REPORTS_DIR", "/reports"))
EDA_DIR = REPORTS / "eda"

# --- Target & fitur ---
TARGET = "dep_del15"

# Fitur yang diketahui sebelum keberangkatan (boleh dipakai model).
CATEGORICAL = ["airline", "origin_airport", "destination_airport", "month", "day_of_week"]
NUMERIC = ["scheduled_hour", "distance"]
FEATURES = CATEGORICAL + NUMERIC

# Fitur terlarang: membocorkan target / baru diketahui setelah penerbangan.
FORBIDDEN = {
    "dep_del15": "target itu sendiri",
    "departure_delay": "sumber langsung target",
    "arrival_delay": "baru diketahui setelah tiba",
    "arr_del15": "baru diketahui setelah tiba",
    "cancelled": "hasil akhir penerbangan",
    "diverted": "hasil akhir penerbangan",
    "flight_number": "identitas, bukan prediktor",
    "flight_date": "hanya untuk split waktu",
}

# --- Split berbasis waktu ---
FIT_END = "2015-11-01"     # < ini  -> train (Jan-Sep; Oktober tersaring)
VALID_END = "2015-12-01"   # Nov    -> validasi (pilih threshold); >= ini -> test (Des)

# --- Batas praktis ---
TRAIN_MAX_ROWS = int(os.getenv("TRAIN_MAX_ROWS", "1000000"))  # 0 = pakai semua
RANDOM_STATE = int(os.getenv("RANDOM_STATE", "42"))
