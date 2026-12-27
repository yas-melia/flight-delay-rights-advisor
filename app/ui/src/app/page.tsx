"use client";

import { useState } from "react";
import { Plane } from "lucide-react";
import { ChatPanel } from "@/components/ChatPanel";
import { DepartureBoard } from "@/components/DepartureBoard";

export default function HomePage() {
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-100">
            <Plane className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-zinc-100">Gatewise</h1>
            <p className="text-xs text-zinc-400">
              Prediksi keterlambatan penerbangan &amp; panduan hak penumpang (US DOT / EU 261)
            </p>
          </div>
        </div>
        <span className="text-xs text-zinc-500">Informasi bersifat panduan, bukan nasihat hukum</span>
      </header>

      <div className="grid gap-5 lg:grid-cols-12">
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
