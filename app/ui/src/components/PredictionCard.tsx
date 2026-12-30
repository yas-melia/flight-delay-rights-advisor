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
        badge:
          "bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300",
        bar: "bg-gradient-to-r from-rose-500 to-rose-400",
        label: "Risiko Tinggi (>= 15 mnt)",
        Icon: AlertTriangle,
      }
    : isModerate
      ? {
          badge:
            "bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300",
          bar: "bg-gradient-to-r from-amber-500 to-amber-300",
          label: "Risiko Sedang",
          Icon: Clock,
        }
      : {
          badge:
            "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
          bar: "bg-gradient-to-r from-emerald-500 to-emerald-400",
          label: "Risiko Rendah",
          Icon: CheckCircle2,
        };

  const Icon = tone.Icon;

  return (
    <div
      className={`animate-pop-in rounded-xl border border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/90 ${
        compact ? "p-3" : "p-4"
      } shadow-sm transition-colors duration-300`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {routeLabel ? `Prediksi Delay · ${routeLabel}` : "Prediksi Delay Keberangkatan"}
          </span>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badge}`}>
          {tone.label}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">{pct}%</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Peluang terlambat &ge; 15 menit (label: {prediction.label})
          </p>
        </div>
        <span className="rounded bg-slate-200/80 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
          model: {prediction.model_version}
        </span>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${tone.bar}`}
          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
        />
      </div>

      {prediction.model_version === "stub" && (
        <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300/90">
          Mode stub: prediksi simulasi karena layanan model MLflow belum terhubung.
        </p>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Ambang 15 menit hanya untuk prediksi keterlambatan, bukan syarat hak kompensasi/bantuan
        penumpang (lihat aturan US DOT / EU 261 melalui chat).
      </p>
    </div>
  );
}
