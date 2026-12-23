import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import run


def fixture():
    base = [2015, 1, 1, 4, "AA", 7, "JFK", "SEA", 5, 15, 2400, 0, 0]
    rows = [base, base]
    for index, value in [(6, "14747"), (8, 2360), (11, 1), (12, 1), (9, None)]:
        row = base.copy()
        row[index] = value
        rows.append(row)
    rows.append([*base[:5], 8, *base[6:9], 14, *base[10:]])
    return pd.DataFrame(rows, columns=run.INPUT)


class TestPipeline(unittest.TestCase):
    def test_clean(self):
        df = fixture()
        df.columns = df.columns.str.lower()
        out = run.clean(df, pd.DataFrame({"IATA_CODE": ["JFK", "SEA"]}),
                        pd.DataFrame({"IATA_CODE": ["AA"]}), run.Counter())
        self.assertEqual(sorted(out.dep_del15), [0, 1, 1])
        self.assertEqual(set(out.scheduled_departure), {"00:05"})
        self.assertNotIn("departure_delay", out)

    @unittest.skipUnless(os.getenv("PGDATABASE") == "pipeline_test", "DB test khusus")
    def test_repeat(self):
        import psycopg2
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            fixture().to_csv(root/"flights.csv", index=False)
            (root/"airports.csv").write_text("IATA_CODE\nJFK\nSEA\n")
            (root/"airlines.csv").write_text("IATA_CODE\nAA\n")
            counts = {"airports.csv": 2, "airlines.csv": 1, "flights.csv": 8}
            with patch.dict(run.COUNTS, counts), patch.multiple(run, RAW=root, REPORT=root):
                for _ in range(2):
                    run.main()
                    with psycopg2.connect(user="gatewise_reader", password=os.environ["APP_PASSWORD"]) as db:
                        with db.cursor() as cur:
                            cur.execute("SELECT count(*), sum(dep_del15) FROM flights_clean")
                            self.assertEqual(cur.fetchone(), (2, 1))
                            cur.execute("SELECT has_table_privilege('flights_clean','INSERT,UPDATE,DELETE')")
                            self.assertFalse(cur.fetchone()[0])
