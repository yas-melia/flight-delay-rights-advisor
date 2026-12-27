"use client";

import { useCallback, useEffect, useState } from "react";
import { PlaneTakeoff, RefreshCw, Search, Sparkles } from "lucide-react";
import { fetchDepartures, GatewiseApiError, postPredict } from "@/lib/api";
import type { DepartureItem, PredictRequest, PredictResponse } from "@/lib/types";
import { PredictionCard } from "./PredictionCard";

const AIRLINES = [
  "AA", "AS", "B6", "DL", "EV", "F9", "HA", "MQ", "NK", "OO", "UA", "US", "VX", "WN",
];

interface DepartureBoardProps {
  onAskAboutFlight: (prompt: string) => void;
}

export function DepartureBoard({ onAskAboutFlight }: DepartureBoardProps) {
  const [departures, setDepartures] = useState<DepartureItem[]>([]);
  const [source, setSource] = useState<string>("");
  const [originFilter, setOriginFilter] = useState<string>("");
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [boardError, setBoardError] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<PredictRequest>({
    airline: "AA",
    origin_airport: "JFK",
    destination_airport: "LAX",
    flight_date: today,
    scheduled_departure: "17:30",
  });
  const [predicting, setPredicting] = useState<boolean>(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<PredictResponse | null>(null);

  const loadBoard = useCallback(async (origin?: string) => {
    setLoadingBoard(true);
    setBoardError(null);
    try {
      const cleaned = origin?.trim().toUpperCase();
      const data = await fetchDepartures(cleaned && cleaned.length === 3 ? cleaned : undefined);
      setDepartures(data.departures);
      setSource(data.source);
    } catch (err) {
      if (err instanceof GatewiseApiError) {
        setBoardError(`[${err.errorCode}] ${err.message}`);
      } else {
        setBoardError("Gagal memuat papan keberangkatan. Pastikan backend API aktif.");
      }
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  async function handlePredictSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPredicting(true);
    setPredictError(null);
    try {
      const res = await postPredict({
        ...form,
        airline: form.airline.trim().toUpperCase(),
        origin_airport: form.origin_airport.trim().toUpperCase(),
        destination_airport: form.destination_airport.trim().toUpperCase(),
      });
      setPrediction(res);
    } catch (err) {
      setPrediction(null);
      if (err instanceof GatewiseApiError) {
        setPredictError(`[${err.errorCode}] ${err.message}`);
      } else {
        setPredictError("Gagal menghubungi layanan prediksi.");
      }
    } finally {
      setPredicting(false);
    }
  }

  function handleSelectFlight(item: DepartureItem) {
    setForm({
      airline: item.airline,
      origin_airport: item.origin_airport,
      destination_airport: item.destination_airport,
      flight_date: item.flight_date,
      scheduled_departure: item.scheduled_departure,
    });
    setPrediction({
      probability: item.probability,
      label: item.label,
      model_version: item.model_version,
    });
    setPredictError(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Departure Board */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PlaneTakeoff className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
              Departure Board · Delay Risk
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                maxLength={3}
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void loadBoard(originFilter);
                }}
                placeholder="Origin (JFK)"
                aria-label="Filter bandara asal"
                className="w-28 rounded-lg border border-slate-700 bg-slate-950 py-1 pl-7 pr-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadBoard(originFilter)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-amber-400/50 hover:text-white"
              title="Muat ulang papan keberangkatan"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBoard ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Loading state */}
        {loadingBoard && (
          <div className="mt-3 space-y-2" aria-busy="true">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 animate-pulse rounded-lg bg-slate-800/70" />
            ))}
          </div>
        )}

        {/* Error state */}
        {!loadingBoard && boardError && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <p>{boardError}</p>
            <button
              type="button"
              onClick={() => void loadBoard(originFilter)}
              className="mt-2 rounded bg-rose-500/20 px-2.5 py-1 font-medium hover:bg-rose-500/30"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Not found / Empty state */}
        {!loadingBoard && !boardError && departures.length === 0 && (
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
            Tidak ditemukan jadwal keberangkatan untuk bandara{" "}
            <span className="font-mono text-amber-300">{originFilter || "-"}</span>. Kosongkan
            filter untuk melihat semua rute.
          </div>
        )}

        {/* Data state */}
        {!loadingBoard && !boardError && departures.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-2">Time</th>
                  <th className="py-2 pr-2">Flight</th>
                  <th className="py-2 pr-2">Route</th>
                  <th className="py-2 pr-2">Gate</th>
                  <th className="py-2 text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {departures.map((item) => {
                  const pct = Math.round(item.probability * 100);
                  const badge =
                    item.risk_level === "high"
                      ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                      : item.risk_level === "moderate"
                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
                  return (
                    <tr
                      key={`${item.flight_code}-${item.scheduled_departure}`}
                      onClick={() => handleSelectFlight(item)}
                      className="cursor-pointer transition-colors hover:bg-slate-800/60"
                      title="Klik untuk memuat ke panel prediksi"
                    >
                      <td className="py-2.5 pr-2 text-amber-200">{item.scheduled_departure}</td>
                      <td className="py-2.5 pr-2 font-semibold text-white">{item.flight_code}</td>
                      <td className="py-2.5 pr-2 text-slate-300">
                        {item.origin_airport} &rarr; {item.destination_airport}
                      </td>
                      <td className="py-2.5 pr-2 text-slate-400">{item.gate}</td>
                      <td className="py-2.5 text-right">
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] ${badge}`}>
                          {pct}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Klik baris penerbangan untuk simulasi &amp; tanya hak penumpang</span>
              <span>sumber: {source}</span>
            </div>
          </div>
        )}
      </section>

      {/* Quick Delay Predictor Panel */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            Cek Prediksi Delay
          </h2>
          <button
            type="button"
            onClick={() =>
              onAskAboutFlight(
                `Berapa peluang delay penerbangan ${form.airline} dari ${form.origin_airport} ke ${form.destination_airport} pada ${form.flight_date} jam ${form.scheduled_departure}, dan apa hak penumpang saya jika delay?`,
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-400/25"
          >
            <Sparkles className="h-3.5 w-3.5" /> Tanya di Chat
          </button>
        </div>

        <form onSubmit={handlePredictSubmit} className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Maskapai
            <select
              value={form.airline}
              onChange={(e) => setForm({ ...form, airline: e.target.value })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
            >
              {AIRLINES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Asal (IATA)
            <input
              type="text"
              maxLength={3}
              required
              value={form.origin_airport}
              onChange={(e) => setForm({ ...form, origin_airport: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Tujuan (IATA)
            <input
              type="text"
              maxLength={3}
              required
              value={form.destination_airport}
              onChange={(e) =>
                setForm({ ...form, destination_airport: e.target.value.toUpperCase() })
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Tanggal
            <input
              type="date"
              required
              value={form.flight_date}
              onChange={(e) => setForm({ ...form, flight_date: e.target.value })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Jam (HH:MM)
            <input
              type="time"
              required
              value={form.scheduled_departure}
              onChange={(e) => setForm({ ...form, scheduled_departure: e.target.value })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={predicting}
              className="w-full rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {predicting ? "Memprediksi..." : "Prediksi"}
            </button>
          </div>
        </form>

        {predictError && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            {predictError}
          </div>
        )}

        {prediction && (
          <div className="mt-3">
            <PredictionCard
              prediction={prediction}
              routeLabel={`${form.airline} ${form.origin_airport}→${form.destination_airport}`}
              compact
            />
          </div>
        )}
      </section>
    </div>
  );
}
