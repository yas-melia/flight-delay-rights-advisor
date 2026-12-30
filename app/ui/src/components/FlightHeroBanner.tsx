"use client";

import { useEffect, useState } from "react";
import { Activity, Clock, Cpu, Database, Plane, Radar, ShieldCheck } from "lucide-react";
import { fetchHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

interface FlightHeroBannerProps {
  activeOrigin: string;
  routeOrigin: string;
  routeDestination: string;
  routeFlightCode: string;
  monthLabel: string;
  totalFlights: number | null;
  totalRoutes: number | null;
  avgRiskPct: number | null;
  minRiskPct: number | null;
  maxRiskPct: number | null;
  highRiskCount: number;
  dataSource: string;
}

const TICKER_ITEMS = [
  "✈ GATEWISE FLIGHT OPS · PREDIKSI DELAY >= 15 MENIT",
  "⚖️ EU 261/2004 & US DOT GROUNDED CITATIONS",
  "🧠 MLFLOW @CHAMPION + QDRANT 173 CHUNKS + OPENROUTER TOOL CALLING",
  "🛡️ PROMPT INJECTION DEFENSE AKTIF · RATE LIMITER AKTIF",
  "🛫 KLIK HEADER KOLOM UNTUK SORTING · KLIK BARIS UNTUK SIMULASI DELAY",
];

export function FlightHeroBanner({
  activeOrigin,
  routeOrigin,
  routeDestination,
  routeFlightCode,
  monthLabel,
  totalFlights,
  totalRoutes,
  avgRiskPct,
  minRiskPct,
  maxRiskPct,
  highRiskCount,
  dataSource,
}: FlightHeroBannerProps) {
  const [clock, setClock] = useState<string>("--:--:--");
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    void fetchHealth()
      .then((res) => setHealth(res))
      .catch(() => setHealth(null));
  }, []);

  const modelStatus = health?.checks?.model?.status || "checking";
  const qdrantStatus = health?.checks?.qdrant?.status || "checking";
  const llmDetail = health?.checks?.llm?.detail || "OpenRouter";

  return (
    <section className="relative mb-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/85 shadow-md backdrop-blur-md transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/80 animate-fade-in-up">
      {/* Ambient animated glow orbs */}
      <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-amber-400/20 blur-3xl animate-pulse-glow dark:bg-amber-400/15" />
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-sky-400/20 blur-3xl animate-pulse-glow dark:bg-sky-500/15"
        style={{ animationDelay: "1.5s" }}
      />

      <div className="relative p-4 sm:p-5">
        {/* Top row: Animated flight corridor + Live clock */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-1 items-center gap-3 min-w-[260px]">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Radar className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: "6s" }} />
              Flight Ops Live
            </span>
            <div className="hidden flex-1 max-w-md items-center gap-2.5 font-mono text-xs sm:flex">
              <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-white">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {routeOrigin || "JFK"}
              </span>
              <div className="relative h-7 flex-1 overflow-hidden">
                <div className="absolute top-1/2 h-px w-full -translate-y-1/2 border-t-2 border-dashed border-amber-500/50 dark:border-amber-400/45" />
                <div className="absolute top-1/2 -translate-y-1/2 animate-fly-across">
                  <Plane className="h-4 w-4 rotate-45 text-amber-500 drop-shadow dark:text-amber-400" />
                </div>
              </div>
              <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-white">
                {routeDestination || "LAX"}
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              {routeFlightCode && (
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {routeFlightCode}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-amber-200">
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            <span className="font-semibold tracking-wider">{clock}</span>
            <span className="text-[10px] text-slate-400">LOCAL</span>
          </div>
        </div>

        {/* 4 Live Dynamic Telemetry KPI Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="group rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>{activeOrigin ? `Total Rute dari ${activeOrigin}` : "Total Rute di Database"}</span>
              <Database className="h-3.5 w-3.5 text-sky-500" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                {totalRoutes !== null ? totalRoutes.toLocaleString("id-ID") : "—"}
              </span>
              <span className="rounded bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-700 dark:text-sky-300">
                {dataSource || "loading"}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {totalFlights !== null
                ? `${totalFlights.toLocaleString("id-ID")} penerbangan (${monthLabel})`
                : "Memuat database..."}
            </p>
          </div>

          <div className="group rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Rata-rata Delay Risk</span>
              <Activity className="h-3.5 w-3.5 text-amber-500" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                {avgRiskPct !== null ? `${avgRiskPct}%` : "—"}
              </span>
              <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                {highRiskCount} risiko tinggi
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {minRiskPct !== null && maxRiskPct !== null
                ? `Rentang ${minRiskPct}% – ${maxRiskPct}%`
                : "Menghitung risiko..."}
            </p>
          </div>

          <div className="group rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>ML Engine (MLflow)</span>
              <Cpu className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  modelStatus === "ok"
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span className="truncate font-mono text-xs font-bold text-slate-900 dark:text-white">
                {modelStatus === "ok" ? "@champion" : modelStatus}
              </span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
              Qdrant: {qdrantStatus} · 5,23 jt baris
            </p>
          </div>

          <div className="group rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Advisor LLM</span>
              <ShieldCheck className="h-3.5 w-3.5 text-violet-500" />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="truncate font-mono text-xs font-bold text-slate-900 dark:text-white">
                {llmDetail}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              Tool Calling · Grounded
            </p>
          </div>
        </div>
      </div>

      {/* Scrolling Airport Ticker Marquee */}
      <div className="overflow-hidden border-t border-slate-200/80 bg-slate-100/90 py-1.5 dark:border-slate-800 dark:bg-slate-950/80">
        <div className="flex w-max gap-10 whitespace-nowrap font-mono text-[11px] font-medium text-slate-600 animate-marquee hover:[animation-play-state:paused] dark:text-amber-300/90">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((text, idx) => (
            <span key={idx} className="inline-flex items-center gap-2">
              {text}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
