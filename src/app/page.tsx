"use client";

import { GameSetup, defaultOnStart } from "@/components/setup/GameSetup";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="space-y-4 max-w-md">
        <GameSetup onStart={defaultOnStart} />
      </div>
    </main>
  );
}