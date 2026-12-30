import { useState, useEffect, useMemo } from "react";

import type { PieceAssignments } from "@/lib/pokemon/types";

import { DisplaySelector } from "@/components/setup/DisplaySelector";
import { PieceAssignmentPicker } from "@/components/setup/PieceAssignmentPicker";
import { usePokemonCatalog } from "@/components/providers/PokemonCatalogProvider";
import { ModeSelector } from "@/components/setup/ModeSelector";
import { PvpCreateForm } from "@/components/setup/PvpCreateForm";
import { PvpJoinForm } from "@/components/setup/PvpJoinForm";

export { loadAiSetup, hasValidDifficulty };

export interface AiSetup {
  difficulty: "easy" | "medium" | "hard";
  display: "classic" | "pokemon";
  assignments: PieceAssignments | null;
}

export type OnStartHandler = (display: "classic" | "pokemon", setup: AiSetup) => void;

/**
 * Home setup component for online PvP mode.
 * Renders display mode selector, piece assignments (for Pokemon display),
 * and PvP create/join forms.
 * Does NOT render a <main> element - the parent provides the layout.
 */
export function GameSetup({ onStart }: { onStart: OnStartHandler }): JSX.Element {
  const [display, setDisplay] = useState<"classic" | "pokemon">("classic");
  const [assignments, setAssignments] = useState<PieceAssignments | null>(null);
  const {
    status: catalogStatus,
    catalog,
    error: catalogError,
    retry: retryCatalog,
  } = usePokemonCatalog();

  const catalogEntries = useMemo(
    () => catalog?.pokemon.map((entry) => ({ id: entry.id, name: entry.name })) ?? null,
    [catalog],
  );

  // Load saved setup from sessionStorage on mount (one-shot)
  useEffect(() => {
    const raw = sessionStorage.getItem("pvpSetup");
    if (raw) {
      const setup = JSON.parse(raw) as AiSetup;
      // Remove after reading (one-shot)
      sessionStorage.removeItem("pvpSetup");
      // Apply loaded setup, defaulting display to classic if missing
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sessionStorage handoff after mount
      setDisplay(setup.display || "classic");
      setAssignments(setup.assignments ?? null);
    }
  }, []);

  const handleStart = (): void => {
    if (onStart) {
      const setup: AiSetup = {
        difficulty: "medium", // default for PvP
        display,
        assignments,
      };
      onStart(display, setup);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="space-y-4 max-w-md">
        <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
          Pokemon Chess
        </h1>
        <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
          Set up a game to start playing.
        </p>

        <DisplaySelector display={display} setDisplay={setDisplay} />

        <div className="space-y-4 max-w-md">
          {display === "pokemon" &&
            (catalogStatus === "ready" && catalogEntries ? (
              <PieceAssignmentPicker
                catalog={catalogEntries}
                setCatalog={() => {}}
                assignments={assignments}
                setAssignments={setAssignments}
                onSwitchToClassic={() => setDisplay("classic")}
              />
            ) : catalogStatus === "error" ? (
              <div className="space-y-2">
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {catalogError ?? "Pokémon catalog unavailable."}
                </p>
                <button
                  type="button"
                  onClick={retryCatalog}
                  className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Retry
                </button>
              </div>
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Loading Pokémon catalog...
              </p>
            ))}

          <div className="space-y-4 max-w-md">
            <PvpCreateForm />
            <PvpJoinForm />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Default onStart that stores the setup in sessionStorage */
export function defaultOnStart(display: "classic" | "pokemon", setup: AiSetup): void {
  if (typeof window !== "undefined") {
    const storedSetup = {
      display: setup.display || "classic",
      assignments: setup.assignments ?? null,
    };
    sessionStorage.setItem("pvpSetup", JSON.stringify(storedSetup));
  }
}