"""Embedding dan pencarian chunk di Qdrant."""

from functools import lru_cache

from fastembed import TextEmbedding
from qdrant_client import QdrantClient, models

from . import config


@lru_cache(maxsize=1)
def embedder() -> TextEmbedding:
    return TextEmbedding(config.EMBED_MODEL)


@lru_cache(maxsize=1)
def client() -> QdrantClient:
    return QdrantClient(url=config.QDRANT_URL, timeout=10)


def _search(vector: list[float], kind: str, limit: int) -> list[dict]:
    hits = client().query_points(
        config.COLLECTION,
        query=vector,
        query_filter=models.Filter(
            must=[models.FieldCondition(key="kind", match=models.MatchValue(value=kind))]
        ),
        limit=limit,
        score_threshold=config.MIN_SCORE,
        with_payload=["text", "title", "section", "url"],
    )
    return [{**hit.payload, "score": round(hit.score, 4)} for hit in hits.points]


def retrieve(query: str) -> list[dict]:
    """Chunk {text, title, section, url, score} di atas ambang, skor tertinggi dulu."""
    vector = next(iter(embedder().query_embed([query]))).tolist()
    chunks = [chunk for kind, k in config.TOP_K.items() for chunk in _search(vector, kind, k)]
    return sorted(chunks, key=lambda chunk: chunk["score"], reverse=True)
