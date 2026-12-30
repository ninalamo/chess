import { useState, useEffect, useMemo } from "react";

export type Difficulty = "easy" | "medium" | "hard";

import type { PieceAssignments } from "@/lib/pokemon/types";

import { loadAiSetup, hasValidDifficulty } from "@/lib/game/ai-setup";
import { DisplaySelector } from "@/components/setup/DisplaySelector";
import { PieceAssignmentPicker } from "@/components/setup/PieceAssignmentPicker";
import { usePokemonCatalog } from "@/components/providers/PokemonCatalogProvider";
import { ModeSelector } from "@/components/setup/ModeSelector";
import { PvpCreateForm } from "@/components/setup/PvpCreateForm";
import { PvpJoinForm } from "@/components/setup/PvpJoinForm";

export { loadAiSetup, hasValidDifficulty };

export interface AiSetup {
  difficulty: Difficulty;
  display: "classic" | "pokemon";
  assignments: PieceAssignments | null;
}

export type OnStartHandler = (difficulty: Difficulty, setup: AiSetup) => void;

/**
 * Home setup component for versus-AI mode.
 * Renders difficulty selection, display mode selector, and start button.
 * Does NOT render a <main> element - the parent provides the layout.
 */
export function GameSetup({ onStart }: { onStart: OnStartHandler }): JSX.Element {
  const [difficulty, setDifficulty] = useState<Difficulty | undefined>(undefined);
  const [mode, setMode] = useState<"vs-ai" | "pvp-online">("vs-ai");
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
    const raw = sessionStorage.getItem("aiSetup");
    if (raw) {
      const setup = JSON.parse(raw) as AiSetup;
      // Remove after reading (one-shot)
      sessionStorage.removeItem("aiSetup");
      // Apply loaded setup, defaulting display to classic if missing
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sessionStorage handoff after mount
      setDifficulty(setup.difficulty);
      setDisplay(setup.display || "classic");
      setAssignments(setup.assignments ?? null);
    }
  }, []);

  const handleStart = (): void => {
    if (difficulty && onStart) {
      const setup: AiSetup = {
        difficulty,
        display,
        assignments,
      };
      onStart(difficulty, setup);
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
        Pokemon Chess
      </h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        Set up a game to start playing.
      </p>

      <ModeSelector mode={mode} setMode={setMode} />

      <div className="space-y-4 max-w-md">
        {mode === "vs-ai" ? (
          <div className="space-y-4">
            <label className="flex flex-col space-y-2">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Difficulty
              </span>
              <select
                className="mt-1 block w-full rounded-md border-zinc-300 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              >
                <option value="">Select difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>

            <DisplaySelector
              display={display}
              setDisplay={setDisplay}
              assignments={assignments}
              setAssignments={setAssignments}
              catalog={catalogEntries}
              setCatalog={() => {}}
            />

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
              <button
                onClick={handleStart}
                className="w-full rounded-md border px-4 py-2 text-sm font-medium text-zinc-200 dark:text-zinc-600 bg-zinc-600 dark:bg-zinc-500 hover:bg-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none"
                disabled={!difficulty}
              >
                {difficulty ? `Start ${difficulty.toUpperCase()}` : "Start"}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <PvpCreateForm />
            <PvpJoinForm />
          </div>
        )}
      </div>
    </div>
  );
}

/** Default onStart that stores the setup in sessionStorage */
export function defaultOnStart(difficulty: Difficulty, setup: AiSetup): void {
  if (typeof window !== "undefined") {
    const storedSetup = {
      difficulty,
      display: setup.display || "classic",
      assignments: setup.assignments ?? null,
    };
    sessionStorage.setItem("aiSetup", JSON.stringify(storedSetup));
  }
}