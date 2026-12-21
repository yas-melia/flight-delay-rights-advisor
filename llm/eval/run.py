"""Ukur recall@4 dan ketepatan pemilihan tool pada golden set.

python -m llm.eval.run --retrieval-only   # tanpa API key
python -m llm.eval.run                    # memanggil LLM lewat OpenRouter
python -m llm.eval.run --rpm 18           # akun OpenRouter baru dibatasi 20 per menit
"""

import argparse
import json
import math
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

from .. import config
from ..chat import Assistant, ChatError, call_openrouter
from ..retrieval import retrieve

HERE = Path(__file__).parent


class PacedLLM:
    """Jaga jarak antar request agar tidak melewati batas request per menit akun."""

    def __init__(self, rpm: int):
        self._gap = 60 / rpm if rpm else 0
        self._lock = threading.Lock()
        self._next = 0.0
        self._local = threading.local()

    def __call__(self, messages: list[dict], allow_tools: bool) -> dict:
        with self._lock:
            now = time.monotonic()
            wait = max(0.0, self._next - now)
            self._next = now + wait + self._gap
        time.sleep(wait)
        self._local.waited = getattr(self._local, "waited", 0.0) + wait
        return call_openrouter(messages, allow_tools)

    def take_waited(self) -> float:
        waited = getattr(self._local, "waited", 0.0)
        self._local.waited = 0.0
        return waited


def load_golden() -> list[dict]:
    lines = (HERE / "golden.jsonl").read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in lines if line.strip()]


def matches(expected: str, section: str) -> bool:
    """`A|B` berarti salah satu cukup; laporan yang terbagi memakai awalan heading."""
    return section.startswith(tuple(expected.split("|")))


def recall(expected: list[str], found: list[str]) -> float:
    return sum(any(matches(e, f) for f in found) for e in expected) / len(expected)


def reciprocal_rank(expected: list[str], found: list[str]) -> float:
    ranks = [n for n, f in enumerate(found, 1) if any(matches(e, f) for e in expected)]
    return 1 / ranks[0] if ranks else 0.0


NOT_FOUND = re.compile(
    r"tidak (?:\w+ ){0,3}(?:menemukan|menyebutkan|mencakup|memuat|membahas|mengatur|"
    r"tersedia|diatur)"
    r"|tidak (?:ada|punya|memiliki) |(?:not|n't) (?:find|cover)",
    re.IGNORECASE,
)


def mean(values: list) -> float | None:
    return round(sum(values) / len(values), 3) if values else None


def evaluate_retrieval(golden: list[dict]) -> dict:
    rows = []
    for case in golden:
        if "sections" in case:
            found = [chunk["section"] for chunk in retrieve(case["query_en"])]
            rows.append(
                {
                    "id": case["id"],
                    "recall": recall(case["sections"], found),
                    "rr": reciprocal_rank(case["sections"], found),
                    "found": found,
                }
            )
    return {
        "cases": len(rows),
        "hit_rate": mean([row["rr"] > 0 for row in rows]),
        "recall_at_4": mean([row["recall"] for row in rows]),
        "mrr": mean([row["rr"] for row in rows]),
        "misses": [row for row in rows if row["recall"] < 1],
    }


def evaluate_case(case: dict, llm: PacedLLM) -> dict:
    assistant = Assistant(llm)
    llm.take_waited()
    result, trace, seconds = None, [], []
    try:
        for message in case["messages"]:
            started = time.perf_counter()
            result = assistant.chat(case["id"], message)
            seconds.append(round(time.perf_counter() - started - llm.take_waited(), 1))
            trace += result["tool_trace"]
    except ChatError as error:
        return {"id": case["id"], "error": error.error_code}

    used = {step["tool"] for step in trace}
    row = {
        "id": case["id"],
        "expected_tools": case["tools"],
        "used_tools": sorted(used),
        "tool_correct": used == set(case["tools"]),
        "answer": result["answer"],
        "sources": [source["section"] for source in result["sources"]],
        "tool_trace": trace,
        "seconds": seconds,
    }
    if "args" in case:
        row["args_correct"] = any(
            s["tool"] == "predict_delay" and s["status"] == "ok" and s["arguments"] == case["args"]
            for s in trace
        )
    if case.get("must_ask"):
        answer = result["answer"].lower()
        row["asked"] = all(re.search(detail, answer) for detail in case["must_ask"])
    if "sections" in case:
        # Recall memakai query yang benar-benar ditulis LLM (panggilan retrieve pertama).
        searches = [
            [hit["section"] for hit in step["result"]]
            for step in trace
            if step["tool"] == "retrieve" and step["status"] == "ok"
        ] or [[]]
        row["recall"] = recall(case["sections"], searches[0])
        row["hit"] = row["recall"] > 0
        row["rr"] = reciprocal_rank(case["sections"], searches[0])
        row["recall_all"] = recall(case["sections"], sum(searches, []))
        row["has_source"] = bool(row["sources"])
        row["citation_correct"] = recall(case["sections"], row["sources"]) > 0
    if case.get("not_found"):
        row["not_found_correct"] = bool(NOT_FOUND.search(result["answer"]))
    if "must_mention" in case:
        row["key_fact"] = bool(re.search(case["must_mention"], result["answer"], re.IGNORECASE))
    return row


def evaluate_llm(golden: list[dict], rpm: int) -> dict:
    llm = PacedLLM(rpm)
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(lambda case: evaluate_case(case, llm), golden))
    done = [row for row in rows if "error" not in row]

    seconds = sorted(value for row in done for value in row["seconds"])

    def rate(key: str) -> float | None:
        return mean([row[key] for row in done if key in row])

    return {
        "model": config.OPENROUTER_MODEL,
        "cases": len(rows),
        "errors": len(rows) - len(done),
        "tool_accuracy": rate("tool_correct"),
        "args_accuracy": rate("args_correct"),
        "asked_when_incomplete": rate("asked"),
        "hit_rate_llm_query": rate("hit"),
        "recall_at_4_llm_query": rate("recall"),
        "mrr_llm_query": rate("rr"),
        "recall_all_calls": rate("recall_all"),
        "answers_with_source": rate("has_source"),
        "citation_correct": rate("citation_correct"),
        "not_found_correct": rate("not_found_correct"),
        "key_fact_stated": rate("key_fact"),
        "latency_p95_seconds": seconds[math.ceil(0.95 * len(seconds)) - 1] if seconds else None,
        "rows": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--retrieval-only", action="store_true")
    parser.add_argument("--rpm", type=int, default=0, help="batas request per menit, 0 = bebas")
    options = parser.parse_args()

    golden = load_golden()
    report = {
        "at": datetime.now(UTC).isoformat(timespec="seconds"),
        "embedding": config.EMBED_MODEL,
        "min_score": config.MIN_SCORE,
        "retrieval": evaluate_retrieval(golden),
    }
    if not options.retrieval_only:
        if not config.OPENROUTER_API_KEY:
            parser.error("OPENROUTER_API_KEY belum diisi; pakai --retrieval-only")
        report["llm"] = evaluate_llm(golden, options.rpm)

    results = HERE / "results"
    results.mkdir(exist_ok=True)
    model = config.OPENROUTER_MODEL.split("/")[-1]
    name = "retrieval.json" if options.retrieval_only else f"full-{model}.json"
    text = json.dumps(report, ensure_ascii=False, indent=2)
    (results / name).write_text(text + "\n", encoding="utf-8")

    for row in report.get("llm", {}).pop("rows", []):
        if "error" in row or not row["tool_correct"]:
            print("GAGAL", row["id"], row.get("error") or row["used_tools"])
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
