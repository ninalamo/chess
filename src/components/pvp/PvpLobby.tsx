"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { usePvpRoom } from "@/lib/pvp/use-pvp-room";

function toLobbyErrorMessage(error: string): string {
  switch (error) {
    case "room_not_found":
    case "invalid_code":
      return "This room was not found.";
    case "not_participant":
      return "You are not a participant in this room.";
    default:
      return "Could not load this room. Please try again.";
  }
}

/**
 * PvP lobby (client). Receives the room `code` as a prop from the
 * Server Component page — never `useParams()` — and owns the realtime
 * room hook. Host Start is enabled only in `ready`; `playing`
 * navigates to the game page; `closed` shows a terminal notice.
 */
export function PvpLobby({ code }: { code: string }): JSX.Element {
  const router = useRouter();
  const { state, loading, error, isHost, canStart, canLeave, start, leave, refresh } =
    usePvpRoom({ code, scope: "lobby" });

  useEffect(() => {
    if (state?.room.status === "playing") {
      router.push(`/pvp/${code}/game`);
    }
  }, [state, code, router]);

  if (error && !state) {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {toLobbyErrorMessage(error)}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Back to home
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return <p role="status">Loading room...</p>;
  }

  const { room, players, you } = state;

  if (room.status === "closed") {
    return (
      <div className="space-y-4">
        <p className="text-sm">
          This room is closed. The join code can no longer be used.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Back to home
        </button>
      </div>
    );
  }

  if (room.status === "finished" || room.status === "abandoned") {
    return (
      <div className="space-y-4">
        <p className="text-sm">This room has ended.</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Back to home
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Join code: <span data-testid="room-code">{room.code}</span>
      </p>
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        Display: {room.display === "pokemon" ? "Pokemon" : "Classic"}
      </p>

      <ul className="space-y-1 text-sm">
        {players.map((player) => (
          <li key={player.userId}>
            {player.role === "host" ? "Host" : "Guest"}
            {player.userId === you.userId ? " (you)" : ""}
          </li>
        ))}
      </ul>

      {isHost ? (
        <div className="space-y-2">
          <button
            type="button"
            disabled={!canStart}
            onClick={() => void start()}
            className="rounded-md border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            Start Game
          </button>
          {room.status === "waiting" && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Waiting for a guest to join...
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Waiting for the host to start the game...
        </p>
      )}

      {loading && <p role="status" className="text-sm">Loading room...</p>}

      {canLeave && (
        <button
          type="button"
          onClick={async () => {
            await leave();
            router.push("/");
          }}
          className="rounded-md border px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Leave room
        </button>
      )}
    </div>
  );
}
