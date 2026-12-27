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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Sumber [${source.number}]`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-zinc-800 bg-zinc-900 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-zinc-800 font-mono text-xs font-medium text-zinc-200">
              {source.number}
            </span>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                {source.title || "Dokumen Sumber Resmi"}
              </h3>
              {source.section && (
                <p className="text-xs text-zinc-400">{source.section}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Tutup sumber"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-72 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-950 p-3.5 text-xs leading-relaxed text-zinc-300 whitespace-pre-wrap">
          {source.text ? (
            source.text
          ) : (
            <span className="flex items-center gap-2 text-zinc-500">
              <FileText className="h-4 w-4" /> Kutipan teks tidak tersedia.
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between text-xs">
          {typeof source.score === "number" ? (
            <span className="font-mono text-zinc-500">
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
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
            >
              Buka Dokumen Asli <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
