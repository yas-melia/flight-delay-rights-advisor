"use client";

import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { PredictResponse } from "@/lib/types";

interface PredictionCardProps {
  prediction: PredictResponse;
  routeLabel?: string;
  compact?: boolean;
}

export function PredictionCard({ prediction, routeLabel, compact = false }: PredictionCardProps) {
  const pct = Math.round(prediction.probability * 100);
  const isHigh = prediction.probability >= 0.5;
  const isModerate = prediction.probability >= 0.25 && prediction.probability < 0.5;

  const tone = isHigh
    ? {
        badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
        bar: "bg-rose-500",
        label: "Risiko Tinggi (>= 15 mnt)",
        Icon: AlertTriangle,
      }
    : isModerate
      ? {
          badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
          bar: "bg-amber-400",
          label: "Risiko Sedang",
          Icon: Clock,
        }
      : {
          badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
          bar: "bg-emerald-400",
          label: "Risiko Rendah",
          Icon: CheckCircle2,
        };

  const Icon = tone.Icon;

  return (
    <div
      className={`rounded-xl border border-slate-800 bg-slate-900/90 ${
        compact ? "p-3" : "p-4"
      } shadow-sm`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {routeLabel ? `Prediksi Delay · ${routeLabel}` : "Prediksi Delay Keberangkatan"}
          </span>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badge}`}>
          {tone.label}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="font-mono text-2xl font-bold text-white">{pct}%</p>
          <p className="text-xs text-slate-400">
            Peluang terlambat &ge; 15 menit (label: {prediction.label})
          </p>
        </div>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
          model: {prediction.model_version}
        </span>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${tone.bar}`}
          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
        />
      </div>

      {prediction.model_version === "stub" && (
        <p className="mt-2 text-[11px] text-amber-300/90">
          Mode stub: prediksi simulasi karena layanan model MLflow belum terhubung.
        </p>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
        Ambang 15 menit hanya untuk prediksi keterlambatan, bukan syarat hak kompensasi/bantuan
        penumpang (lihat aturan US DOT / EU 261 melalui chat).
      </p>
    </div>
  );
}
