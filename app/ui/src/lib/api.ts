import type {
  ApiErrorBody,
  ChatResponse,
  DeparturesResponse,
  HealthResponse,
  PredictRequest,
  PredictResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export class GatewiseApiError extends Error {
  errorCode: string;
  status: number;

  constructor(status: number, errorCode: string, message: string) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errBody = data as Partial<ApiErrorBody> | null;
    throw new GatewiseApiError(
      res.status,
      errBody?.error_code || `HTTP_${res.status}`,
      errBody?.message || `Permintaan gagal (HTTP ${res.status})`,
    );
  }

  return data as T;
}

export async function postPredict(payload: PredictRequest): Promise<PredictResponse> {
  return requestJson<PredictResponse>("/predict", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function postChat(sessionId: string, message: string): Promise<ChatResponse> {
  return requestJson<ChatResponse>("/chat", {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId, message }),
  });
}

export async function fetchDepartures(
  origin?: string,
  limit = 10,
  month = 2,
): Promise<DeparturesResponse> {
  const params = new URLSearchParams();
  if (origin) params.set("origin", origin);
  params.set("limit", String(limit));
  params.set("month", String(month));
  return requestJson<DeparturesResponse>(`/departures?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health", {
    method: "GET",
    cache: "no-store",
  });
}
