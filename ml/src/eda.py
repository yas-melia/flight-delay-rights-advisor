"""EDA singkat: proporsi delay + analisis arrival delay yang dipisahkan."""
import json
import logging

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from . import config  # noqa: E402

log = logging.getLogger(__name__)


def _bar(rate: pd.Series, title: str, xlabel: str, path, top: int | None = None) -> None:
    s = rate.sort_values(ascending=False)
    if top:
        s = s.head(top)
    ax = s.plot(kind="bar", figsize=(10, 4), color="#2563eb")
    ax.set_title(title)
    ax.set_xlabel(xlabel)
    ax.set_ylabel("proporsi dep_del15")
    ax.grid(axis="y", alpha=0.3)
    plt.tight_layout()
    plt.savefig(path, dpi=110)
    plt.close()


def _delay_rates(df: pd.DataFrame) -> dict:
    d = df.copy()
    d["scheduled_hour"] = d["scheduled_departure"].str.slice(0, 2).astype(int)
    d["route"] = d["origin_airport"] + "-" + d["destination_airport"]

    summary = {"overall_delay_rate": round(float(d[config.TARGET].mean()), 4), "rows": int(len(d))}
    dims = [
        ("airline", "maskapai", None),
        ("route", "rute (origin-destination)", 15),
        ("day_of_week", "hari (ISO)", None),
        ("scheduled_hour", "jam jadwal", None),
        ("month", "bulan", None),
        ("origin_airport", "bandara asal", 15),
        ("destination_airport", "bandara tujuan", 15),
    ]
    for col, label, top in dims:
        rate = d.groupby(col)[config.TARGET].mean().sort_values(ascending=False)
        _bar(rate, f"Proporsi delay per {label}", label, config.EDA_DIR / f"by_{col}.png", top)
        rate.to_csv(config.EDA_DIR / f"by_{col}.csv", header=["delay_rate"])
        summary[f"by_{col}_top5"] = {str(k): round(float(v), 4) for k, v in rate.head(5).items()}
    return summary


def _arrival_analysis() -> dict:
    """Analisis arrival delay TERPISAH dari keberangkatan.

    DEPARTURE_DELAY dan ARRIVAL_DELAY berbeda: penerbangan bisa berangkat +2 menit
    namun tiba +24 menit (delay bertambah di udara). Karena itu target kita adalah
    delay KEBERANGKATAN, dan arrival delay hanya dibahas di sini.
    """
    if not config.RAW_FLIGHTS.exists():
        log.warning("Data mentah %s tidak ada; lewati analisis arrival delay", config.RAW_FLIGHTS)
        return {"skipped": True}

    raw = pd.read_csv(
        config.RAW_FLIGHTS,
        usecols=["DEPARTURE_DELAY", "ARRIVAL_DELAY", "CANCELLED", "DIVERTED"],
    )
    raw = raw[(raw.CANCELLED == 0) & (raw.DIVERTED == 0)].dropna(
        subset=["DEPARTURE_DELAY", "ARRIVAL_DELAY"]
    )
    dep, arr = raw.DEPARTURE_DELAY, raw.ARRIVAL_DELAY

    res = {
        "rows": int(len(raw)),
        "mean_departure_delay": round(float(dep.mean()), 2),
        "mean_arrival_delay": round(float(arr.mean()), 2),
        "share_dep_on_time_arr_late": round(float(((dep < 15) & (arr >= 15)).mean()), 4),
        "share_arr_later_than_dep": round(float((arr > dep).mean()), 4),
    }
    example = raw[(dep == 2) & (arr >= 15)]
    if len(example):
        row = example.iloc[(example.ARRIVAL_DELAY - 24).abs().argmin()]
        res["example"] = {
            "note": "berangkat sedikit telat tetapi tiba jauh lebih telat",
            "departure_delay": int(row.DEPARTURE_DELAY),
            "arrival_delay": int(row.ARRIVAL_DELAY),
        }
    return res


def _write_features_doc() -> None:
    lines = ["# Fitur model", "", "## Fitur tersedia sebelum keberangkatan (dipakai)", ""]
    lines += [f"- `{f}`" for f in config.FEATURES]
    lines += ["", "## Fitur terlarang (kebocoran / tidak diketahui sebelum terbang)", ""]
    lines += [f"- `{k}` — {v}" for k, v in config.FORBIDDEN.items()]
    (config.REPORTS / "features.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def run(df_clean: pd.DataFrame) -> dict:
    config.EDA_DIR.mkdir(parents=True, exist_ok=True)
    summary = _delay_rates(df_clean)
    summary["arrival_delay_analysis"] = _arrival_analysis()
    _write_features_doc()
    (config.EDA_DIR / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    log.info("EDA tersimpan di %s", config.EDA_DIR)
    return summary
