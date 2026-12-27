"""Export a consistent read-only snapshot for the ML team."""
import gzip
import os
from pathlib import Path

import psycopg2


def main():
    dest = Path("reports/flights_clean.csv.gz")
    tmp = dest.with_suffix(".part")
    with psycopg2.connect(user="gatewise_reader", password=os.environ["APP_PASSWORD"]) as db:
        db.set_session(readonly=True, isolation_level="REPEATABLE READ")
        with db.cursor() as cur:
            cur.execute("SELECT count(*), sum(dep_del15) FROM flights_clean")
            rows, positives = cur.fetchone()
            if not rows:
                raise ValueError("flights_clean kosong")
            with gzip.open(tmp, "wb", compresslevel=3) as f:
                cur.copy_expert("COPY flights_clean TO STDOUT WITH CSV HEADER", f)
    tmp.replace(dest)
    print(dest, rows, "rows,", positives, "positive labels")


if __name__ == "__main__":
    main()
