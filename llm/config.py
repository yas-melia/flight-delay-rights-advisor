import os

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL") or "anthropic/claude-sonnet-5.5"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

QDRANT_URL = os.getenv("QDRANT_URL") or "http://localhost:6333"
COLLECTION = "passenger_rights"
EMBED_MODEL = "BAAI/bge-small-en-v1.5"  # 384 dimensi
EMBED_DIM = 384
# Tiap jenis dokumen dicari terpisah agar aturan AS, aturan UE, dan laporan tidak saling geser.
TOP_K = {"regulation": 4, "us_rights": 4, "report": 1}
# Query sah terendah 0.63, topik asing di bawah 0.55. Topik penerbangan lain (bagasi, visa)
# bisa mencapai 0.72, jadi relevansinya tetap dinilai LLM.
MIN_SCORE = float(os.getenv("MIN_SCORE") or 0.60)

# Kosong berarti memakai stub, sampai layanan /predict dari Orang 2 tersedia.
PREDICT_URL = os.getenv("PREDICT_URL", "")

MAX_TOOL_CALLS = 4
MAX_MESSAGE_CHARS = 2000
MAX_HISTORY_MESSAGES = 12
MAX_SESSIONS = 1000
TRACE_LOG = os.getenv("TRACE_LOG") or "logs/tool_trace.jsonl"
