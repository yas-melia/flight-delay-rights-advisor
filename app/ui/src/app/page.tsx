"use client";

import { useState } from "react";
import { Plane, ShieldCheck } from "lucide-react";
import { ChatPanel } from "@/components/ChatPanel";
import { DepartureBoard } from "@/components/DepartureBoard";

export default function HomePage() {
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top bar */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20">
            <Plane className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Gatewise <span className="font-normal text-amber-300">Advisor</span>
            </h1>
            <p className="text-xs text-slate-400">
              Flight Delay Risk Predictor &amp; Passenger Rights Assistant (US DOT · EU 261/2004)
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Grounded Sources · Non-binding Guidance
        </div>
      </header>

      {/* Main grid: Departure Board + Predictor on left, Chat on right */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <DepartureBoard onAskAboutFlight={(prompt) => setQueuedPrompt(prompt)} />
        </div>
        <div className="lg:col-span-7">
          <ChatPanel
            queuedPrompt={queuedPrompt}
            onConsumeQueuedPrompt={() => setQueuedPrompt(null)}
          />
        </div>
      </div>
    </main>
  );
}
