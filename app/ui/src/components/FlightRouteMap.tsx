"use client";

import dynamic from "next/dynamic";
import { Compass, MapPin } from "lucide-react";
import type { DepartureItem } from "@/lib/types";

const LeafletRouteMap = dynamic(() => import("./LeafletRouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center bg-slate-100 text-xs text-slate-500 animate-pulse sm:h-72 md:h-80 dark:bg-slate-950 dark:text-slate-400">
      Memuat peta interaktif Leaflet...
    </div>
  ),
});

interface FlightRouteMapProps {
  departures: DepartureItem[];
  activeOrigin: string;
  activeDestination: string;
  onSelectFlight?: (item: DepartureItem) => void;
}

export function FlightRouteMap({
  departures,
  activeOrigin,
  activeDestination,
  onSelectFlight,
}: FlightRouteMapProps) {
  const activeItem =
    departures.find(
      (d) => d.origin_airport === activeOrigin && d.destination_airport === activeDestination,
    ) ||
    departures[0] ||
    null;

  const uniqueAirports = new Set(
    departures.flatMap((d) => [d.origin_airport, d.destination_airport]),
  ).size;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/80 animate-fade-in-up">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Compass className="h-4 w-4 text-sky-500 dark:text-sky-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            US Flight Corridor Map (Leaflet)
          </h2>
          {activeItem && (
            <span className="inline-flex rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              {activeItem.flight_code} · {activeItem.origin_airport} →{" "}
              {activeItem.destination_airport} ({Math.round(activeItem.probability * 100)}%)
            </span>
          )}
        </div>

        {/* Risk Legend */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Rendah (&lt;25%)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> Sedang (25–49%)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Tinggi (&ge;50%)
          </span>
        </div>
      </div>

      {/* Real Leaflet Slippy Map */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
        <LeafletRouteMap
          departures={departures}
          activeOrigin={activeOrigin}
          activeDestination={activeDestination}
          onSelectFlight={onSelectFlight}
        />

        {/* Bottom spatial info bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white/85 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/85 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-amber-500" />
            Basemap CartoDB otomatis mengikuti Dark/Light Theme · Klik garis rute untuk simulasi
          </span>
          <span className="font-mono">
            {uniqueAirports} bandara · {departures.length} rute di peta
          </span>
        </div>
      </div>
    </section>
  );
}
