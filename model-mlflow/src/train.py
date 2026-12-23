"""Melatih kandidat model, evaluasi waktu, eksperimen MLflow, dan registrasi best model."""
import logging
import time

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt  # noqa: E402
import mlflow  # noqa: E402
import mlflow.sklearn  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from mlflow.models import infer_signature  # noqa: E402
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import (  # noqa: E402
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)

from . import config, db, features, registry  # noqa: E402

log = logging.getLogger("train")

CANDIDATES = ["logistic_regression", "random_forest", "hist_gradient_boosting"]


def build(name: str):
    """Bangun pipeline (preprocessing + estimator) untuk tiap kandidat."""
    if name == "logistic_regression":
        est = LogisticRegression(class_weight="balanced", max_iter=300, solver="liblinear")
        return features.build_pipeline("linear", est)
    if name == "random_forest":
        est = RandomForestClassifier(
            n_estimators=200,
            min_samples_leaf=20,
            n_jobs=-1,
            class_weight="balanced_subsample",
            random_state=config.RANDOM_STATE,
        )
        return features.build_pipeline("tree", est)
    if name == "hist_gradient_boosting":
        est = HistGradientBoostingClassifier(
            max_iter=400,
            learning_rate=0.08,
            early_stopping=True,
            validation_fraction=0.1,
            random_state=config.RANDOM_STATE,
        )
        return features.build_pipeline("tree", est)
    raise ValueError(f"Model tidak dikenal: {name}")


def balanced_weights(y: np.ndarray) -> np.ndarray:
    """Bobot sampel untuk menangani kelas tidak seimbang (dipakai HGB)."""
    y = np.asarray(y)
    pos = y.sum()
    neg = len(y) - pos
    return np.where(y == 1, len(y) / (2.0 * pos), len(y) / (2.0 * neg))


def threshold_scan(y: np.ndarray, proba: np.ndarray) -> tuple[float, float]:
    """Pilih ambang di data validasi yang memaksimalkan F1."""
    grid = np.round(np.arange(0.05, 0.951, 0.01), 2)
    f1 = [f1_score(y, (proba >= t).astype(int), zero_division=0) for t in grid]
    best = int(np.argmax(f1))
    return float(grid[best]), float(f1[best])


def evaluate(y: np.ndarray, proba: np.ndarray, threshold: float) -> tuple[dict, list]:
    yhat = (proba >= threshold).astype(int)
    metrics = {
        "roc_auc": float(roc_auc_score(y, proba)),
        "pr_auc": float(average_precision_score(y, proba)),
        "f1": float(f1_score(y, yhat, zero_division=0)),
        "precision": float(precision_score(y, yhat, zero_division=0)),
        "recall": float(recall_score(y, yhat, zero_division=0)),
        "brier": float(brier_score_loss(y, proba)),
    }
    return metrics, confusion_matrix(y, yhat).tolist()


def _plot_diagnostics(y, proba, name, run_id) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(11, 4))
    fpr, tpr, _ = roc_curve(y, proba)
    axes[0].plot(fpr, tpr, color="#2563eb")
    axes[0].plot([0, 1], [0, 1], "--", color="#9ca3af")
    axes[0].set_title(f"ROC — {name}")
    axes[0].set_xlabel("FPR")
    axes[0].set_ylabel("TPR")
    prec, rec, _ = precision_recall_curve(y, proba)
    axes[1].plot(rec, prec, color="#16a34a")
    axes[1].set_title(f"PR — {name}")
    axes[1].set_xlabel("Recall")
    axes[1].set_ylabel("Precision")
    plt.tight_layout()
    path = config.REPORTS / f"diagnostics_{name}.png"
    plt.savefig(path, dpi=110)
    plt.close()
    mlflow.log_artifact(str(path), artifact_path="diagnostics")


def _comparison_plot(results: dict, path) -> None:
    names = list(results)
    keys = ["roc_auc", "pr_auc", "f1", "brier"]
    x = np.arange(len(keys))
    width = 0.8 / len(names)
    fig, ax = plt.subplots(figsize=(10, 4.5))
    for i, name in enumerate(names):
        vals = [results[name]["valid"][k] for k in keys]
        ax.bar(x + i * width, vals, width, label=name)
    ax.set_xticks(x + width * (len(names) - 1) / 2)
    ax.set_xticklabels(keys)
    ax.set_ylabel("nilai metrik (validasi)")
    ax.set_title("Perbandingan run di data validasi (November 2015)")
    ax.legend()
    ax.grid(axis="y", alpha=0.3)
    plt.tight_layout()
    plt.savefig(path, dpi=110)
    plt.close()


