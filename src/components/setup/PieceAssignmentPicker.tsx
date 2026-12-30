import { useState } from "react";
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

const GROUPS: readonly PieceGroup[] = ["p", "n", "b", "r", "q", "k"];

type Draft = Record<PieceGroup, number | undefined>;

function emptyDraft(): Draft {
  return { p: undefined, n: undefined, b: undefined, r: undefined, q: undefined, k: undefined };
}

function draftFromAssignments(assignments: PieceAssignments | null): Draft {
  return assignments ? { ...assignments } : emptyDraft();
}

/**
 * Controlled slot-first piece assignment picker.
 * The draft is seeded from the `assignments` prop (null = every slot
 * empty). Picking a grid Pokémon sets the active slot and calls
 * `setAssignments` with the complete six-group object once every group
 * is filled (null while incomplete). IDs used by other slots are
 * disabled in the grid, so one player's six IDs stay distinct; nothing
 * prevents choosing an ID another player used.
 */
export function PieceAssignmentPicker({
  catalog,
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
  const [draft, setDraft] = useState<Draft>(() => draftFromAssignments(assignments));
  const [activeSlot, setActiveSlot] = useState<PieceGroup>("p");

  // Keep the draft in sync when a parent supplies complete assignments
  // (e.g. restored setup) via render-phase adjustment. Null
  // notifications from our own incomplete picks must not wipe the
  // in-progress draft, so only non-null props overwrite it.
  const [prevAssignments, setPrevAssignments] = useState(assignments);
  if (assignments !== prevAssignments) {
    setPrevAssignments(assignments);
    if (assignments) setDraft({ ...assignments });
  }

  const filledIds = GROUPS.map((group) => draft[group]);
  const complete = filledIds.every((id) => id !== undefined);
  const distinct = complete && new Set(filledIds).size === GROUPS.length;
  const catalogIds = catalog ? new Set(catalog.map((pokemon) => pokemon.id)) : null;
  const invalidCatalogId = complete
    ? filledIds.find((id) => id !== undefined && catalogIds !== null && !catalogIds.has(id))
    : undefined;
  const valid = complete && distinct && invalidCatalogId === undefined;

  const nameForId = (id: number | undefined) =>
    id === undefined ? null : (catalog?.find((pokemon) => pokemon.id === id)?.name ?? null);

  function handlePick(id: number) {
    const next: Draft = { ...draft, [activeSlot]: id };
    setDraft(next);
    const nextIds = GROUPS.map((group) => next[group]);
    const nextComplete = nextIds.every((value) => value !== undefined);
    const nextDistinct =
      nextComplete && new Set(nextIds.map((value) => value as number)).size === GROUPS.length;
    if (nextComplete && nextDistinct) {
      setAssignments(next as PieceAssignments);
    } else {
      setAssignments(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Piece Assignments
        </h2>
        <div className="grid grid-cols-6 gap-2">
          {GROUPS.map((group) => {
            const id = draft[group];
            const selectedName = nameForId(id);
            const label = PIECE_LABELS[group];
            return (
              <button
                key={group}
                type="button"
                aria-label={`${label}: ${selectedName ?? "not selected"}`}
                aria-pressed={activeSlot === group}
                onClick={() => setActiveSlot(group)}
                className={
                  "flex min-h-[120px] flex-col items-center rounded-md border p-2 " +
                  (activeSlot === group
                    ? "border-zinc-500 bg-zinc-100 dark:border-zinc-400 dark:bg-zinc-800"
                    : "border-zinc-300 dark:border-zinc-600")
                }
              >
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {label}
                </span>
                <span className="mt-2 text-sm text-zinc-700 dark:text-zinc-200">
                  {selectedName ?? "Select Pokémon"}
                </span>
                {id !== undefined && (
                  <span className="mt-1 text-xs text-zinc-400">#{id}</span>
                )}
              </button>
            );
          })}
        </div>
        {!complete && (
          <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
            Choose a Pokémon for every highlighted slot above.
          </p>
        )}
        {complete && !distinct && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            All six piece-group assignments must use distinct Pokemon
          </p>
        )}
        {complete && distinct && invalidCatalogId !== undefined && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            Catalog ID {invalidCatalogId} not found in Pokemon catalog
          </p>
        )}
      </div>

      {catalog && (
        <div className="mt-4 max-w-2xl">
          <h2 className="mb-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Select Pokemon
          </h2>
          <div className="grid grid-cols-8 gap-1">
            {catalog.map((pokemon) => {
              const usedByOtherSlot = GROUPS.some(
                (group) => group !== activeSlot && draft[group] === pokemon.id,
              );
              return (
                <button
                  key={pokemon.id}
                  type="button"
                  disabled={usedByOtherSlot}
                  onClick={() => handlePick(pokemon.id)}
                  className={
                    "rounded border px-1 py-1 text-xs " +
                    (usedByOtherSlot
                      ? "cursor-not-allowed border-zinc-200 text-zinc-300 dark:border-zinc-700 dark:text-zinc-600"
                      : "border-zinc-300 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800")
                  }
                >
                  {pokemon.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {assignments ? (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onSwitchToClassic}
            className="flex-1 rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-600"
          >
            Classic
          </button>
          <button
            type="button"
            disabled={!valid}
            className="flex-1 rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-200 dark:text-zinc-600 bg-zinc-600 dark:bg-zinc-500 hover:bg-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-2"
          >
            Start Game
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onSwitchToClassic}
          className="w-full rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-600"
        >
          Switch to Classic Chess
        </button>
      )}
    </div>
  );
}
