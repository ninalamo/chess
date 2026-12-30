"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { usePvpRoom } from "@/lib/pvp/use-pvp-room";
import { usePvpGame } from "@/lib/pvp/use-pvp-game";

import { ChessBoard } from "@/components/chess/ChessBoard";
import { GameStatus } from "@/components/chess/GameStatus";
import { PlayerStrip } from "@/components/chess/PlayerStrip";
import { useQuest } from "@/components/setup/ModeSelector";

function toGameErrorMessage(error: string): string {
  switch (error) {
    case "room_not_found":
    case "invalid_code":
      return "This room was not found.";
    case "not_participant":
      return "You are not a participant in this room.";
    default:
      return "Could not load this game. Please try again.";
  }
}

/**
 * PvP game (client). Receives the room `code` as a prop from the
 * Server Component page — never `useParams()` — and owns the game
 * hook + board rendering. Navigates to lobby on exit; disables
 * moves when the game is finished/abandoned/closed.
 */
export function PvpGame({ code }: { code: string }): JSX.Element {
  const router = useRouter();

  // Lobby-mode hook (waiting/ready/playing scope) + gameplay hook
  const lobby = usePvpRoom({ code, scope: "lobby" });
  const game = usePvpGame({ code });

  // If lobby shows error with no state, surface it here
  if (lobby.error && !lobby.state) {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {toGameErrorMessage(lobby.error)}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void router.push("/")}
            className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Back to home
          </button>
        </div>
      </div>
    );
  }

  // If lobby has no state yet, show loading (or fall through to game hook)
  if (!lobby.state) {
    return <p role="status">Loading room...</p>;
  }

  // Derive display and viewer color from lobby state
  const { room, players, you } = lobby.state;
  const display: "classic" | "pokemon" = room.display === "pokemon" ? "pokemon" : "classic";
  const isHost: boolean = you.role === "host";
  const viewerColor: "w" | "b" = isHost ? "w" : "b";

  // If lobby status is waiting/ready, redirect to lobby page (host starts game)
  if (room.status === "waiting" || room.status === "ready") {
    // Host starts; guest just waits. Redirect after a short delay or show message.
    // Here we redirect the host; guest stays.
    if (isHost) {
      void router.push(`/pvp/${code}/lobby`);
    }
    return (
      <div className="space-y-4">
        <p className="text-sm">
          Waiting for guests...{" "}(host redirecting to lobby)}
        </p>
        <button
          type="button"
          onClick={() => void router.push("/")}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Back to home
        </button>
      </div>
    );
  }

  // If lobby status is finished/abandoned/closed, show terminal state
  if (room.status === "finished" || room.status === "abandoned") {
    return (
      <div className="space-y-4">
        <p className="text-sm">This game has ended.</p>
        <p className="text-sm">
          {room.result === "w"
            ? "White wins"
            : room.result === "b"
              ? "Black wins"
              : "Draw"}
        </p>
        <button
          type="button"
          onClick={() => void router.push("/")}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Back to home
        </button>
      </div>
    );
  }

  if (room.status === "closed") {
    return (
      <div className="space-y-4">
        <p className="text-sm">This room is closed. The join code can no longer be used.</p>
        <button
          type="button"
          onClick={() => void router.push("/")}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Back to home
        </button>
      </div>
    );
  }

  // --- Playing state ---
  const { room, players, you } = lobby.state;

  // Derive both sides' pieceAssignments (Pokemon) or null for classic
  const whiteAssignments = display === "pokemon"
    ? (players.find((p) => p.role === "host")?.pieceAssignments ?? null)
    : null;
  const blackAssignments = display === "pokemon"
    ? (players.find((p) => p.role === "guest")?.pieceAssignments ?? null)
    : null;

  // ChessBoard props
  const boardProps = {
    display,
    viewerColor: viewerColor,
    whitePieceAssignments: whiteAssignments,
    blackPieceAssignments: blackAssignments,
    onMove: game.submitMove,
    isLoading: game.loading,
    error: game.error,
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          Display: {display === "pokemon" ? "Pokemon" : "Classic"}
        </p>

        {display === "pokemon" && whiteAssignments && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Host pieces: {whiteAssignments.join(", ")}
          </p>
        )}

        {display === "pokemon" && blackAssignments && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Guest pieces: {blackAssignments.join(", ")}
          </p>
        )}

        <ChessBoard {...boardProps} />

        <GameStatus
          turn={game.turn}
          result={game.result}
          isGameOver={room.status !== "playing"}
        />

        <PlayerStrip
          viewerColor={viewerColor}
          isHost={isHost}
          pieceAssignments={display === "pokemon" ? whiteAssignments : null}
        />
      </div>

      {game.loading && <p role="status">Loading position...</p>}

      {game.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {toGameErrorMessage(game.error)}
        </p>
      )}

      {game.result && (
        <p className="text-sm">Game result: {game.result}</p>
      )}
    </div>
  );
}