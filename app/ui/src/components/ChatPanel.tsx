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
import type { ChatMessage, SourceItem } from "@/lib/types";
import { PredictionCard } from "./PredictionCard";
import { SourceModal } from "./SourceModal";

const STARTER_PROMPTS = [
  "Penerbangan AA dari JFK ke LAX tanggal 2015-12-23 jam 08:30, berapa peluang delay-nya?",
  "Bandingkan peluang delay AA JFK ke LAX tanggal 2015-12-23 jam 08:30 vs 17:30",
  "Apa hak penumpang jika penerbangan dari Paris ke Jakarta ditunda 4 jam menurut EU 261?",
  "Jika penerbangan domestik AS saya dibatalkan maskapai, apakah saya berhak refund penuh?",
];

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
    <section className="flex h-[680px] flex-col rounded-lg border border-zinc-800 bg-zinc-900/60">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-zinc-400" />
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Chat Asisten</h2>
            <p className="text-[11px] text-zinc-400">
              Prediksi delay &amp; hak penumpang (US DOT / EU 261)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && !loading && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-5 max-w-md">
              <h3 className="text-sm font-semibold text-zinc-100">
                Tanyakan Peluang Delay atau Hak Penumpang
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Sebutkan maskapai, rute (mis. JFK ke LAX), tanggal, dan jam keberangkatan untuk cek
                atau membandingkan risiko delay, atau tanyakan hak penumpang (US DOT / EU 261).
              </p>
              <div className="mt-4 grid gap-2 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100"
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
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400">
                <Bot className="h-4 w-4" />
              </div>
            )}

            <div
              className={`max-w-[85%] space-y-2.5 rounded-lg px-3.5 py-2.5 text-sm ${
                msg.role === "user"
                  ? "bg-zinc-100 text-zinc-950"
                  : "border border-zinc-800 bg-zinc-950 text-zinc-200"
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

              {/* Inline Prediction Card */}
              {msg.prediction && <PredictionCard prediction={msg.prediction} compact />}

              {/* Clickable Source Chips */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <BookOpen className="h-3 w-3" /> Sumber:
                    </span>
                    {msg.sources.map((src) => (
                      <button
                        key={src.number}
                        type="button"
                        onClick={() => setActiveSource(src)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100"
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
                <div className="border-t border-zinc-800 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenTraceId(openTraceId === msg.id ? null : msg.id)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300"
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
                    <div className="mt-2 space-y-1.5 rounded-md bg-zinc-900 p-2 font-mono text-[11px] text-zinc-300">
                      {msg.tool_trace.map((t) => (
                        <div key={t.step} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            #{t.step} <strong className="text-zinc-100">{t.tool}</strong> (
                            {t.status})
                          </span>
                          <span className="text-zinc-500">{t.latency_ms} ms</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div
                className={`text-[10px] ${
                  msg.role === "user" ? "text-zinc-600 text-right" : "text-zinc-500"
                }`}
              >
                {msg.timestamp}
              </div>
            </div>

            {msg.role === "user" && (
              <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
        ))}

        {/* Loading state */}
        {loading && (
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400">
              <Bot className="h-4 w-4 animate-pulse" />
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-400">
              Memproses...
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-300">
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
        className="border-t border-zinc-800 p-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan risiko delay atau hak penumpang..."
            maxLength={1000}
            disabled={loading}
            className="flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Kirim
          </button>
        </div>
      </form>

      <SourceModal source={activeSource} onClose={() => setActiveSource(null)} />
    </section>
  );
}
