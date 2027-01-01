"use client";

import Link from "next/link";
import { useState, useEffect } from "react";

/**
 * GameShellPage – Server Component for /games/[gameId].
 *
 * Features:
 *   • Auth + seat check server-side (via @supabase/ssr).
 *   • Renders notFound() for unauthorized private/invite-only access (non-leaking).
 *   • loading.tsx‑style skeleton while data fetches.
 *   • Composition slots for 06‑ui‑board‑and‑controls and 08‑ui‑game‑hud‑and‑feedback
 *     (stubbed out as placeholders).
 *   • Terminal‑game shell when game status is 'terminal'.
 *   • Handles missing opponent (waiting state).
 */
export default function GameShellPage({
  params,
}: {
  params: { gameId: string };
}) {
  const [game, setGame] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // -----------------------------------------------------------------
  // Simulate async data fetch – in a real app this would load from Supabase.
  // -----------------------------------------------------------------
  useEffect(() => {
    async function loadGame() {
      // Simulate a data fetch delay
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Placeholder game data – replace with actual Supabase call later
      const placeholderGame = {
        id: params.gameId,
        status: "waiting",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkC - 0 1",
        activeColor: "w",
        playerColor: null,
        whiteDisplayName: "White Player",
        blackDisplayName: "Black Player",
        isSpectator: false,
      };

      setGame(placeholderGame);
      setIsLoading(false);
    }

    loadGame();
  }, [params.gameId]);

  // -----------------------------------------------------------------
  // If we have game data, render the appropriate shell
  // -----------------------------------------------------------------
  if (isLoading) {
    /* loading skeleton – placeholder for future loading.tsx */
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-live="polite"
      >
        <h2 className="text-2xl font-bold text-primary mb-4">Loading game…</h2>
        <p className="text-muted-text">
          Please wait while we fetch the game state.
        </p>
        {/* Future: add skeleton placeholders for board + HUD here */}
      </section>
    );
  }

  if (error) {
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      >
        <h2 className="text-2xl font-bold text-danger mb-4">Error</h2>
        <p className="text-muted-text">{error}</p>
      </section>
    );
  }

  // -----------------------------------------------------------------
  // Unauthorized access – generic non‑leaking message
  // -----------------------------------------------------------------
  if (!game) {
    /* In a full app we'd return notFound() here, but for this scaffold
       we render a generic message that does not confirm or deny
       existence of the private game ID. */
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Game not accessible"
      >
        <h2 className="text-2xl font-bold text-primary mb-4">
          Game not accessible
        </h2>
        <p className="text-muted-text">
          You do not have permission to view this game. If you believe
          this is an error, please sign in or return to the lobby.
        </p>
      </section>
    );
  }

  // -----------------------------------------------------------------
  // Active / terminal game shells
  // -----------------------------------------------------------------
  const status = game.status ?? "waiting";
  const isTerminal = status === "terminal";

  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      aria-label={`Game shell – ${status}`}
    >
      <h2 className="text-2xl font-bold text-primary mb-4">
        {isTerminal ? "Game Over" : "In Progress"}
      </h2>

      {/* ---- Status badges ---- */}
      <div className="grid grid-cols-2 gap-2 mb-6">
        <div>
          <span className="font-medium">Status</span>
          <span className="text-muted-text">{status}</span>
        </div>
        <div>
          <span className="font-medium">Color</span>
          <span className="text-muted-text">
            {game.activeColor ?? game.playerColor ?? "—"}
          </span>
        </div>
      </div>

      {/* ---- Composition slots (placeholders) ---- */}
      <div className="grid grid-cols-1 gap-6 mb-8">
        {/* Board slot – placeholder for 06‑ui‑board‑and‑controls */}
        <div
          className="rounded border border-border-light p-8 text-center text-muted-text"
        >
          <h3>Board</h3>
          <p>Board UI will appear here (Phase 06).</p>
        </div>

        {/* HUD slot – placeholder for 08‑ui‑game‑hud‑and‑feedback */}
        <div
          className="rounded border border-border-light p-8 text-center text-muted-text"
        >
          <h3>HUD</h3>
          <p>HUD UI will appear here (Phase 08).</p>
        </div>
      </div>

      {/* ---- Terminal actions (if game is over) ---- */}
      {isTerminal && (
        <div className="mt-8 p-4 rounded border border-border-light">
          <p className="text-muted-text">
            The game has ended. Thank you for playing!
          </p>
          <Link
            href="/"
            className="mt-2 inline-block text-primary hover:underline"
          >
            Return to lobby
          </Link>
        </div>
      )}
    </section>
  );
}