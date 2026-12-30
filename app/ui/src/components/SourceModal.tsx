"use client";

import { ExternalLink, FileText, X } from "lucide-react";
import type { SourceItem } from "@/lib/types";

interface SourceModalProps {
  source: SourceItem | null;
  onClose: () => void;
}

export function SourceModal({ source, onClose }: SourceModalProps) {
  if (!source) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm transition-opacity dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-label={`Sumber [${source.number}]`}
      onClick={onClose}
    >
      <div
        className="animate-pop-in w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 font-mono text-xs font-bold text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
              [{source.number}]
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {source.title || "Dokumen Sumber Resmi"}
              </h3>
              {source.section && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{source.section}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Tutup sumber"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
          {source.text ? (
            source.text
          ) : (
            <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <FileText className="h-4 w-4" /> Kutipan teks tidak tersedia.
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between text-xs">
          {typeof source.score === "number" ? (
            <span className="font-mono text-slate-500 dark:text-slate-400">
              Relevansi: {(source.score * 100).toFixed(1)}%
            </span>
          ) : (
            <span />
          )}
          {source.url && (
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 font-medium text-amber-800 transition hover:bg-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:bg-amber-400/25"
            >
              Buka Dokumen Asli <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
