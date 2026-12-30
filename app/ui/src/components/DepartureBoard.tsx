"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  PlaneTakeoff,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { fetchDepartures, GatewiseApiError, postPredict } from "@/lib/api";
import type { DepartureItem, PredictRequest, PredictResponse } from "@/lib/types";
import { PredictionCard } from "./PredictionCard";

const AIRLINES = [
  "AA", "AS", "B6", "DL", "EV", "F9", "HA", "MQ", "NK", "OO", "UA", "US", "VX", "WN",
];
const QUICK_ORIGINS = ["ALL", "JFK", "ATL", "ORD", "DEN", "LAX", "SEA"];
const BOARD_LIMIT = 10;
const MONTH_OPTIONS = [
  { value: 2, label: "Feb 2015 (Default)" },
  { value: 1, label: "Jan 2015" },
  { value: 3, label: "Mar 2015" },
  { value: 4, label: "Apr 2015" },
  { value: 5, label: "Mei 2015" },
  { value: 6, label: "Jun 2015" },
  { value: 7, label: "Jul 2015" },
  { value: 8, label: "Agu 2015" },
  { value: 9, label: "Sep 2015" },
  { value: 10, label: "Okt 2015" },
  { value: 11, label: "Nov 2015" },
  { value: 12, label: "Des 2015" },
  { value: 0, label: "Semua Bulan (2015)" },
];

const MONTH_SHORT: Record<number, string> = {
  0: "Semua 2015",
  1: "Jan 2015",
  2: "Feb 2015",
  3: "Mar 2015",
  4: "Apr 2015",
  5: "Mei 2015",
  6: "Jun 2015",
  7: "Jul 2015",
  8: "Agu 2015",
  9: "Sep 2015",
  10: "Okt 2015",
  11: "Nov 2015",
  12: "Des 2015",
};

type SortKey = "time" | "flight" | "route" | "gate" | "risk";
type SortDir = "asc" | "desc";

export interface BoardStats {
  activeOrigin: string;
  monthLabel: string;
  count: number;
  totalFlights: number | null;
  totalRoutes: number | null;
  avgRiskPct: number | null;
  minRiskPct: number | null;
  maxRiskPct: number | null;
  highRiskCount: number;
  source: string;
}

export interface ActiveRoute {
  origin: string;
  destination: string;
  flightCode: string;
}

interface DepartureBoardProps {
  onAskAboutFlight: (prompt: string) => void;
  onStatsChange?: (stats: BoardStats) => void;
  onActiveRouteChange?: (route: ActiveRoute) => void;
  onDeparturesChange?: (items: DepartureItem[]) => void;
  externalSelectedFlight?: DepartureItem | null;
}

