"use client";

import { useMemo, useState } from "react";
import { Compass, MapPin } from "lucide-react";
import type { DepartureItem } from "@/lib/types";

// Koordinat asli (lat, lon) bandara-bandara utama AS (US DOT 2015)
const AIRPORT_COORDS: Record<string, [number, number]> = {
  ABQ: [35.04, -106.61],
  ALB: [42.75, -73.8],
  ANC: [61.17, -149.99],
  ATL: [33.64, -84.43],
  AUS: [30.19, -97.67],
  BDL: [41.94, -72.68],
  BHM: [33.56, -86.75],
  BNA: [36.12, -86.68],
  BOI: [43.56, -116.22],
  BOS: [42.36, -71.01],
  BUF: [42.94, -78.73],
  BUR: [34.2, -118.36],
  BWI: [39.18, -76.67],
  CHS: [32.9, -80.04],
  CLE: [41.41, -81.85],
  CLT: [35.21, -80.94],
  CMH: [40.0, -82.89],
  COS: [38.81, -104.7],
  CVG: [39.05, -84.66],
  DAL: [32.85, -96.85],
  DCA: [38.85, -77.04],
  DEN: [39.86, -104.67],
  DFW: [32.9, -97.04],
  DSM: [41.53, -93.66],
  DTW: [42.21, -83.35],
  ELP: [31.81, -106.38],
  EWR: [40.69, -74.17],
  FLL: [26.07, -80.15],
  GEG: [47.62, -117.53],
  GRR: [42.88, -85.52],
  GSO: [36.1, -79.94],
  HNL: [21.32, -157.92],
  HOU: [29.65, -95.28],
  HPN: [41.07, -73.71],
  IAD: [38.94, -77.46],
  IAH: [29.98, -95.34],
  ICT: [37.65, -97.43],
  IND: [39.72, -86.29],
  ISP: [40.8, -73.1],
  JAN: [32.31, -90.08],
  JAX: [30.49, -81.69],
  JFK: [40.64, -73.78],
  LAS: [36.08, -115.15],
  LAX: [33.94, -118.41],
  LGA: [40.78, -73.87],
  LGB: [33.82, -118.15],
  LIT: [34.73, -92.22],
  MCI: [39.3, -94.71],
  MCO: [28.43, -81.31],
  MDW: [41.79, -87.75],
  MEM: [35.04, -89.98],
  MHT: [42.93, -71.44],
  MIA: [25.79, -80.29],
  MKE: [42.95, -87.9],
  MSN: [43.14, -89.34],
  MSP: [44.88, -93.22],
  MSY: [29.99, -90.26],
  OAK: [37.72, -122.22],
  OGG: [20.9, -156.43],
  OKC: [35.39, -97.6],
  OMA: [41.3, -95.89],
  ONT: [34.06, -117.6],
  ORD: [41.98, -87.9],
  ORF: [36.89, -76.2],
  PBI: [26.68, -80.1],
  PDX: [45.59, -122.6],
  PHL: [39.87, -75.24],
  PHX: [33.43, -112.01],
  PIA: [40.66, -89.69],
  PIT: [40.49, -80.23],
  PSP: [33.83, -116.51],
  PVD: [41.72, -71.43],
  RDU: [35.88, -78.79],
  RIC: [37.51, -77.32],
  RNO: [39.5, -119.77],
  ROC: [43.12, -77.67],
  RSW: [26.54, -81.76],
  SAN: [32.73, -117.19],
  SAT: [29.53, -98.47],
  SAV: [32.13, -81.2],
  SDF: [38.17, -85.74],
  SEA: [47.45, -122.31],
  SFO: [37.62, -122.38],
  SJC: [37.36, -121.93],
  SJU: [18.44, -66.0],
  SLC: [40.79, -111.98],
  SMF: [38.7, -121.59],
  SNA: [33.68, -117.87],
  STL: [38.75, -90.37],
  SYR: [43.11, -76.11],
  TPA: [27.98, -82.53],
  TUL: [36.2, -95.89],
  TUS: [32.12, -110.94],
  TYS: [35.81, -83.99],
  XNA: [36.28, -94.31],
};

// Proyeksi peta daratan AS (Contiguous US: lon -126..-66, lat 24..50) ke viewBox 800x360
const MAP_W = 800;
const MAP_H = 360;

