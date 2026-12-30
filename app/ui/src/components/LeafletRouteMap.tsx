"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import rawAirports from "@/lib/us_airports.json";
import type { DepartureItem } from "@/lib/types";

interface AirportMeta {
  lat: number;
  lon: number;
  name: string;
  city: string;
}

const US_AIRPORTS = rawAirports as Record<string, AirportMeta>;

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

function getAirport(code: string): AirportMeta | null {
  return US_AIRPORTS[code.toUpperCase()] ?? null;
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
  const arcOffset = Math.min(7.5, Math.max(1.0, dist * 0.16));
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
    const list = departures
      .map((item, idx) => {
        const fromAp = getAirport(item.origin_airport);
        const toAp = getAirport(item.destination_airport);
        if (!fromAp || !toAp) return null;
        const from: [number, number] = [fromAp.lat, fromAp.lon];
        const to: [number, number] = [toAp.lat, toAp.lon];
        const isSelected =
          item.origin_airport === activeOrigin && item.destination_airport === activeDestination;
        return {
          id: `${item.flight_code}-${item.scheduled_departure}-${idx}`,
          item,
          from,
          to,
          fromAp,
          toAp,
          points: buildCurvedLatLngs(from, to),
          color: riskColor(item.probability),
          isSelected,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    // Jika rute aktif berasal dari input form manual (belum ada di 10 baris board), tetap plot di peta
    if (
      activeOrigin &&
      activeDestination &&
      !list.some((r) => r.isSelected)
    ) {
      const fromAp = getAirport(activeOrigin);
      const toAp = getAirport(activeDestination);
      if (fromAp && toAp) {
        const from: [number, number] = [fromAp.lat, fromAp.lon];
        const to: [number, number] = [toAp.lat, toAp.lon];
        list.unshift({
          id: `custom-${activeOrigin}-${activeDestination}`,
          item: {
            flight_code: `${activeOrigin}-${activeDestination}`,
            airline: "",
            airline_name: "",
            origin_airport: activeOrigin,
            destination_airport: activeDestination,
            flight_date: "",
            scheduled_departure: "--:--",
            gate: "-",
            probability: 0.35,
            label: 0,
            risk_level: "moderate",
            model_version: "",
          },
          from,
          to,
          fromAp,
          toAp,
          points: buildCurvedLatLngs(from, to),
          color: "#f59e0b",
          isSelected: true,
        });
      }
    }

    return list;
  }, [departures, activeOrigin, activeDestination]);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  useEffect(() => {
    const map = mapRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mappedRoutes.length === 0) return;

    const activeRoute = mappedRoutes.find((r) => r.isSelected) || mappedRoutes[0];
    const bounds = L.latLngBounds([]);

    // 1. Garis lengkung semua rute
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
        `<div style="font-family:monospace;font-size:11px;"><strong>${r.item.flight_code}</strong> · ${r.item.origin_airport} (${r.fromAp.city || r.item.origin_airport}) → ${r.item.destination_airport} (${r.toAp.city || r.item.destination_airport})<br/>Jam: ${r.item.scheduled_departure} · Delay Risk: <strong>${pct}%</strong></div>`,
        { sticky: true },
      );

      if (!r.id.startsWith("custom-")) {
        line.on("click", () => {
          onSelectFlight?.(r.item);
        });
      }

      bounds.extend(r.from);
      bounds.extend(r.to);
    }

    // 2. Marker bandara unik + label IATA & kota
    const seen = new Set<string>();
    for (const r of mappedRoutes) {
      for (const [code, coord, ap, role] of [
        [r.item.origin_airport, r.from, r.fromAp, "origin"] as const,
        [r.item.destination_airport, r.to, r.toAp, "dest"] as const,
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

        const labelHtml = isActiveAp
          ? `<span style="font-family:monospace;font-weight:700;font-size:11px;">${code}</span> <span style="font-size:10px;opacity:0.85;">${ap.city}</span>`
          : `<span style="font-family:monospace;font-weight:700;font-size:11px;">${code}</span> · ${ap.name || ap.city}`;

        marker.bindTooltip(labelHtml, {
          permanent: isActiveAp,
          direction: "top",
          offset: [0, -6],
        });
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
