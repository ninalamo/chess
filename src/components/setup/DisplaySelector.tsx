import { useState, useCallback } from "react";

/**
 * Display selector for versus-AI setup.
 * Defaults to "classic"; switching to "pokemon" enables catalog-based Pokemon selection.
 * Switching back to "classic" clears assignments.
 */
export function DisplaySelector({
  display,
  setDisplay,
  assignments,
  setAssignments,
  catalog,
  setCatalog,
}: {
  display: "classic" | "pokemon";
  setDisplay: React.Dispatch<React.SetStateAction<"classic" | "pokemon">>;
  assignments: PieceAssignments | null;
  setAssignments: React.Dispatch<React.SetStateAction<PieceAssignments | null>>;
  catalog: readonly { id: number; name: string }[] | null;
  setCatalog: React.Dispatch<React.SetStateAction<readonly { id: number; name: string }[] | null>>;
}): JSX.Element {
  const handleSwitchToClassic = useCallback(() => {
    setAssignments(null);
    setDisplay("classic");
  }, [setAssignments, setDisplay]);

  const handleSwitchToPokemon = useCallback(() => {
    setDisplay("pokemon");
    // Ensure catalog is loaded; if not, it will show loading/error states
  }, [setDisplay]);

  if (display === "classic") {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          Classic Chess
        </span>
      </div>
    );
  }

  // Pokemon display mode
  if (!catalog) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          Pokemon
          <span className="text-zinc-400 text-xs">• Loading...</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-zinc-600 dark:text-zinc-400">
        Pokemon
      </span>
    </div>
  );
}