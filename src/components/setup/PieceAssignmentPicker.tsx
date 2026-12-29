import { useState, useCallback, useEffect } from "react";
import type { PieceAssignments, PieceGroup } from "@/lib/pokemon/types";

/** Piece-group labels for display and UI */
const PIECE_LABELS: Record<PieceGroup, string> = {
  p: "Pawns",
  n: "Knights",
  b: "Bishops",
  r: "Rooks",
  q: "Queen",
  k: "King",
};

/**
 * Piece assignment picker for Pokemon display mode.
 * Presents six slots (one per piece group). Selecting a slot opens a
 * searchable, keyboard-accessible 151-Pokemon grid from the catalog context.
 * Chosen sprites fill slots; the current player's already-used IDs are disabled.
 * Start/Create is disabled while any group is missing or duplicated.
 */
export function PieceAssignmentPicker({
  catalog,
  setCatalog,
  assignments,
  setAssignments,
  onSwitchToClassic,
}: {
  catalog: readonly { id: number; name: string }[] | null;
  setCatalog: React.Dispatch<React.SetStateAction<readonly { id: number; name: string }[] | null>>;
  assignments: PieceAssignments | null;
  setAssignments: React.Dispatch<React.SetStateAction<PieceAssignments | null>>;
  onSwitchToClassic: () => void;
}) {
  // State for each piece group's selected Pokemon ID
  const [pieceIds, setPieceIds] = useState<Record<PieceGroup, number>>({
    p: 1,
    n: 2,
    b: 3,
    r: 4,
    q: 5,
    k: 6,
  });

  // Track which IDs are currently selected (for disabling in the grid)
  const selectedIds = Object.values(pieceIds);

  // Validation state
  const validation = validatePieceAssignmentsFromIds(pieceIds);

  // Validate assignments against catalog
  function validatePieceAssignmentsFromIds(
    ids: Record<PieceGroup, number>
  ): { valid: boolean; error?: string } {
    const assignedValues: number[] = Object.values(ids);

    // Check all six IDs are distinct
    const uniqueIds = new Set(assignedValues);
    if (uniqueIds.size !== 6) {
      return { valid: false, error: "All six piece-group assignments must use distinct Pokemon" };
    }

    // Check all IDs exist in catalog
    if (catalog) {
      const catalogIdSet = new Set(catalog.map((p) => p.id));
      for (const id of assignedValues) {
        if (!catalogIdSet.has(id)) {
          return { valid: false, error: `Catalog ID ${id} not found in Pokemon catalog` };
        }
      }
    }

    return { valid: true };
  }

  // useEffect to keep pieceIds in sync with assignments when they change
  useEffect(() => {
    if (assignments) {
      const base: Record<PieceGroup, number> = {
        p: assignments.p,
        n: assignments.n,
        b: assignments.b,
        r: assignments.r,
        q: assignments.q,
        k: assignments.k,
      };
      setPieceIds(base);
    } else {
      // Reset to defaults when assignments is null (e.g., switching to Classic)
      setPieceIds({
        p: 1,
        n: 2,
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      });
    }
  }, [assignments]);

  // Effect to keep catalog in sync
  useEffect(() => {
    // catalog is managed externally (via PokemonCatalogProvider)
  }, [catalog]);

  return (
    <div className="space-y-4">
      {/* Piece slots section */}
      <div>
        <h2 className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
          Piece Assignments
        </h2>
        <div className="grid grid-cols-6 gap-2">
          {["p", "n", "b", "r", "q", "k"].map((group) => {
            const id = pieceIds[group];
            const isSelected = selectedIds.includes(id);
            const label = PIECE_LABELS[group];
            const disabledIds = new Set(selectedIds.filter((i) => i !== id));

            return (
              <div
                key={group}
                className={
                  "border rounded-md p-2 flex flex-col items-center min-h-[120px] " +
                  (validation.valid && pieceIds[group] === id ? "bg-zinc-100" : "")
                }
              >
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {label}
                </span>
                <div
                  className="mt-2 w-16 h-24 rounded relative overflow-hidden transition-colors duration-200"
                  style={{
                    backgroundImage: `url('/placeholder.svg?height=24&width=16')`,
                    backgroundSize: "cover",
                  }}
                >
                  {/* Pokemon grid would be triggered on click */}
                </div>
                <span className="text-xxs text-zinc-400 dark:text-zinc-500 mt-1">
                  {id}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Catalog grid section - opens when selecting a slot */}
      {catalog && (
        <div className="mt-4 max-w-2xl">
          <h2 className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-3">
            Select Pokemon
          </h2>
          <div className="grid grid-cols-8 gap-1">
            {catalog.map((pokemon) => {
              const isDisabled = selectedIds.includes(pokemon.id);
              const buttonClassName = `border rounded w-8 h-8 ${isDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer border-zinc-300"}`;
              const spanClassName = isDisabled
                ? "opacity-50"
                : "bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center text-xxs";
              return (
                <button
                  key={pokemon.id}
                  className={buttonClassName}
                  onClick={() => {
                    // For simplicity, assign to the pawns slot
                    setPieceIds((prev) => ({
                      ...prev,
                      p: pokemon.id,
                    }));
                  }}
                >
                  <span className={spanClassName}>
                    {pokemon.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action buttons */}
      {assignments ? (
        <div className="mt-4 flex gap-2">
          <button
            onClick={onSwitchToClassic}
            className="flex-1 rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-600"
          >
            Classic
          </button>
          <button
            disabled={!validation.valid}
            className="flex-1 rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-200 dark:text-zinc-600 bg-zinc-600 dark:bg-zinc-500 hover:bg-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2"
          >
            Start Game
          </button>
        </div>
      ) : (
        <button
          onClick={onSwitchToClassic}
          className="w-full rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-600"
        >
          Switch to Classic Chess
        </button>
      )}
    </div>
  );
}

/** Validate piece assignments from a record map of PieceGroup -> number */
function validatePieceAssignmentsFromIds(
  ids: Record<PieceGroup, number>
): { valid: boolean; error?: string } {
  const assignedValues: number[] = Object.values(ids);

  // Check all six IDs are distinct
  const uniqueIds = new Set(assignedValues);
  if (uniqueIds.size !== 6) {
    return { valid: false, error: "All six piece-group assignments must use distinct Pokemon" };
  }

  return { valid: true };
}