def _write_report(results: dict, best: str, test_metrics: dict, threshold: float) -> None:
    config.REPORTS.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Perbandingan run",
        "",
        "Data validasi = November 2015. Ambang dipilih untuk memaksimalkan F1 di validasi.",
        "",
        "| model | ROC-AUC | PR-AUC | F1 | Precision | Recall | Brier | threshold |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for name, r in results.items():
        m = r["valid"]
        lines.append(
            f"| {name} | {m['roc_auc']:.4f} | {m['pr_auc']:.4f} | {m['f1']:.4f} | "
            f"{m['precision']:.4f} | {m['recall']:.4f} | {m['brier']:.4f} | {r['threshold']:.2f} |"
        )
    lines += [
        "",
        f"**Champion (PR-AUC tertinggi): `{best}`**, threshold = {threshold:.2f}",
        "",
        "## Evaluasi test (Desember 2015)",
        "",
        "| metric | nilai |",
        "|---|---|",
    ]
    lines += [f"| {k} | {v:.4f} |" for k, v in test_metrics.items()]
    (config.REPORTS / "runs_comparison.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    _comparison_plot(results, config.REPORTS / "runs_comparison.png")


def main(df: pd.DataFrame | None = None) -> dict:
    mlflow.set_tracking_uri(config.TRACKING_URI)
    mlflow.set_experiment(config.EXPERIMENT)

    if df is None:
        df = db.load_flights_clean()
    data = features.add_features(df)
    data["flight_date"] = pd.to_datetime(data["flight_date"])

    fit_end = pd.Timestamp(config.FIT_END)
    valid_end = pd.Timestamp(config.VALID_END)
    fit = data[data.flight_date < fit_end]
    valid = data[(data.flight_date >= fit_end) & (data.flight_date < valid_end)]
    test = data[data.flight_date >= valid_end]
    log.info("Split waktu -> fit=%d valid=%d test=%d", len(fit), len(valid), len(test))

    if config.TRAIN_MAX_ROWS and len(fit) > config.TRAIN_MAX_ROWS:
        fit = fit.sample(config.TRAIN_MAX_ROWS, random_state=config.RANDOM_STATE)
        log.info("fit disubsample ke %d baris untuk efisiensi", len(fit))

    x_fit, y_fit = fit[config.FEATURES], fit[config.TARGET].astype(int).to_numpy()
    x_val, y_val = valid[config.FEATURES], valid[config.TARGET].astype(int).to_numpy()
    x_test, y_test = test[config.FEATURES], test[config.TARGET].astype(int).to_numpy()

    results: dict = {}
    for name in CANDIDATES:
        with mlflow.start_run(run_name=name) as run:
            pipe = build(name)
            fit_kwargs = {}
            if name == "hist_gradient_boosting":
                fit_kwargs["clf__sample_weight"] = balanced_weights(y_fit)

            t0 = time.time()
            pipe.fit(x_fit, y_fit, **fit_kwargs)
            train_seconds = round(time.time() - t0, 1)

            proba_val = pipe.predict_proba(x_val)[:, 1]
            threshold, _ = threshold_scan(y_val, proba_val)
            metrics, cm = evaluate(y_val, proba_val, threshold)

            mlflow.log_params(
                {
                    **pipe.named_steps["clf"].get_params(),
                    "decision_threshold": threshold,
                    "train_rows": len(fit),
                    "train_seconds": train_seconds,
                }
            )
            mlflow.log_metrics(metrics)
            mlflow.set_tags({"model_family": name, "stage": "candidate"})

            signature = infer_signature(x_fit.head(100), pipe.predict_proba(x_fit.head(100))[:, 1])
            mlflow.sklearn.log_model(
                pipe, artifact_path="model", signature=signature, input_example=x_fit.head(5)
            )
            _plot_diagnostics(y_val, proba_val, name, run.info.run_id)

            results[name] = {
                "run_id": run.info.run_id,
                "threshold": threshold,
                "valid": metrics,
                "confusion": cm,
                "pipe": pipe,
            }
            log.info(
                "%s: PR-AUC=%.4f ROC-AUC=%.4f F1=%.4f thr=%.2f (%.0fs)",
                name, metrics["pr_auc"], metrics["roc_auc"], metrics["f1"], threshold, train_seconds,
            )

    best = max(results, key=lambda k: results[k]["valid"]["pr_auc"])
    threshold = results[best]["threshold"]
    best_run_id = results[best]["run_id"]
    model_uri = f"runs:/{best_run_id}/model"

    proba_test = results[best]["pipe"].predict_proba(x_test)[:, 1]
    test_metrics, cm_test = evaluate(y_test, proba_test, threshold)

    with mlflow.start_run(run_id=best_run_id):
        mlflow.log_metrics({f"test_{k}": v for k, v in test_metrics.items()})
        mlflow.set_tag("stage", "champion")
        mlflow.log_dict(
            {"model_name": config.MODEL_NAME, "threshold": threshold,
             "confusion_matrix": cm_test, "test_metrics": test_metrics},
            "champion_summary.json",
        )

    version = registry.set_champion(model_uri, threshold)
    _write_report(results, best, test_metrics, threshold)

    log.info("Champion=%s (versi %s), threshold=%.2f", best, version, threshold)
    log.info("Metrik test: %s", test_metrics)
    return {"champion": best, "version": version, "threshold": threshold,
            "valid": {k: v["valid"] for k, v in results.items()}, "test": test_metrics}
