export interface ApiErrorBody {
  error_code: string;
  message: string;
}

export interface PredictRequest {
  airline: string;
  origin_airport: string;
  destination_airport: string;
  flight_date: string;
  scheduled_departure: string;
}

export interface PredictResponse {
  probability: number;
  label: number;
  model_version: string;
}

export interface SourceItem {
  number: number;
  title: string;
  section: string;
  url: string;
  text: string;
  score?: number | null;
}

export interface ToolTraceItem {
  step: number;
  tool: string;
  arguments: Record<string, unknown>;
  status: string;
  result?: unknown;
  latency_ms: number;
}

export interface ChatResponse {
  answer: string;
  sources: SourceItem[];
  prediction: PredictResponse | null;
  tool_trace: ToolTraceItem[];
}

export interface DepartureItem {
  flight_code: string;
  airline: string;
  airline_name: string;
  origin_airport: string;
  destination_airport: string;
  flight_date: string;
  scheduled_departure: string;
  gate: string;
  probability: number;
  label: number;
  risk_level: "low" | "moderate" | "high" | string;
  model_version: string;
}

export interface DeparturesResponse {
  departures: DepartureItem[];
  source: string;
  total_flights?: number | null;
  total_routes?: number | null;
}

export interface ServiceCheck {
  status: string;
  detail?: string | null;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  checks: Record<string, ServiceCheck>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceItem[];
  prediction?: PredictResponse | null;
  tool_trace?: ToolTraceItem[];
  timestamp: string;
}
