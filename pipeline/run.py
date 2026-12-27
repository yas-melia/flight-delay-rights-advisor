import io
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from source import COUNTS, URL, prepare

RAW = Path(os.getenv("RAW_DIR", "data"))
REPORT = Path("reports")
INPUT = """YEAR MONTH DAY DAY_OF_WEEK AIRLINE FLIGHT_NUMBER ORIGIN_AIRPORT
DESTINATION_AIRPORT SCHEDULED_DEPARTURE DEPARTURE_DELAY DISTANCE CANCELLED DIVERTED""".split()
OUTPUT = """flight_date month day_of_week scheduled_departure airline origin_airport
destination_airport distance dep_del15 flight_number""".split()
KEY = [OUTPUT[i] for i in (0, 4, 9, 5, 6, 3)]


def clean(df, airports, airlines, stats):
    def keep(mask, reason):
        stats[reason] += int((~mask).sum())
        return df.loc[mask].copy()

    df = keep(df.cancelled.eq(0), "cancelled_or_invalid")
    df = keep(df.diverted.eq(0), "diverted_or_invalid")
    df = keep(df.notna().all(axis=1), "null")
    for col, ref in [("airline", airlines), ("origin_airport", airports),
                     ("destination_airport", airports)]:
        before = len(df)
        df = df.merge(ref.rename(columns={"IATA_CODE": col}), on=col, validate="m:1")
        stats["unknown_" + col] += before - len(df)
    df["flight_date"] = pd.to_datetime(df[["year", "month", "day"]], errors="coerce")
    h = df.scheduled_departure
    df = keep((df.flight_date.dt.dayofweek + 1 == df.day_of_week)
              & h.between(0, 2359) & (h % 100 < 60)
              & (df.distance > 0) & (df.flight_number > 0), "invalid")
    hhmm = df.scheduled_departure.astype(str).str.zfill(4)
    df["scheduled_departure"] = hhmm.str[:2] + ":" + hhmm.str[2:]
    df["dep_del15"] = (df.departure_delay >= 15).astype("int64")
    return df[OUTPUT]


def main():
    preview = "--preview" in sys.argv
    start = pd.Period(os.getenv("START_MONTH", "2015-01"), "M")
    end = pd.Period(os.getenv("END_MONTH", "2015-12"), "M")
    if start > end or start.year != 2015 or end.year != 2015:
        raise ValueError("Periode harus dalam 2015")
    files = prepare(RAW)
    REPORT.mkdir(exist_ok=True)
    refs = []
    for name, pattern in [("airports.csv", "[A-Z]{3}"), ("airlines.csv", "[A-Z0-9]{2}")]:
        ref = pd.read_csv(RAW/name, usecols=["IATA_CODE"])
        if not ref.IATA_CODE.str.fullmatch(pattern, na=False).all() or not ref.IATA_CODE.is_unique:
            raise ValueError(name)
        files[name]["rows"] = len(ref)
        refs.append(ref)
    stats, months, samples = Counter(), Counter(), []
    if not preview:
        import pandera.pandas as pa
        import psycopg2
        schema = pa.DataFrameSchema({
            "flight_date": pa.Column("datetime64[ns]"),
            "month": pa.Column(int, pa.Check.in_range(1, 12)),
            "day_of_week": pa.Column(int, pa.Check.in_range(1, 7)),
            "scheduled_departure": pa.Column(str, pa.Check.str_matches("^([01][0-9]|2[0-3]):[0-5][0-9]$")),
            "origin_airport": pa.Column(str, pa.Check.isin(refs[0].IATA_CODE.tolist())),
            "destination_airport": pa.Column(str, pa.Check.isin(refs[0].IATA_CODE.tolist())),
            "airline": pa.Column(str, pa.Check.isin(refs[1].IATA_CODE.tolist())),
            "distance": pa.Column(int, pa.Check.gt(0)),
            "dep_del15": pa.Column(int, pa.Check.isin([0, 1])),
            "flight_number": pa.Column(int, pa.Check.gt(0)),
        }, strict=True)
        db = psycopg2.connect("")
        cur = db.cursor()
        cur.execute(Path(__file__).with_name("schema.sql").read_text())
    for chunk in pd.read_csv(RAW/"flights.csv", usecols=INPUT, chunksize=200000,
                             dtype={"ORIGIN_AIRPORT": str, "DESTINATION_AIRPORT": str}):
        chunk.columns = chunk.columns.str.lower()
        stats["raw"] += len(chunk)
        part = chunk.loc[chunk.month.between(start.month, end.month) & chunk.year.eq(2015)]
        stats["selected"] += len(part)
        if part.empty:
            continue
        out = clean(part, *refs, stats)
        print("raw", stats["raw"], "valid in batch", len(out))
        if out.empty:
            continue
        months.update(out.month.value_counts().to_dict())
        stats["valid"] += len(out)
        samples.append(out.sample(min(2000, len(out)), random_state=42))
        if not preview:
            schema.validate(out)
            buf = io.StringIO()
            out.to_csv(buf, index=False, header=False)
            buf.seek(0)
            cur.copy_expert("COPY stage FROM STDIN CSV", buf)
    files["flights.csv"]["rows"] = stats["raw"]
    for name, expected in COUNTS.items():
        if files[name]["rows"] != expected:
            raise ValueError("Jumlah baris berbeda: " + name)
    print(stats, months)
    if not samples:
        raise ValueError("Tidak ada data valid. Periksa kode IATA dan periode.")
    sample = pd.concat(samples).drop_duplicates(KEY)
    sample = sample.sample(min(len(sample), 1000), random_state=42)
    if not preview:
        cur.execute("DELETE FROM flights_clean WHERE flight_date >= %s AND flight_date < %s",
                    (start.start_time.date(), (end+1).start_time.date()))
        cur.execute("INSERT INTO flights_clean SELECT DISTINCT * FROM stage")
        stats["loaded"] = cur.rowcount
        stats["duplicates"] = stats["valid"] - stats["loaded"]
        cur.execute("SELECT count(*) FROM flights_clean")
        stats["table_total"] = cur.fetchone()[0]
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname='gatewise_reader'")
        if not cur.fetchone():
            cur.execute("CREATE ROLE gatewise_reader LOGIN")
        cur.execute("ALTER ROLE gatewise_reader PASSWORD %s", (os.environ["APP_PASSWORD"],))
        cur.execute("GRANT USAGE ON SCHEMA public TO gatewise_reader")
        cur.execute("GRANT SELECT ON flights_clean TO gatewise_reader")
        db.commit()
        db.close()
    sample.to_csv(REPORT/"sample_1000.csv", index=False)
    report = dict(utc=datetime.now(timezone.utc).isoformat(), url=URL, files=files,
                  period=[str(start), str(end)], preview=preview, counts=stats,
                  valid_before_dedup_by_month=months)
    print(json.dumps(report))
    path = REPORT/("preview.json" if preview else "manifest.json")
    path.write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
