import { useState } from "react";

export type Difficulty = "easy" | "medium" | "hard";

export interface AiSetup {
  difficulty: Difficulty;
  display: "classic" | "pokemon";
  assignments: readonly string[] | null;
}

/**
 * Called when user clicks Start with a difficulty selected.
 */
export type OnStartHandler = (difficulty: Difficulty) => void;

/**
 * Home setup component for versus-AI mode.
 * Renders difficulty selection and a Start button.
 * Does NOT render a <main> element - the parent provides the layout.
 */
export function GameSetup({ onStart }: { onStart: OnStartHandler }): JSX.Element {
  const [difficulty, setDifficulty] = useState<Difficulty | undefined>(undefined);

  const handleStart = (): void => {
    if (difficulty && onStart) {
      onStart(difficulty);
    }
  };

  if (difficulty) {
    // When difficulty is selected, onStart will be called
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
        Pokemon Chess
      </h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        Set up a game to start playing.
      </p>

      <div className="space-y-4 max-w-md">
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

        <button
          onClick={handleStart}
          className="w-full rounded-md border px-4 py-2 text-sm font-medium text-zinc-200 dark:text-zinc-600 bg-zinc-600 dark:bg-zinc-500 hover:bg-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none"
          disabled={!difficulty}
        >
          {difficulty ? `Start ${difficulty.toUpperCase()}` : "Start"}
        </button>
      </div>
    </div>
  );
}

/** Default onStart that stores the setup in sessionStorage */
export function defaultOnStart(difficulty: Difficulty): void {
  if (typeof window !== "undefined") {
    const setup = { difficulty, display: "classic", assignments: null };
    sessionStorage.setItem("aiSetup", JSON.stringify(setup));
  }
}