"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { PieceAssignmentPicker } from "./PieceAssignmentPicker";
import {
  inspectJoinCode,
  joinRoom,
  PvpApiError,
  type RoomDisplay,
} from "@/lib/pvp/room-api-client";
import { validatePieceAssignments } from "@/lib/pokemon/assignments";
import type { PieceAssignments } from "@/lib/pokemon/types";
import { usePokemonCatalog } from "@/components/providers/PokemonCatalogProvider";

const INCOMPLETE_MESSAGE = "Assign a distinct Pokémon to each of the six piece groups.";
const UNUSABLE_CODE_MESSAGE = "That join code can't be used to join a game. Check it and try again.";

function toJoinErrorMessage(error: unknown): string {
  if (error instanceof PvpApiError) {
    switch (error.code) {
      case "invalid_code":
      case "room_not_found":
      case "room_not_joinable":
      case "room_full":
      case "already_participant":
        return UNUSABLE_CODE_MESSAGE;
      case "invalid_assignments":
        return "Check your Pokémon assignments: six distinct Pokémon are required.";
      default:
        return "Could not join the room. Please try again.";
    }
  }
  return "Could not join the room. Please try again.";
}

/**
 * Guest-side PvP join by code. Continue inspects the host's room first:
 * classic rooms join with no assignments and never block on the catalog;
 * Pokemon rooms show the host display read-only plus the guest's own
 * picker (host Pokémon may be reused). Success navigates via the
 * router to the lobby.
 */
export function PvpJoinForm(): JSX.Element {
  const router = useRouter();
  const { status, catalog, error: catalogError, retry } = usePokemonCatalog();
  const [code, setCode] = useState("");
  const [inspection, setInspection] = useState<{ code: string; display: RoomDisplay } | null>(
    null,
  );
  const [assignments, setAssignments] = useState<PieceAssignments | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const entries = useMemo(
    () => catalog?.pokemon.map((entry) => ({ id: entry.id, name: entry.name })) ?? null,
    [catalog],
  );
  const catalogIds = useMemo(
    () => new Set((entries ?? []).map((entry) => entry.id)),
    [entries],
  );

  const isPokemon = inspection?.display === "pokemon";
  const validation =
    isPokemon && assignments !== null
      ? validatePieceAssignments(assignments, catalogIds)
      : null;
  const pokemonError = isPokemon
    ? assignments === null
      ? INCOMPLETE_MESSAGE
      : validation && !validation.valid
        ? (validation.error ?? INCOMPLETE_MESSAGE)
        : null
    : null;
  const canJoin =
    !submitting &&
    inspection !== null &&
    (!isPokemon || (status === "ready" && assignments !== null && validation?.valid === true));

  async function handleContinue() {
    if (submitting) return;
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Enter a join code.");
      setInspection(null);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await inspectJoinCode(trimmed);
      setInspection({ code: trimmed, display: result.display });
      setAssignments(null);
    } catch (cause) {
      setError(toJoinErrorMessage(cause));
      setInspection(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin() {
    if (submitting || !inspection) return;
    if (isPokemon && !canJoin) return;
    setSubmitting(true);
    setError(null);
    try {
      const state = isPokemon
        ? await joinRoom({
            code: inspection.code,
            assignments: assignments as PieceAssignments,
          })
        : await joinRoom({ code: inspection.code });
      router.push(`/pvp/${state.room.code}`);
    } catch (cause) {
      setError(toJoinErrorMessage(cause));
      setSubmitting(false);
    }
  }

  return (
    <section aria-label="Join a PvP room" className="space-y-4">
      <h2 className="text-base font-medium text-zinc-800 dark:text-zinc-100">Join a PvP room</h2>

      <label className="block space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
        Join code
        <input
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setInspection(null);
            setAssignments(null);
            setError(null);
          }}
          placeholder="Join code"
          className="block w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        />
      </label>

      {inspection === null && (
        <button
          type="button"
          disabled={submitting}
          onClick={handleContinue}
          className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Checking..." : "Continue"}
        </button>
      )}

      {isPokemon && (
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Pokémon display (chosen by the host)
          </p>
          {status === "ready" && entries ? (
            <PieceAssignmentPicker
              catalog={entries}
              setCatalog={() => {}}
              assignments={assignments}
              setAssignments={setAssignments}
              onSwitchToClassic={() => {}}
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
          )}
          {pokemonError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {pokemonError}
            </p>
          )}
        </div>
      )}

      {inspection !== null && (
        <button
          type="button"
          disabled={!canJoin}
          onClick={handleJoin}
          className="w-full rounded-md border px-4 py-2 text-sm font-medium text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Joining..." : "Join"}
        </button>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}
