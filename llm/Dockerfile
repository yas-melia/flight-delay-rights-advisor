FROM python:3.11-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 FASTEMBED_CACHE_PATH=/models
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# Model embedding ikut di image, jadi ingest tidak perlu mengunduh saat berjalan.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5')"
COPY . llm
CMD ["python", "-m", "llm.ingest"]
