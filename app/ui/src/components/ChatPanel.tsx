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
  Sparkles,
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

const QUICK_CHIPS = [
  {
    label: "✈ Cek Delay JFK→LAX",
    prompt: "Penerbangan AA dari JFK ke LAX tanggal 2015-12-23 jam 17:30, berapa peluang delay-nya?",
  },
  {
    label: "⏱ Bandingkan Pagi vs Sore",
    prompt: "Bandingkan peluang delay AA JFK ke LAX tanggal 2015-12-23 jam 08:30 vs 17:30",
  },
  {
    label: "🇪🇺 Hak EU 261 (4 jam)",
    prompt: "Apa hak penumpang jika penerbangan dari Paris ke Jakarta ditunda 4 jam menurut EU 261?",
  },
  {
    label: "🇺🇸 Refund US DOT",
    prompt: "Jika penerbangan domestik AS saya dibatalkan maskapai, apakah saya berhak refund penuh?",
  },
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
    <section className="flex h-[710px] flex-col rounded-2xl border border-slate-200/90 bg-white/85 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/80">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/90 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-sky-400/20 text-amber-600 dark:text-amber-400">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Gatewise Advisor Chat
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Online
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tool calling: prediksi delay MLflow &amp; hak penumpang bersumber (US DOT / EU 261)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-amber-500/60 hover:text-slate-900 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-amber-400/50 dark:hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center text-center animate-fade-in-up">
            <div className="max-w-md rounded-2xl border border-slate-200 bg-slate-50/90 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950/65">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/25 to-sky-400/20 text-amber-600 dark:text-amber-400">
                <Bot className="h-6 w-6 animate-float-slow" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                Tanyakan Peluang Delay &amp; Hak Penumpang Anda
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sebutkan maskapai, rute (mis. JFK ke LAX), tanggal, dan jam keberangkatan untuk cek
                atau membandingkan risiko delay, atau tanyakan hak penumpang (US DOT / EU 261).
              </p>
              <div className="mt-4 grid gap-2 text-left">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    style={{ animationDelay: `${idx * 55}ms` }}
                    className="animate-fade-in-up rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/60 hover:bg-amber-50/60 hover:shadow active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-amber-400/50 dark:hover:bg-slate-800"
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
            className={`animate-pop-in flex gap-2.5 ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {msg.role === "assistant" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <div
              className={`max-w-[85%] space-y-2.5 rounded-2xl px-4 py-3 text-sm shadow-sm ${
                msg.role === "user"
                  ? "bg-gradient-to-br from-amber-400 to-amber-500 font-medium text-slate-950"
                  : "border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-950/85 dark:text-slate-100"
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

              {/* Inline Prediction Card */}
              <ChatPredictions message={msg} />

              {/* Clickable Source Chips */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <BookOpen className="h-3 w-3" /> Sumber:
                    </span>
                    {msg.sources.map((src) => (
                      <button
                        key={src.number}
                        type="button"
                        onClick={() => setActiveSource(src)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800 transition-transform hover:scale-105 hover:bg-amber-500/20 active:scale-95 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300 dark:hover:bg-amber-400/20"
                        title={`${src.title} — ${src.section}`}
                      >
                        [{src.number}]{" "}
                        {src.section ? src.section.slice(0, 26) : src.title.slice(0, 26)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Collapsible Tool Trace */}
              {msg.tool_trace && msg.tool_trace.length > 0 && (
                <div className="border-t border-slate-200/80 pt-2 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setOpenTraceId(openTraceId === msg.id ? null : msg.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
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
                    <div className="animate-pop-in mt-2 space-y-1.5 rounded-lg bg-slate-100 p-2 font-mono text-[11px] text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {msg.tool_trace.map((t) => (
                        <div
                          key={t.step}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>
                            #{t.step}{" "}
                            <strong className="text-amber-700 dark:text-amber-300">{t.tool}</strong>{" "}
                            ({t.status})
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
                  msg.role === "user"
                    ? "text-right text-slate-900/70"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {msg.timestamp}
              </div>
            </div>

            {msg.role === "user" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {/* Animated Typing Indicator */}
        {loading && (
          <div className="animate-pop-in flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300">
              <Bot className="h-4 w-4 animate-pulse" />
            </div>
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-typing-dot"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-typing-dot"
                  style={{ animationDelay: "180ms" }}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-typing-dot"
                  style={{ animationDelay: "360ms" }}
                />
              </span>
              <span>Gatewise sedang memeriksa dokumen &amp; model...</span>
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="animate-pop-in flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Action Bar + Input */}
      <div className="border-t border-slate-200/90 p-3 dark:border-slate-800">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3 w-3 text-amber-500" /> Cepat:
          </span>
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={loading}
              onClick={() => void sendMessage(chip.prompt)}
              className="rounded-full border border-slate-200 bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300 dark:hover:border-amber-400/60 dark:hover:bg-slate-800"
            >
              {chip.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan risiko delay atau hak penumpang Anda..."
            maxLength={1000}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-400/25 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition-all hover:-translate-y-0.5 hover:from-amber-300 hover:to-amber-400 hover:shadow active:scale-95 disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Kirim
          </button>
        </form>
      </div>

      <SourceModal source={activeSource} onClose={() => setActiveSource(null)} />
    </section>
  );
}
