"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import type { DepartureItem } from "@/lib/types";

// Koordinat geografis asli (lat, lon) bandara-bandara utama AS (US DOT 2015)
const AIRPORT_COORDS: Record<string, [number, number]> = {
  ABQ: [35.0402, -106.609],
  ALB: [42.7483, -73.8017],
  ANC: [61.1743, -149.9962],
  ATL: [33.6407, -84.4277],
  AUS: [30.1975, -97.6664],
  BDL: [41.9389, -72.6832],
  BHM: [33.5629, -86.7535],
  BNA: [36.1245, -86.6782],
  BOI: [43.5644, -116.2228],
  BOS: [42.3656, -71.0096],
  BUF: [42.9405, -78.7322],
  BUR: [34.2007, -118.3587],
  BWI: [39.1774, -76.6684],
  CHS: [32.8986, -80.0405],
  CLE: [41.4117, -81.8498],
  CLT: [35.214, -80.9431],
  CMH: [39.998, -82.8919],
  COS: [38.8058, -104.7008],
  CVG: [39.0488, -84.6678],
  DAL: [32.8471, -96.8518],
  DCA: [38.8512, -77.0402],
  DEN: [39.8561, -104.6737],
  DFW: [32.8998, -97.0403],
  DSM: [41.534, -93.6631],
  DTW: [42.2162, -83.3554],
  ELP: [31.8072, -106.3776],
  EWR: [40.6895, -74.1745],
  FLL: [26.0742, -80.1506],
  GEG: [47.6199, -117.5338],
  GRR: [42.8808, -85.5228],
  GSO: [36.0978, -79.9373],
  HNL: [21.3245, -157.9251],
  HOU: [29.6454, -95.2789],
  HPN: [41.067, -73.7076],
  IAD: [38.9531, -77.4565],
  IAH: [29.9902, -95.3368],
  ICT: [37.6499, -97.4331],
  IND: [39.7173, -86.2944],
  ISP: [40.7952, -73.1002],
  JAN: [32.3112, -90.0759],
  JAX: [30.4941, -81.6879],
  JFK: [40.6413, -73.7781],
  LAS: [36.084, -115.1537],
  LAX: [33.9416, -118.4085],
  LGA: [40.7769, -73.874],
  LGB: [33.8177, -118.1516],
  LIT: [34.7294, -92.2243],
  MCI: [39.2976, -94.7139],
  MCO: [28.4312, -81.3081],
  MDW: [41.7868, -87.7522],
  MEM: [35.0424, -89.9767],
  MHT: [42.9326, -71.4357],
  MIA: [25.7959, -80.287],
  MKE: [42.9472, -87.8966],
  MSN: [43.1399, -89.3375],
  MSP: [44.8848, -93.2223],
  MSY: [29.9934, -90.258],
  OAK: [37.7126, -122.2197],
  OGG: [20.8986, -156.4305],
  OKC: [35.3931, -97.6007],
  OMA: [41.3032, -95.8941],
  ONT: [34.056, -117.6012],
  ORD: [41.9742, -87.9073],
  ORF: [36.8946, -76.2012],
  PBI: [26.6832, -80.0956],
  PDX: [45.5898, -122.5951],
  PHL: [39.8729, -75.2437],
  PHX: [33.4373, -112.0078],
  PIA: [40.6642, -89.6933],
  PIT: [40.4915, -80.2329],
  PSP: [33.8303, -116.5067],
  PVD: [41.724, -71.4282],
  RDU: [35.8801, -78.788],
  RIC: [37.5052, -77.3197],
  RNO: [39.4991, -119.7681],
  ROC: [43.1189, -77.6724],
  RSW: [26.5362, -81.7552],
  SAN: [32.7338, -117.1933],
  SAT: [29.5337, -98.4698],
  SAV: [32.1276, -81.2021],
  SDF: [38.1741, -85.7365],
  SEA: [47.4502, -122.3088],
  SFO: [37.6213, -122.379],
  SJC: [37.3639, -121.9289],
  SJU: [18.4394, -66.0018],
  SLC: [40.7899, -111.9791],
  SMF: [38.6957, -121.5908],
  SNA: [33.6762, -117.8675],
  STL: [38.7487, -90.37],
  SYR: [43.1112, -76.1063],
  TPA: [27.9755, -82.5332],
  TUL: [36.1984, -95.8881],
  TUS: [32.1161, -110.941],
  TYS: [35.811, -83.994],
  XNA: [36.2819, -94.3068],
};

