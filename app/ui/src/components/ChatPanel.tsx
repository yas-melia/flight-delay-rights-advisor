"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Send,
  User,
  Wrench,
} from "lucide-react";
import { GatewiseApiError, postChat } from "@/lib/api";
import type { ChatMessage, PredictResponse, SourceItem } from "@/lib/types";
import { PredictionCard } from "./PredictionCard";
import { SourceModal } from "./SourceModal";

const STARTER_PROMPTS = [
  "Penerbangan AA dari JFK ke LAX tanggal 2015-12-23 jam 08:30, berapa peluang delay-nya?",
  "Bandingkan peluang delay AA JFK ke LAX tanggal 2015-12-23 jam 08:30 vs 17:30",
  "Apa hak penumpang jika penerbangan dari Paris ke Jakarta ditunda 4 jam menurut EU 261?",
  "Jika penerbangan domestik AS saya dibatalkan maskapai, apakah saya berhak refund penuh?",
];

function ChatPredictions({ message }: { message: ChatMessage }) {
  const calls = message.tool_trace?.filter((step) => step.tool === "predict_delay") ?? [];
  if (calls.length < 2) {
    return message.prediction ? <PredictionCard prediction={message.prediction} compact /> : null;
  }

  return calls
    .filter((step) => step.status === "ok")
    .map((step) => {
      const { airline, origin_airport, destination_airport, flight_date, scheduled_departure } =
        step.arguments;
      return (
        <PredictionCard
          key={step.step}
          prediction={step.result as PredictResponse}
          routeLabel={`${airline} ${origin_airport} → ${destination_airport} · ${flight_date} ${scheduled_departure}`}
          compact
        />
      );
    });
}

interface ChatPanelProps {
  queuedPrompt: string | null;
  onConsumeQueuedPrompt: () => void;
}

function createSessionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ChatPanel({ queuedPrompt, onConsumeQueuedPrompt }: ChatPanelProps) {
  const [sessionId, setSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<SourceItem | null>(null);
  const [openTraceId, setOpenTraceId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const existing = sessionStorage.getItem("gatewise_session_id");
    if (existing) {
      setSessionId(existing);
    } else {
      const fresh = createSessionId();
      sessionStorage.setItem("gatewise_session_id", fresh);
      setSessionId(fresh);
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const currentSession = sessionId || createSessionId();
    if (!sessionId) setSessionId(currentSession);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await postChat(currentSession, trimmed);
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.answer,
        sources: res.sources,
        prediction: res.prediction,
        tool_trace: res.tool_trace,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err instanceof GatewiseApiError) {
        setError(`[${err.errorCode}] ${err.message}`);
      } else {
        setError("Gagal mengirim pesan ke server API. Periksa koneksi backend.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (queuedPrompt) {
      void sendMessage(queuedPrompt);
      onConsumeQueuedPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedPrompt]);

  function handleReset() {
    const fresh = createSessionId();
    sessionStorage.setItem("gatewise_session_id", fresh);
    setSessionId(fresh);
    setMessages([]);
    setError(null);
  }

  return (
    <section className="flex h-[680px] flex-col rounded-2xl border border-slate-800 bg-slate-900/70">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">Gatewise Advisor Chat</h2>
            <p className="text-[11px] text-slate-400">
              Tool calling: prediksi delay MLflow &amp; hak penumpang bersumber (US DOT / EU 261)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:border-amber-400/50 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-6 max-w-md">
              <Bot className="mx-auto h-8 w-8 text-amber-400" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                Tanyakan Peluang Delay &amp; Hak Penumpang Anda
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Sebutkan maskapai, rute (mis. JFK ke LAX), tanggal, dan jam keberangkatan untuk cek
                atau membandingkan risiko delay, atau tanyakan hak penumpang (US DOT / EU 261).
              </p>
              <div className="mt-4 grid gap-2 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 transition hover:border-amber-400/50 hover:bg-slate-800"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2.5 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {msg.role === "assistant" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <div
              className={`max-w-[85%] space-y-2.5 rounded-2xl px-4 py-3 text-sm ${
                msg.role === "user"
                  ? "bg-amber-400 text-slate-950 font-medium"
                  : "border border-slate-800 bg-slate-950/80 text-slate-100"
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

              {/* Inline Prediction Card */}
              <ChatPredictions message={msg} />

              {/* Clickable Source Chips */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <BookOpen className="h-3 w-3" /> Sumber:
                    </span>
                    {msg.sources.map((src) => (
                      <button
                        key={src.number}
                        type="button"
                        onClick={() => setActiveSource(src)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-300 transition hover:bg-amber-400/20"
                        title={`${src.title} — ${src.section}`}
                      >
                        [{src.number}] {src.section ? src.section.slice(0, 26) : src.title.slice(0, 26)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Collapsible Tool Trace */}
              {msg.tool_trace && msg.tool_trace.length > 0 && (
                <div className="border-t border-slate-800/80 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenTraceId(openTraceId === msg.id ? null : msg.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    <Wrench className="h-3 w-3" />
                    Tool trace ({msg.tool_trace.length})
                    {openTraceId === msg.id ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  {openTraceId === msg.id && (
                    <div className="mt-2 space-y-1.5 rounded-lg bg-slate-900 p-2 font-mono text-[11px] text-slate-300">
                      {msg.tool_trace.map((t) => (
                        <div key={t.step} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            #{t.step} <strong className="text-amber-300">{t.tool}</strong> (
                            {t.status})
                          </span>
                          <span className="text-slate-500">{t.latency_ms} ms</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div
                className={`text-[10px] ${
                  msg.role === "user" ? "text-slate-800/70 text-right" : "text-slate-500"
                }`}
              >
                {msg.timestamp}
              </div>
            </div>

            {msg.role === "user" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {/* Loading state */}
        {loading && (
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
              <Bot className="h-4 w-4 animate-pulse" />
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-2.5 text-xs text-slate-400">
              Gatewise sedang memeriksa dokumen &amp; model...
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="border-t border-slate-800 p-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan risiko delay atau hak penumpang Anda..."
            maxLength={1000}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Kirim
          </button>
        </div>
      </form>

      <SourceModal source={activeSource} onClose={() => setActiveSource(null)} />
    </section>
  );
}
