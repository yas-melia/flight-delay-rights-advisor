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
        badge: "bg-rose-500/10 text-rose-400 border-rose-500/25",
        bar: "bg-rose-500",
        label: "Risiko Tinggi (>= 15 mnt)",
        Icon: AlertTriangle,
      }
    : isModerate
      ? {
          badge: "bg-amber-500/10 text-amber-400 border-amber-500/25",
          bar: "bg-amber-400",
          label: "Risiko Sedang",
          Icon: Clock,
        }
      : {
          badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
          bar: "bg-emerald-500",
          label: "Risiko Rendah",
          Icon: CheckCircle2,
        };

  const Icon = tone.Icon;

  return (
    <div
      className={`rounded-lg border border-zinc-800 bg-zinc-900 ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-zinc-400 shrink-0" />
          <span className="text-xs font-medium text-zinc-200">
            {routeLabel ? `Prediksi Delay · ${routeLabel}` : "Prediksi Delay Keberangkatan"}
          </span>
        </div>
        <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${tone.badge}`}>
          {tone.label}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="font-mono text-2xl font-semibold text-zinc-100">{pct}%</p>
          <p className="text-xs text-zinc-400">
            Peluang terlambat &ge; 15 menit (label: {prediction.label})
          </p>
        </div>
        <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
          {prediction.model_version}
        </span>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
        />
      </div>

      {prediction.model_version === "stub" && (
        <p className="mt-2 text-[11px] text-amber-400">
          Mode stub: prediksi simulasi karena layanan model MLflow belum terhubung.
        </p>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        Ambang 15 menit hanya untuk prediksi keterlambatan, bukan syarat hak kompensasi/bantuan
        penumpang.
      </p>
    </div>
  );
}