export type BasemapId = "canvas" | "osm" | "satellite";

const BASEMAPS: Record<
  BasemapId,
  { dark: string; light: string; attribution: string }
> = {
  canvas: {
    dark: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    light:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — World Gray Canvas",
  },
  osm: {
    dark: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    light: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  satellite: {
    dark: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    light:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri — World Imagery",
  },
};

function getCoord(code: string): [number, number] | null {
  return AIRPORT_COORDS[code.toUpperCase()] ?? null;
}

function riskColor(prob: number): string {
  if (prob >= 0.5) return "#f43f5e";
  if (prob >= 0.25) return "#f59e0b";
  return "#10b981";
}

function buildCurvedLatLngs(
  from: [number, number],
  to: [number, number],
  steps = 36,
): [number, number][] {
  const [lat1, lon1] = from;
  const [lat2, lon2] = to;
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const dist = Math.hypot(dLat, dLon);
  // Lengkungan ke utara agar menyerupai great-circle flight corridor
  const arcOffset = Math.min(7.5, Math.max(1.2, dist * 0.16));
  const midLat = (lat1 + lat2) / 2 + arcOffset;
  const midLon = (lon1 + lon2) / 2;

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * midLat + t * t * lat2;
    const lon = inv * inv * lon1 + 2 * inv * t * midLon + t * t * lon2;
    pts.push([lat, lon]);
  }
  return pts;
}

function computeBearingDeg(from: [number, number], to: [number, number]): number {
  const dLon = to[1] - from[1];
  const dLat = to[0] - from[0];
  // Angle in degrees clockwise from north for CSS rotation
  const rad = Math.atan2(dLon, dLat);
  return (rad * 180) / Math.PI;
}

interface LeafletRouteMapProps {
  departures: DepartureItem[];
  activeOrigin: string;
  activeDestination: string;
  basemap: BasemapId;
  onSelectFlight?: (item: DepartureItem) => void;
}