function project(code: string): [number, number] {
  const raw = AIRPORT_COORDS[code.toUpperCase()];
  if (!raw) {
    // Fallback deterministik di dalam wilayah AS tengah bila bandara regional kecil belum di tabel
    const h =
      code.charCodeAt(0) * 31 +
      (code.charCodeAt(1) || 65) * 17 +
      (code.charCodeAt(2) || 65) * 13;
    const lat = 31 + (h % 14);
    const lon = -112 + ((h * 7) % 34);
    return projectLatLon(lat, lon);
  }
  const [lat, lon] = raw;
  // Alaska / Hawaii / Puerto Rico ditempatkan sebagai inset rapi di pojok peta
  if (code === "ANC") return [95, 315];
  if (code === "HNL" || code === "OGG") return [185, 325];
  if (code === "SJU") return [730, 325];
  return projectLatLon(lat, lon);
}

function projectLatLon(lat: number, lon: number): [number, number] {
  const x = ((lon - -126.5) / (-65.5 - -126.5)) * (MAP_W - 60) + 30;
  const y = ((50.5 - lat) / (50.5 - 23.5)) * (MAP_H - 44) + 22;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function buildArcPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const lift = Math.min(72, Math.max(22, dist * 0.22));
  return `M ${x1} ${y1} Q ${mx.toFixed(1)} ${(my - lift).toFixed(1)} ${x2} ${y2}`;
}

function riskStroke(prob: number): string {
  if (prob >= 0.5) return "#f43f5e"; // rose-500
  if (prob >= 0.25) return "#f59e0b"; // amber-500
  return "#10b981"; // emerald-500
}

