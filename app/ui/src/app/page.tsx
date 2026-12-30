"use client";

import { useCallback, useState } from "react";
import { Plane, ShieldCheck } from "lucide-react";
import { ChatPanel } from "@/components/ChatPanel";
import { type ActiveRoute, type BoardStats, DepartureBoard } from "@/components/DepartureBoard";
import { FlightHeroBanner } from "@/components/FlightHeroBanner";
import { FlightRouteMap } from "@/components/FlightRouteMap";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { DepartureItem } from "@/lib/types";

export default function HomePage() {
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);
  const [stats, setStats] = useState<BoardStats>({
    activeOrigin: "",
    monthLabel: "Feb 2015",
    count: 0,
    totalFlights: null,
    totalRoutes: null,
    avgRiskPct: null,
    minRiskPct: null,
    maxRiskPct: null,
    highRiskCount: 0,
    source: "",
  });

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>({
    origin: "JFK",
    destination: "LAX",
    flightCode: "AA 105",
  });
  const [boardDepartures, setBoardDepartures] = useState<DepartureItem[]>([]);
  const [mapSelectedFlight, setMapSelectedFlight] = useState<DepartureItem | null>(null);

  const handleStatsChange = useCallback((next: BoardStats) => {
    setStats(next);
  }, []);

  const handleActiveRouteChange = useCallback((next: ActiveRoute) => {
    setActiveRoute(next);
  }, []);

  const handleDeparturesChange = useCallback((items: DepartureItem[]) => {
    setBoardDepartures(items);
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {/* Top bar */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/90 pb-4 transition-colors dark:border-slate-800 animate-fade-in-up">
        <div className="flex items-center gap-3">
          <div className="group flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 transition-transform duration-300 hover:scale-105">
            <Plane className="h-5 w-5 animate-float-slow transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Gatewise{" "}
              <span className="font-semibold text-amber-600 dark:text-amber-300">Advisor</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Flight Delay Risk Predictor &amp; Passenger Rights Assistant (US DOT · EU 261/2004)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <ShieldCheck className="h-3.5 w-3.5" />
            Grounded Sources · Non-binding Guidance
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Live Flight Ops Hero Banner + Ticker */}
      <FlightHeroBanner
        activeOrigin={stats.activeOrigin}
        routeOrigin={activeRoute.origin}
        routeDestination={activeRoute.destination}
        routeFlightCode={activeRoute.flightCode}
        monthLabel={stats.monthLabel}
        totalFlights={stats.totalFlights}
        totalRoutes={stats.totalRoutes}
        avgRiskPct={stats.avgRiskPct}
        minRiskPct={stats.minRiskPct}
        maxRiskPct={stats.maxRiskPct}
        highRiskCount={stats.highRiskCount}
        dataSource={stats.source}
      />

      {/* Interactive US Flight Corridor Radar Map */}
      <FlightRouteMap
        departures={boardDepartures}
        activeOrigin={activeRoute.origin}
        activeDestination={activeRoute.destination}
        onSelectFlight={(item) => setMapSelectedFlight(item)}
      />

      {/* Main grid: Departure Board + Predictor on left, Chat on right */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div
          className="lg:col-span-5 animate-fade-in-up"
          style={{ animationDelay: "80ms" }}
        >
          <DepartureBoard
            onAskAboutFlight={(prompt) => setQueuedPrompt(prompt)}
            onStatsChange={handleStatsChange}
            onActiveRouteChange={handleActiveRouteChange}
            onDeparturesChange={handleDeparturesChange}
            externalSelectedFlight={mapSelectedFlight}
          />
        </div>
        <div
          className="lg:col-span-7 animate-fade-in-up"
          style={{ animationDelay: "140ms" }}
        >
          <ChatPanel
            queuedPrompt={queuedPrompt}
            onConsumeQueuedPrompt={() => setQueuedPrompt(null)}
          />
        </div>
      </div>
    </main>
  );
}