export function DepartureBoard({
  onAskAboutFlight,
  onStatsChange,
  onActiveRouteChange,
  onDeparturesChange,
  externalSelectedFlight,
}: DepartureBoardProps) {
  const [departures, setDepartures] = useState<DepartureItem[]>([]);
  const [source, setSource] = useState<string>("");
  const [originFilter, setOriginFilter] = useState<string>("");
  const [monthFilter, setMonthFilter] = useState<number>(2);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("risk");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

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

  const loadBoard = useCallback(
    async (origin?: string, month = 2) => {
      setLoadingBoard(true);
      setBoardError(null);
      try {
        const cleaned = origin?.trim().toUpperCase() || "";
        const validOrigin = cleaned.length === 3 ? cleaned : undefined;
        const data = await fetchDepartures(validOrigin, BOARD_LIMIT, month);
        setDepartures(data.departures);
        setSource(data.source);
        onDeparturesChange?.(data.departures);

        if (onActiveRouteChange && data.departures.length > 0) {
          const top = data.departures[0];
          onActiveRouteChange({
            origin: top.origin_airport,
            destination: top.destination_airport,
            flightCode: top.flight_code,
          });
        }

        if (onStatsChange) {
          const count = data.departures.length;
          const fallbackRoutes = new Set(
            data.departures.map((i) => `${i.origin_airport}-${i.destination_airport}`),
          ).size;
          const pcts = data.departures.map((i) => Math.round(i.probability * 100));
          const avgRiskPct =
            count > 0 ? Math.round(pcts.reduce((sum, p) => sum + p, 0) / count) : null;
          const minRiskPct = count > 0 ? Math.min(...pcts) : null;
          const maxRiskPct = count > 0 ? Math.max(...pcts) : null;
          const highRiskCount = data.departures.filter((i) => i.probability >= 0.5).length;
          onStatsChange({
            activeOrigin: validOrigin || "",
            monthLabel: MONTH_SHORT[month] || "2015",
            count,
            totalFlights: data.total_flights ?? count,
            totalRoutes: data.total_routes ?? fallbackRoutes,
            avgRiskPct,
            minRiskPct,
            maxRiskPct,
            highRiskCount,
            source: data.source,
          });
        }
      } catch (err) {
        if (err instanceof GatewiseApiError) {
          setBoardError(`[${err.errorCode}] ${err.message}`);
        } else {
          setBoardError("Gagal memuat papan keberangkatan. Pastikan backend API aktif.");
        }
      } finally {
        setLoadingBoard(false);
      }
    },
    [onStatsChange, onActiveRouteChange, onDeparturesChange],
  );

  useEffect(() => {
    void loadBoard("", 2);
  }, [loadBoard]);

  useEffect(() => {
    if (externalSelectedFlight) {
      handleSelectFlight(externalSelectedFlight);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSelectedFlight]);

  const sortedDepartures = useMemo(() => {
    const copy = [...departures];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "time":
          cmp = a.scheduled_departure.localeCompare(b.scheduled_departure);
          break;
        case "flight":
          cmp = a.flight_code.localeCompare(b.flight_code, undefined, { numeric: true });
          break;
        case "route":
          cmp = `${a.origin_airport}-${a.destination_airport}`.localeCompare(
            `${b.origin_airport}-${b.destination_airport}`,
          );
          break;
        case "gate":
          cmp = a.gate.localeCompare(b.gate, undefined, { numeric: true });
          break;
        case "risk":
          cmp = a.probability - b.probability;
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [departures, sortKey, sortDir]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "risk" ? "desc" : "asc");
    }
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-amber-500 dark:text-amber-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-amber-500 dark:text-amber-400" />
    );
  }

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
      if (onActiveRouteChange) {
        onActiveRouteChange({
          origin: form.origin_airport.trim().toUpperCase(),
          destination: form.destination_airport.trim().toUpperCase(),
          flightCode: form.airline.trim().toUpperCase(),
        });
      }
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
    setSelectedCode(`${item.flight_code}-${item.scheduled_departure}`);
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
    if (onActiveRouteChange) {
      onActiveRouteChange({
        origin: item.origin_airport,
        destination: item.destination_airport,
        flightCode: item.flight_code,
      });
    }
    setPredictError(null);
  }

  function handleQuickOrigin(code: string) {
    const next = code === "ALL" ? "" : code;
    setOriginFilter(next);
    void loadBoard(next, monthFilter);
  }

  function handleMonthChange(nextMonth: number) {
    setMonthFilter(nextMonth);
    void loadBoard(originFilter, nextMonth);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Departure Board */}
      <section className="rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
            </span>
            <PlaneTakeoff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Departure Board · Delay Risk
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={monthFilter}
              onChange={(e) => handleMonthChange(Number(e.target.value))}
              aria-label="Filter bulan 2015"
              className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            >
              {MONTH_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                maxLength={3}
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void loadBoard(originFilter, monthFilter);
                }}
                placeholder="Origin (JFK)"
                aria-label="Filter bandara asal"
                className="w-28 rounded-lg border border-slate-300 bg-slate-50 py-1 pl-7 pr-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-400"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadBoard(originFilter, monthFilter)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-amber-500/60 hover:text-slate-950 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-400/50 dark:hover:text-white"
              title="Muat ulang papan keberangkatan"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBoard ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Quick Airport Filter Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_ORIGINS.map((code) => {
            const active = (code === "ALL" && !originFilter) || originFilter === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handleQuickOrigin(code)}
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-all active:scale-95 ${
                  active
                    ? "bg-amber-400 text-slate-950 shadow-sm"
                    : "border border-slate-200 bg-slate-100/80 text-slate-600 hover:border-amber-400/60 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {code}
              </button>
            );
          })}
        </div>

        {/* Loading state */}
        {loadingBoard && (
          <div className="mt-3 space-y-2" aria-busy="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-lg bg-slate-200/75 dark:bg-slate-800/70"
              />
            ))}
          </div>
        )}

        {/* Error state */}
        {!loadingBoard && boardError && (
          <div className="animate-pop-in mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            <p>{boardError}</p>
            <button
              type="button"
              onClick={() => void loadBoard(originFilter, monthFilter)}
              className="mt-2 rounded bg-rose-500/20 px-2.5 py-1 font-medium transition hover:bg-rose-500/30"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Not found / Empty state */}
        {!loadingBoard && !boardError && departures.length === 0 && (
          <div className="animate-pop-in mt-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            Tidak ditemukan jadwal keberangkatan untuk bandara{" "}
            <span className="font-mono font-semibold text-amber-600 dark:text-amber-300">
              {originFilter || "-"}
            </span>
            . Klik <strong>ALL</strong> untuk melihat semua rute.
          </div>
        )}

        {/* Data state */}
        {!loadingBoard && !boardError && sortedDepartures.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {(
                    [
                      ["time", "Time", "left"],
                      ["flight", "Flight", "left"],
                      ["route", "Route", "left"],
                      ["gate", "Gate", "left"],
                      ["risk", "Risk", "right"],
                    ] as [SortKey, string, "left" | "right"][]
                  ).map(([key, label, align]) => (
                    <th
                      key={key}
                      className={`py-2 ${align === "right" ? "text-right" : "pr-2"}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(key)}
                        className={`inline-flex items-center gap-1 transition hover:text-amber-600 dark:hover:text-amber-300 ${
                          sortKey === key
                            ? "font-bold text-amber-700 dark:text-amber-300"
                            : ""
                        }`}
                        title={`Urutkan berdasarkan ${label}`}
                      >
                        {label}
                        {renderSortIcon(key)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {sortedDepartures.map((item, idx) => {
                  const rowKey = `${item.flight_code}-${item.scheduled_departure}-${idx}`;
                  const isSelected = selectedCode === `${item.flight_code}-${item.scheduled_departure}`;
                  const pct = Math.round(item.probability * 100);
                  const badge =
                    item.risk_level === "high"
                      ? "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300"
                      : item.risk_level === "moderate"
                        ? "bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300"
                        : "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300";
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => handleSelectFlight(item)}
                      style={{ animationDelay: `${idx * 30}ms` }}
                      className={`animate-fade-in-up cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? "bg-amber-500/15 dark:bg-amber-400/15"
                          : "hover:bg-slate-100/90 dark:hover:bg-slate-800/60"
                      }`}
                      title="Klik untuk memuat ke panel prediksi"
                    >
                      <td className="py-2 pr-2 font-medium text-amber-700 dark:text-amber-200">
                        {item.scheduled_departure}
                      </td>
                      <td className="py-2 pr-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-amber-300">
                            {item.airline}
                          </span>
                          {item.flight_code.replace(`${item.airline} `, "")}
                        </span>
                      </td>
                      <td className="py-2 pr-2 text-slate-600 dark:text-slate-300">
                        {item.origin_airport} &rarr; {item.destination_airport}
                      </td>
                      <td className="py-2 pr-2 text-slate-500 dark:text-slate-400">
                        {item.gate}
                      </td>
                      <td className="py-2 text-right">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-transform hover:scale-110 ${badge}`}
                        >
                          {pct}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Klik header kolom untuk sort · klik baris untuk simulasi</span>
              <span>sumber: {source}</span>
            </div>
          </div>
        )}
      </section>

      {/* Quick Delay Predictor Panel */}
      <section className="rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-all duration-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Cek Prediksi Delay
          </h2>
          <button
            type="button"
            onClick={() =>
              onAskAboutFlight(
                `Berapa peluang delay penerbangan ${form.airline} dari ${form.origin_airport} ke ${form.destination_airport} pada ${form.flight_date} jam ${form.scheduled_departure}, dan apa hak penumpang saya jika delay?`,
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-800 transition hover:-translate-y-0.5 hover:bg-amber-500/25 active:scale-95 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:bg-amber-400/25"
          >
            <Sparkles className="h-3.5 w-3.5" /> Tanya di Chat
          </button>
        </div>

        <form onSubmit={handlePredictSubmit} className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Maskapai
            <select
              value={form.airline}
              onChange={(e) => setForm({ ...form, airline: e.target.value })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            >
              {AIRLINES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Asal (IATA)
            <input
              type="text"
              maxLength={3}
              required
              value={form.origin_airport}
              onChange={(e) => setForm({ ...form, origin_airport: e.target.value.toUpperCase() })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Tujuan (IATA)
            <input
              type="text"
              maxLength={3}
              required
              value={form.destination_airport}
              onChange={(e) =>
                setForm({ ...form, destination_airport: e.target.value.toUpperCase() })
              }
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Tanggal
            <input
              type="date"
              required
              value={form.flight_date}
              onChange={(e) => setForm({ ...form, flight_date: e.target.value })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Jam (HH:MM)
            <input
              type="time"
              required
              value={form.scheduled_departure}
              onChange={(e) => setForm({ ...form, scheduled_departure: e.target.value })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 transition focus:border-amber-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-amber-400"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={predicting}
              className="w-full rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition-all hover:-translate-y-0.5 hover:from-amber-300 hover:to-amber-400 hover:shadow active:scale-95 disabled:opacity-50"
            >
              {predicting ? "Memprediksi..." : "Prediksi"}
            </button>
          </div>
        </form>

        {predictError && (
          <div className="animate-pop-in mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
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