export default function LeafletRouteMap({
  departures,
  activeOrigin,
  activeDestination,
  basemap,
  onSelectFlight,
}: LeafletRouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const [isDark, setIsDark] = useState<boolean>(true);

  const mappedRoutes = useMemo(() => {
    return departures
      .map((item, idx) => {
        const from = getCoord(item.origin_airport);
        const to = getCoord(item.destination_airport);
        if (!from || !to) return null;
        const isSelected =
          item.origin_airport === activeOrigin && item.destination_airport === activeDestination;
        return {
          id: `${item.flight_code}-${item.scheduled_departure}-${idx}`,
          item,
          from,
          to,
          points: buildCurvedLatLngs(from, to),
          color: riskColor(item.probability),
          isSelected,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [departures, activeOrigin, activeDestination]);

  // Pantau perubahan class `dark` pada <html> agar basemap otomatis ganti CartoDB Dark <-> Positron Light
  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Inisialisasi Leaflet Map sekali
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [39.0, -96.5],
      zoom: 4,
      minZoom: 3,
      maxZoom: 10,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    const initialDark = document.documentElement.classList.contains("dark");
    const cfg = BASEMAPS[basemap];
    const tiles = L.tileLayer(initialDark ? cfg.dark : cfg.light, {
      attribution: cfg.attribution,
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tiles;
    routeLayerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Ganti basemap live ketika Dark/Light theme atau pilihan basemap diubah
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = BASEMAPS[basemap];
    const nextTiles = L.tileLayer(isDark ? cfg.dark : cfg.light, {
      attribution: cfg.attribution,
      maxZoom: 18,
    }).addTo(map);
    nextTiles.bringToBack();
    tileLayerRef.current = nextTiles;
  }, [isDark, basemap]);

  // Render rute, marker bandara, dan pesawat animasi di atas peta
  useEffect(() => {
    const map = mapRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mappedRoutes.length === 0) return;

    const activeRoute = mappedRoutes.find((r) => r.isSelected) || mappedRoutes[0];
    const bounds = L.latLngBounds([]);

    // 1. Gambar garis lengkung semua rute
    for (const r of mappedRoutes) {
      const isHighlight = r.id === activeRoute.id;
      const pct = Math.round(r.item.probability * 100);

      const line = L.polyline(r.points, {
        color: r.color,
        weight: isHighlight ? 3.5 : 2,
        opacity: isHighlight ? 0.95 : 0.45,
        dashArray: isHighlight ? "8 6" : undefined,
      }).addTo(group);

      line.bindTooltip(
        `<div style="font-family:monospace;font-size:11px;"><strong>${r.item.flight_code}</strong> · ${r.item.origin_airport} → ${r.item.destination_airport}<br/>Jam: ${r.item.scheduled_departure} · Delay Risk: <strong>${pct}%</strong></div>`,
        { sticky: true },
      );

      line.on("click", () => {
        onSelectFlight?.(r.item);
      });

      bounds.extend(r.from);
      bounds.extend(r.to);
    }

    // 2. Gambar marker bandara unik + label IATA
    const seen = new Set<string>();
    for (const r of mappedRoutes) {
      for (const [code, coord, role] of [
        [r.item.origin_airport, r.from, "origin"] as const,
        [r.item.destination_airport, r.to, "dest"] as const,
      ]) {
        if (seen.has(code)) continue;
        seen.add(code);
        const isActiveAp =
          code === activeRoute.item.origin_airport ||
          code === activeRoute.item.destination_airport;

        const marker = L.circleMarker(coord, {
          radius: isActiveAp ? 6 : 4,
          color: isDark ? "#0f172a" : "#ffffff",
          weight: 1.5,
          fillColor: isActiveAp ? "#fbbf24" : role === "origin" ? "#38bdf8" : "#94a3b8",
          fillOpacity: 1,
        }).addTo(group);

        marker.bindTooltip(
          `<span style="font-family:monospace;font-weight:700;font-size:11px;">${code}</span>`,
          {
            permanent: isActiveAp,
            direction: "top",
            offset: [0, -6],
          },
        );
      }
    }

    // 3. Animasi pesawat melintas sepanjang lengkungan rute aktif
    const pts = activeRoute.points;
    const planeIcon = (deg: number) =>
      L.divIcon({
        className: "gatewise-plane-icon",
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `<div style="transform:rotate(${deg}deg);width:24px;height:24px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 0 6px rgba(251,191,36,0.9));">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="#fbbf24" stroke="#0f172a" stroke-width="1.2">
            <path d="M12 2L14.5 9.5L21 12L14.5 14L14 20.5L12 19L10 20.5L9.5 14L3 12L9.5 9.5L12 2Z"/>
          </svg>
        </div>`,
      });

    const planeMarker = L.marker(pts[0], {
      icon: planeIcon(computeBearingDeg(pts[0], pts[1])),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(group);

    let rafId = 0;
    const durationMs = 5500;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = ((now - startTime) % durationMs) / durationMs;
      const scaled = progress * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      const p1 = pts[idx];
      const p2 = pts[idx + 1];
      const lat = p1[0] + (p2[0] - p1[0]) * frac;
      const lon = p1[1] + (p2[1] - p1[1]) * frac;
      planeMarker.setLatLng([lat, lon]);
      planeMarker.setIcon(planeIcon(computeBearingDeg(p1, p2)));
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 6 });
    }

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [mappedRoutes, isDark, onSelectFlight]);

  return (
    <div
      ref={containerRef}
      className="z-0 h-64 w-full sm:h-72 md:h-80"
      aria-label="Peta interaktif Leaflet rute penerbangan AS"
    />
  );
}