// Siluet sederhana wilayah daratan utama AS (Contiguous US) untuk konteks spasial
const US_SILHOUETTE_PATH =
  "M 76 48 L 118 42 L 195 54 L 315 56 L 445 64 L 515 88 L 575 110 L 635 96 L 690 86 L 732 76 " +
  "L 744 108 L 716 146 L 690 168 L 664 205 L 626 246 L 614 295 L 594 316 L 574 288 L 566 254 " +
  "L 516 256 L 472 268 L 434 268 L 392 296 L 358 318 L 330 282 L 288 266 L 240 264 L 182 252 " +
  "L 124 236 L 94 196 L 78 148 L 72 95 Z";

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
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const routes = useMemo(() => {
    return departures.map((item, idx) => {
      const [x1, y1] = project(item.origin_airport);
      const [x2, y2] = project(item.destination_airport);
      const id = `${item.flight_code}-${item.scheduled_departure}-${idx}`;
      const isSelected =
        item.origin_airport === activeOrigin && item.destination_airport === activeDestination;
      return {
        id,
        item,
        x1,
        y1,
        x2,
        y2,
        path: buildArcPath(x1, y1, x2, y2),
        color: riskStroke(item.probability),
        isSelected,
      };
    });
  }, [departures, activeOrigin, activeDestination]);

  const airports = useMemo(() => {
    const map = new Map<string, { code: string; x: number; y: number; isOrigin: boolean }>();
    for (const r of routes) {
      if (!map.has(r.item.origin_airport)) {
        map.set(r.item.origin_airport, {
          code: r.item.origin_airport,
          x: r.x1,
          y: r.y1,
          isOrigin: true,
        });
      }
      if (!map.has(r.item.destination_airport)) {
        map.set(r.item.destination_airport, {
          code: r.item.destination_airport,
          x: r.x2,
          y: r.y2,
          isOrigin: false,
        });
      }
    }
    return Array.from(map.values());
  }, [routes]);

  const activeRoute =
    routes.find((r) => r.id === hoveredId) || routes.find((r) => r.isSelected) || routes[0] || null;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-colors duration-300 dark:border-slate-800 dark:bg-slate-900/80 animate-fade-in-up">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-sky-500 dark:text-sky-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            US Flight Corridor Radar Map
          </h2>
          {activeRoute && (
            <span className="hidden rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800 sm:inline-flex dark:text-amber-300">
              {activeRoute.item.flight_code} · {activeRoute.item.origin_airport} →{" "}
              {activeRoute.item.destination_airport} ({Math.round(activeRoute.item.probability * 100)}
              %)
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

      {/* Interactive SVG Map */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100/90 dark:border-slate-800 dark:bg-[#070f20]">
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="h-56 w-full sm:h-64 md:h-72"
          role="img"
          aria-label="Peta Rute Penerbangan AS dan Risiko Delay"
        >
          <defs>
            <filter id="routeGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Lat/Lon Graticule Grid */}
          {[90, 180, 270].map((y) => (
            <line
              key={`h-${y}`}
              x1="0"
              y1={y}
              x2={MAP_W}
              y2={y}
              stroke="currentColor"
              strokeDasharray="3 5"
              className="text-slate-300/70 dark:text-slate-800/80"
            />
          ))}
          {[160, 320, 480, 640].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2={MAP_H}
              stroke="currentColor"
              strokeDasharray="3 5"
              className="text-slate-300/70 dark:text-slate-800/80"
            />
          ))}

          {/* Stylized US Landmass */}
          <path
            d={US_SILHOUETTE_PATH}
            className="fill-slate-200/85 stroke-slate-300 dark:fill-slate-800/55 dark:stroke-slate-700/80"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Non-active route arcs */}
          {routes.map((r) => {
            const highlighted = activeRoute?.id === r.id;
            return (
              <g
                key={r.id}
                onMouseEnter={() => setHoveredId(r.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectFlight?.(r.item)}
                className="cursor-pointer"
              >
                {/* Invisible wider hit target */}
                <path d={r.path} fill="none" stroke="transparent" strokeWidth="14" />
                <path
                  d={r.path}
                  fill="none"
                  stroke={r.color}
                  strokeWidth={highlighted ? 3 : 1.6}
                  strokeDasharray={highlighted ? "6 4" : "none"}
                  strokeOpacity={highlighted ? 0.95 : 0.45}
                  filter={highlighted ? "url(#routeGlow)" : undefined}
                  className="transition-all duration-200"
                />
              </g>
            );
          })}

          {/* Animated Airplane traveling along the active curved arc */}
          {activeRoute && (
            <g filter="url(#routeGlow)">
              <path
                d="M-6,-2 L2,-2 L7,0 L2,2 L-6,2 L-4,0 Z M-1,-6 L2,-2 L-1,-2 Z M-1,6 L2,2 L-1,2 Z"
                fill="#fbbf24"
                stroke="#0f172a"
                strokeWidth="0.6"
              >
                <animateMotion
                  dur="4.5s"
                  repeatCount="indefinite"
                  rotate="auto"
                  path={activeRoute.path}
                />
              </path>
            </g>
          )}

          {/* Airport Marker Dots + IATA Labels */}
          {airports.map((ap) => {
            const isActiveAp =
              activeRoute &&
              (ap.code === activeRoute.item.origin_airport ||
                ap.code === activeRoute.item.destination_airport);
            return (
              <g key={ap.code}>
                {isActiveAp && (
                  <circle
                    cx={ap.x}
                    cy={ap.y}
                    r="9"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                    opacity="0.7"
                  >
                    <animate
                      attributeName="r"
                      from="4"
                      to="13"
                      dur="1.8s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from="0.85"
                      to="0"
                      dur="1.8s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                <circle
                  cx={ap.x}
                  cy={ap.y}
                  r={isActiveAp ? 4.5 : 3}
                  className={
                    isActiveAp
                      ? "fill-amber-400 stroke-slate-950"
                      : ap.isOrigin
                        ? "fill-sky-500 stroke-white dark:stroke-slate-950"
                        : "fill-slate-500 stroke-white dark:fill-slate-300 dark:stroke-slate-950"
                  }
                  strokeWidth="1.2"
                />
                <text
                  x={ap.x + 6}
                  y={ap.y - 5}
                  className={`font-mono text-[10px] font-bold select-none ${
                    isActiveAp
                      ? "fill-amber-700 dark:fill-amber-300"
                      : "fill-slate-700 dark:fill-slate-300"
                  }`}
                >
                  {ap.code}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom spatial info bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white/75 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/75 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-amber-500" />
            Hover atau klik garis rute pada peta untuk memilih penerbangan &amp; simulasi delay
          </span>
          <span className="font-mono">
            {airports.length} bandara · {routes.length} rute aktif di peta
          </span>
        </div>
      </div>
    </section>
  );
}
