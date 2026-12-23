"""Job ingest: PDF -> chunk -> embedding -> Qdrant. Aman dijalankan berulang."""

import uuid

from qdrant_client import QdrantClient, models

from . import config
from .corpus import load_chunks
from .retrieval import client, embedder


def ingest(qdrant: QdrantClient) -> int:
    chunks = load_chunks()
    vectors = embedder().embed([chunk.embedding_text for chunk in chunks])
    points = [
        models.PointStruct(
            id=str(uuid.uuid5(uuid.NAMESPACE_URL, chunk.id)),
            vector=vector.tolist(),
            payload={
                "text": chunk.text,
                "title": chunk.title,
                "section": chunk.section,
                "url": chunk.url,
                "kind": chunk.kind,
            },
        )
        for chunk, vector in zip(chunks, vectors, strict=True)
    ]
    if not qdrant.collection_exists(config.COLLECTION):
        qdrant.create_collection(
            config.COLLECTION,
            vectors_config=models.VectorParams(
                size=config.EMBED_DIM, distance=models.Distance.COSINE
            ),
        )
    qdrant.upsert(config.COLLECTION, points, wait=True)
    # Buang chunk lama yang sudah tidak ada di korpus.
    stale = models.Filter(must_not=[models.HasIdCondition(has_id=[p.id for p in points])])
    qdrant.delete(config.COLLECTION, models.FilterSelector(filter=stale), wait=True)

    stored = qdrant.count(config.COLLECTION).count
    if stored != len(points):
        raise RuntimeError(f"Qdrant berisi {stored} chunk, seharusnya {len(points)}")
    return stored


if __name__ == "__main__":
    print(f"Ingest selesai: {ingest(client())} chunk di koleksi {config.COLLECTION}")
