"""Entry point: tunggu MLflow, jalankan EDA, lalu training.

Dipakai sebagai service `ml-train` di compose. Dengan `--if-missing`, training
otomatis dilewati bila model champion sudah ada di registry.
"""
import argparse
import logging
import time
import urllib.request

from . import config, db, eda, registry, train

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("run_training")


def wait_for_mlflow(timeout: int = 180) -> None:
    url = config.TRACKING_URI.rstrip("/") + "/health"
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                if response.status == 200:
                    log.info("MLflow siap: %s", url)
                    return
        except Exception:  # noqa: BLE001
            time.sleep(2)
    raise RuntimeError(f"MLflow tidak siap setelah {timeout}s: {url}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--if-missing", action="store_true",
                        help="lewati training bila champion sudah ada di registry")
    parser.add_argument("--skip-eda", action="store_true", help="lewati EDA")
    args = parser.parse_args()

    wait_for_mlflow()

    if args.if_missing and registry.champion_exists():
        log.info("Champion sudah ada di registry; training dilewati.")
        return

    data = db.load_flights_clean()
    if not args.skip_eda:
        try:
            eda.run(data)
        except Exception as exc:  # noqa: BLE001
            log.warning("EDA dilewati karena error: %s", exc)

    train.main(data)


if __name__ == "__main__":
    main()
