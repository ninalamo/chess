"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { DisplaySelector } from "./DisplaySelector";
import { PieceAssignmentPicker } from "./PieceAssignmentPicker";
import { createRoom, PvpApiError, type RoomDisplay } from "@/lib/pvp/room-api-client";
import { validatePieceAssignments } from "@/lib/pokemon/assignments";
import type { PieceAssignments } from "@/lib/pokemon/types";
import { usePokemonCatalog } from "@/components/providers/PokemonCatalogProvider";

const INCOMPLETE_MESSAGE = "Assign a distinct Pokémon to each of the six piece groups.";

function toCreateErrorMessage(error: unknown): string {
  if (error instanceof PvpApiError) {
    if (error.code === "invalid_assignments") {
      return "Check your Pokémon assignments: six distinct Pokémon are required.";
    }
    return "Could not create the room. Please try again.";
  }
  return "Could not create the room. Please try again.";
}

/**
 * Host-side PvP room creation. Classic (the default) never needs
 * assignments or the catalog; Pokemon requires six complete distinct
 * own assignments validated against the catalog before `createRoom`.
 * On success the router navigates to the lobby, preserving the
 * in-memory anonymous session.
 */
export function PvpCreateForm(): JSX.Element {
  const router = useRouter();
  const { status, catalog, error: catalogError, retry } = usePokemonCatalog();
  const [display, setDisplay] = useState<RoomDisplay>("classic");
  const [assignments, setAssignments] = useState<PieceAssignments | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const entries = useMemo(
    () => catalog?.pokemon.map((entry) => ({ id: entry.id, name: entry.name })) ?? null,
    [catalog],
  );
  const catalogIds = useMemo(
    () => new Set((entries ?? []).map((entry) => entry.id)),
    [entries],
  );

  const validation =
    display === "pokemon" && assignments !== null
      ? validatePieceAssignments(assignments, catalogIds)
      : null;
  const pokemonError =
    display === "pokemon"
      ? assignments === null
        ? INCOMPLETE_MESSAGE
        : validation && !validation.valid
          ? (validation.error ?? INCOMPLETE_MESSAGE)
          : null
      : null;
  const canSubmit =
    !submitting &&
    (display === "classic" || (status === "ready" && assignments !== null && validation?.valid === true));

  async function handleCreate() {
    if (submitting) return;
    if (display === "pokemon" && !canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const state =
        display === "pokemon"
          ? await createRoom({ display, assignments: assignments as PieceAssignments })
          : await createRoom({ display });
      router.push(`/pvp/${state.room.code}`);
    } catch (error) {
      setSubmitError(toCreateErrorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <section aria-label="Create a PvP room" className="space-y-4">
      <h2 className="text-base font-medium text-zinc-800 dark:text-zinc-100">
        Create a PvP room
      </h2>

      <DisplaySelector
        display={display}
        setDisplay={setDisplay}
        assignments={assignments}
        setAssignments={setAssignments}
        catalog={entries}
        setCatalog={() => {}}
      />

      {display === "pokemon" &&
        (status === "ready" && entries ? (
          <PieceAssignmentPicker
            catalog={entries}
            setCatalog={() => {}}
            assignments={assignments}
            setAssignments={setAssignments}
            onSwitchToClassic={() => {
              setAssignments(null);
              setDisplay("classic");
            }}
          />
        ) : status === "error" ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {catalogError ?? "Pokémon catalog unavailable."}
            </p>
            <button
              type="button"
              onClick={retry}
              className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Retry
            </button>
          </div>
        ) : (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading Pokémon catalog...</p>
        ))}

      {pokemonError && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {pokemonError}
        </p>
      )}

      {submitError && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {submitError}
        </p>
      )}

      <button
        type="button"
        disabled={!canSubmit}
        onClick={handleCreate}
        className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? "Creating..." : "Create Room"}
      </button>
    </section>
  );
}
