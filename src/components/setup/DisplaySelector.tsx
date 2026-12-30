import { useCallback } from "react";
import type { PieceAssignments } from "@/lib/pokemon/types";

/**
 * Display selector: accessible Classic/Pokemon toggle.
 * Defaults to "classic"; switching to "pokemon" enables catalog-based
 * Pokemon selection. Switching back to "classic" clears assignments.
 * Catalog loading never blocks the Classic choice.
 */
export function DisplaySelector({
  display,
  setDisplay,
  assignments,
  setAssignments,
  catalog,
}: {
  display: "classic" | "pokemon";
  setDisplay: React.Dispatch<React.SetStateAction<"classic" | "pokemon">>;
  assignments: PieceAssignments | null;
  setAssignments: React.Dispatch<React.SetStateAction<PieceAssignments | null>>;
  catalog: readonly { id: number; name: string }[] | null;
  setCatalog: React.Dispatch<React.SetStateAction<readonly { id: number; name: string }[] | null>>;
}): JSX.Element {
  void assignments;

  const handleSwitchToClassic = useCallback(() => {
    setAssignments(null);
    setDisplay("classic");
  }, [setAssignments, setDisplay]);

  const handleSwitchToPokemon = useCallback(() => {
    setDisplay("pokemon");
  }, [setDisplay]);

  const buttonClassName = (active: boolean) =>
    "rounded-md border px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 " +
    (active
      ? "border-zinc-600 bg-zinc-600 text-white dark:border-zinc-300 dark:bg-zinc-300 dark:text-zinc-900"
      : "border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800");

  return (
    <div role="group" aria-label="Display" className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={display === "classic"}
        onClick={handleSwitchToClassic}
        className={buttonClassName(display === "classic")}
      >
        Classic Chess
      </button>
      <button
        type="button"
        aria-pressed={display === "pokemon"}
        onClick={handleSwitchToPokemon}
        className={buttonClassName(display === "pokemon")}
      >
        Pokemon
      </button>
      {display === "pokemon" && !catalog && (
        <span className="text-xs text-zinc-400">Loading...</span>
      )}
    </div>
  );
}
