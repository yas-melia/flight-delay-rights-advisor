"""Rekayasa fitur dan preprocessing. Preprocessing di-fit HANYA pada data train."""
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from . import config

FEATURES = config.FEATURES
FORBIDDEN = config.FORBIDDEN


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    """Turunkan fitur sebelum-keberangkatan dari kolom bersih."""
    out = df.copy()
    out["scheduled_hour"] = out["scheduled_departure"].str.slice(0, 2).astype(int)
    out["month"] = out["month"].astype(int)
    out["day_of_week"] = out["day_of_week"].astype(int)
    out["distance"] = out["distance"].astype(int)
    return out


def make_preprocessor(kind: str) -> ColumnTransformer:
    """Prapemrosesan berbeda untuk model linear vs pohon.

    - linear : One-Hot (kategorik) + StandardScaler (numerik), keluaran sparse.
    - tree   : OrdinalEncoder (kategorik) + passthrough (numerik), kardinalitas rendah.
    """
    if kind == "linear":
        return ColumnTransformer(
            [
                ("cat", OneHotEncoder(handle_unknown="ignore"), config.CATEGORICAL),
                ("num", StandardScaler(), config.NUMERIC),
            ]
        )
    return ColumnTransformer(
        [
            (
                "cat",
                OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1),
                config.CATEGORICAL,
            ),
            ("num", "passthrough", config.NUMERIC),
        ]
    )


def build_pipeline(kind: str, estimator) -> Pipeline:
    return Pipeline([("prep", make_preprocessor(kind)), ("clf", estimator)])
