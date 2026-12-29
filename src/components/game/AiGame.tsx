"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { ChessBoard } from "@/components/chess/ChessBoard";
import { GameStatus } from "@/components/game/GameStatus";
import { PlayerStrip } from "@/components/game/PlayerStrip";
import {
  usePokemonCatalog,
  type PokemonCatalogContextValue,
} from "@/components/providers/PokemonCatalogProvider";
import { hasValidDifficulty, loadAiSetup, type AiSetup } from "@/lib/game/ai-setup";
import { useAiGame } from "@/lib/game/use-ai-game";
import {
  assignAiPokemon,
  validatePieceAssignments,
} from "@/lib/pokemon/assignments";
import type { PieceAssignments } from "@/lib/pokemon/types";
import type { GameSnapshot, MoveInput } from "@/lib/chess/types";

export type Difficulty = "easy" | "medium" | "hard";

export interface AiGameProvider {
  chooseMove: (snapshot: GameSnapshot) => MoveInput | null;
  name?: string;
}

export interface AiGameProps {
  code?: string;
  provider?: AiGameProvider;
}

interface PokemonValidation {
  error: string | null;
  ai: PieceAssignments | null;
}

const INVALID_ASSIGNMENTS_REDIRECT = "/?error=invalid-pokemon-assignments";

/**
 * Validates the stored human assignments against the catalog and computes the
 * AI's six disjoint Pokemon assignments exactly once per valid setup/catalog.
 */
function resolvePokemonAssignments(
  setup: AiSetup | null,
  catalogReady: boolean,
  catalogIds: ReadonlySet<number>
): PokemonValidation {
  if (!setup || setup.display !== "pokemon" || !catalogReady) {
    return { error: null, ai: null };
  }

  if (!setup.assignments) {
    return {
      error: "Pokemon piece assignments are required for Pokemon display.",
      ai: null,
    };
  }

  const validation = validatePieceAssignments(setup.assignments, catalogIds);
  if (!validation.valid) {
    return {
      error: validation.error ?? "Invalid Pokemon piece assignments.",
      ai: null,
    };
  }

  const ids = assignAiPokemon(setup.assignments, catalogIds);
  if (ids.length < 6) {
    return {
      error: "Not enough available Pokemon in the catalog to assign the AI.",
      ai: null,
    };
  }

  return {
    error: null,
    ai: { p: ids[0], n: ids[1], b: ids[2], r: ids[3], q: ids[4], k: ids[5] },
  };
}

function PageShell({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-900">
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-2xl font-semibold mb-4">AI Game</h1>
        {children}
      </div>
    </div>
  );
}

function CatalogErrorState({
  catalogState,
}: {
  catalogState: PokemonCatalogContextValue;
}): JSX.Element {
  return (
    <PageShell>
      <div
        role="alert"
        className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800"
      >
        {catalogState.error ?? "Failed to load catalog. Please try again."}
      </div>
      <button
        type="button"
        onClick={() => catalogState.retry()}
        className="mt-4 rounded-md border px-4 py-2 text-sm font-medium"
      >
        Retry
      </button>
    </PageShell>
  );
}

function InvalidAssignmentsState({ message }: { message: string }): JSX.Element {
  return (
    <PageShell>
      <div
        role="alert"
        className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800"
      >
        {message}
      </div>
    </PageShell>
  );
}

export function AiGame({ code, provider }: AiGameProps): JSX.Element | null {
  const router = useRouter();
  const catalogState = usePokemonCatalog();

  const [setup, setSetup] = useState<AiSetup | null>(null);
  const loadedRef = useRef(false);

  // Read the one-shot setup once on mount. Invalid or missing setup starts no
  // game and returns to the setup page.
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;

    let parsed: AiSetup | null = null;
    try {
      parsed = loadAiSetup();
    } catch {
      parsed = null;
    }

    if (!parsed || !hasValidDifficulty(parsed)) {
      router.replace("/");
      return;
    }

    // Reading the one-shot sessionStorage setup is an external-system sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSetup(parsed);
  }, [router]);

  const isPokemon = setup?.display === "pokemon";
  const catalogReady = catalogState.status === "ready" && !!catalogState.catalog;
  const catalogEntry = catalogState.catalog?.pokemon ?? null;

  const catalogIds = useMemo(
    () => new Set((catalogEntry ?? []).map((entry) => entry.id)),
    [catalogEntry]
  );

  // Computed once per setup/catalog; never re-rolled on render or turns.
  const pokemonValidation = useMemo(
    () => resolvePokemonAssignments(setup, catalogReady, catalogIds),
    [setup, catalogReady, catalogIds]
  );

  const assignmentsError = isPokemon ? pokemonValidation.error : null;
  const invalidRedirectedRef = useRef(false);

  useEffect(() => {
    if (!assignmentsError || invalidRedirectedRef.current) return;
    invalidRedirectedRef.current = true;
    router.replace(INVALID_ASSIGNMENTS_REDIRECT);
  }, [assignmentsError, router]);

  const gameReady = !!setup && hasValidDifficulty(setup) && (
    !isPokemon ||
    (catalogReady && !assignmentsError && pokemonValidation.ai !== null)
  );

  // `useAiGame` only ever receives difficulty and the optional injected
  // provider. Display/assignment/catalog state never crosses the rules hook.
  const hookOptions: {
    difficulty?: Difficulty;
    provider?: AiGameProvider;
  } = {};
  if (provider) hookOptions.provider = provider;
  if (setup && gameReady) hookOptions.difficulty = setup.difficulty;

  const { snapshot } = useAiGame(hookOptions);

  if (!setup) {
    return null;
  }

  if (isPokemon) {
    if (catalogState.status === "error") {
      return <CatalogErrorState catalogState={catalogState} />;
    }
    if (!catalogReady) {
      return (
        <PageShell>
          <div role="status" className="p-4 text-sm text-zinc-600">
            Loading Pokemon catalog…
          </div>
        </PageShell>
      );
    }
    if (assignmentsError) {
      return <InvalidAssignmentsState message={assignmentsError} />;
    }
  }

  const isGameOver =
    snapshot.status !== "ongoing" && snapshot.status !== "check";
  const canMove = !isGameOver && snapshot.turn === "w";
  const winner =
    snapshot.result === "w" || snapshot.result === "b"
      ? snapshot.result
      : undefined;

  const pieceAssignments =
    isPokemon && setup.assignments && pokemonValidation.ai
      ? { w: setup.assignments, b: pokemonValidation.ai }
      : null;

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-900">
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-2xl font-semibold mb-4">
          {code ? `Game ${code}` : "AI Game"}
        </h1>

        <GameStatus
          status={snapshot.status}
          check={snapshot.status === "check"}
          winner={winner}
          viewerColor="w"
          onMove={isGameOver ? undefined : snapshot.turn}
        />

        <PlayerStrip color="b" />

        <ChessBoard
          squares={snapshot.board}
          viewerColor="w"
          onSelect={() => {}}
          onMove={() => {}}
          canMove={canMove}
          display={isPokemon ? "pokemon" : "classic"}
          pieceAssignments={pieceAssignments}
          catalog={isPokemon ? catalogEntry : null}
        />

        <PlayerStrip color="w" />
      </div>
    </div>
  );
}
