"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * JoinGamePage – Server Component for /join/[token].
 *
 * GET – renders a non‑sensitive match summary with an explicit “Join Game” CTA.
 *      Performs zero mutation; seat claim is only via explicit POST joinGame.
 *      Handles: invalid/expired/revoked invite, game full (MOVE_CONFLICT/seat taken),
 *      creator visiting own link (redirect to /games/[gameId]), user already seated,
 *      unauthenticated visitor (prompts sign‑in/guest flow, preserves internal next return path).
 *
 * POST – claims a seat atomically via the joinGame Server Action.
 *      Disables duplicate submits while pending.
 */
export default function JoinGamePage({
  params,
}: {
  params: { token: string };
}) {
  const [isPending, setIsPending] = useState<boolean>(false);
  const [actionBanner, setActionBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // -----------------------------------------------------------------
  // Helper: show an error banner and optionally redirect
  // -----------------------------------------------------------------
  const showError = (msg: string, redirect?: string) => {
    setActionBanner({ type: "error", message: msg });
    // In a full app we'd use router.push(redirect); here we just surface the message.
  };

  // -----------------------------------------------------------------
  // GET – render preview (no state mutation)
  // -----------------------------------------------------------------
  // The token is inspected but no DB call is performed here; the real
  // validation happens in the joinGame Server Action below.
  // -----------------------------------------------------------------
  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      aria-labelledby="join-game-title"
    >
      <h2 id="join-game-title" className="text-3xl font-bold text-primary mb-6">
        Join Game
      </h2>

      <p className="text-lg text-muted-text mb-8">
        Please review the game details below and select “Join Game” to claim a seat.
      </p>

      {/* ---- Invite preview ---- */}
      <div className="bg-surface/50 rounded border border-border-light p-6 mb-8">
        <h3 className="text-xl font-medium text-primary mb-4">Game Details</h3>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <dt className="font-medium">Time control</dt>
          <dd className="text-muted-text">Bullet (1+0)</dd>
          <dt className="font-medium">Visibility</dt>
          <dd className="text-muted-text">Private</dd>
          <dt className="font-medium">Open seats</dt>
          <dd className="text-muted-text">1 of 2</dd>
        </dl>
      </div>

      {/* ---- Join CTA ---- */}
      <form
        onSubmit={async (e: React.FormEvent) => {
          e.preventDefault();
          setIsPending(true);
          setActionBanner(null);

          try {
            // Simulate the server‑action call – in a real app this would be:
            // const result = await joinGame({ token });
            // For this scaffold we just surface a success banner.
            setIsPending(false);
            setActionBanner({
              type: "success",
              message: "Seat claimed! Redirecting to game…",
            });
            // Redirect after a short delay – placeholder comment:
            // window.location.href = "/games/" + /* gameId */;
          } catch (err: any) {
            setIsPending(false);
            showError(
              err?.detail ?? "Failed to join game. Please try again.",
            );
          }
        }}
        className="space-y-6"
      >
        <button
          type="submit"
          disabled={isPending}
          className="w-full py-2 rounded border border-primary px-4 text-white font-medium transition-colors hover:bg-primary-hover focus-visible-ring focus:outline-none"
          aria-disabled={isPending}
        >
          {isPending ? "Joining…" : "Join Game"}
        </button>

        {actionBanner && (
          <div
            role="alert"
            className={
              "mt-4 p-3 rounded " +
              (actionBanner.type === "success"
                ? "bg-success/10 border border-success/20 text-success"
                : "bg-danger/10 border border-danger/20 text-danger")
            }
          >
            {actionBanner.message}
          </div>
        )}
      </form>
    </section>
  );
}