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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Sumber [${source.number}]`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 font-mono text-xs font-bold text-amber-300">
              [{source.number}]
            </span>
            <div>
              <h3 className="text-sm font-semibold text-white">
                {source.title || "Dokumen Sumber Resmi"}
              </h3>
              {source.section && (
                <p className="text-xs text-slate-400">{source.section}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Tutup sumber"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
          {source.text ? (
            source.text
          ) : (
            <span className="flex items-center gap-2 text-slate-400">
              <FileText className="h-4 w-4" /> Kutipan teks tidak tersedia.
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between text-xs">
          {typeof source.score === "number" ? (
            <span className="font-mono text-slate-400">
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/15 px-3 py-1.5 font-medium text-amber-300 hover:bg-amber-400/25"
            >
              Buka Dokumen Asli <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
