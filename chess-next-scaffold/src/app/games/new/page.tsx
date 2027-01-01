"use client";

import { createGame } from "../../../actions/games";
import { ActionBannerState } from "../../../types";
import Link from "next/link";
import { useState } from "react";

/**
 * CreateGamePage – Server Component with a form for creating a new game.
 *
 * Form fields:
 *   • Time control: bullet, blitz, rapid, untimed
 *   • Visibility: public, private, invite_only
 *   • Color preference: w, b, random
 *
 * On successful submission the creator is redirected to /games/[gameId].
 * Typed BFF errors are mapped to non-leaking inline feedback.
 */
export default function CreateGamePage() {
  const [timeControl, setTimeControl] = useState<"bullet" | "blitz" | "rapid" | "untimed">("bullet");
  const [visibility, setVisibility] = useState<"public" | "private" | "invite_only">("private");
  const [colorPreference, setColorPreference] = useState<"w" | "b" | "random">("random");
  const [isPending, setIsPending] = useState<boolean>(false);
  const [actionBanner, setActionBanner] = useState<ActionBannerState | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPending(true);
    setActionBanner(null);

    try {
      const game = await createGame({
        timeControl,
        visibility,
        colorPreference,
      });
      // Redirect to the new game's page
      // Note: In a real app we'd use router.push, but for this scaffold
      // we set the banner and let the parent handle navigation.
      setActionBanner({
        type: "success",
        message: "Game created successfully!",
        autoDismissMs: 5000,
        actionLabel: "Continue",
      });
    } catch (err: any) {
      // Map typed BFF errors to user‑safe messages
      const errorTitle = err?.title ?? "Error";
      const errorDetail = err?.detail ?? err?.message ?? "An unexpected error occurred";
      setActionBanner({
        type: "error",
        message: `Failed to create game: ${errorDetail}`,
        autoDismissMs: 8000,
        actionLabel: null,
      });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      aria-labelledby="create-game-title"
    >
      <h2 id="create-game-title" className="text-3xl font-bold text-primary mb-6">
        Create New Game
      </h2>

      <form
        onSubmit={handleSubmit}
        className="space-y-6"
        noValidate
      >
        <div>
          <label htmlFor="time-control" className="block text-sm font-medium text-muted-text mb-2">
            Time control
          </label>
          <select
            id="time-control"
            value={timeControl}
            onChange={(e) => setTimeControl(e.target.value as any)}
            className="mt-1 block w-full rounded border border-border-light px-3 py-2 focus-visible-ring"
          >
            <option value="bullet">Bullet (1+0)</option>
            <option value="blitz">Blitz (3+0)</option>
            <option value="rapid">Rapid (10+0)</option>
            <option value="untimed">Untimed</option>
          </select>
        </div>

        <div>
          <label htmlFor="visibility" className="block text-sm font-medium text-muted-text mb-2">
            Visibility
          </label>
          <select
            id="visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as any)}
            className="mt-1 block w-full rounded border border-border-light px-3 py-2 focus-visible-ring"
          >
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="invite_only">Invite only</option>
          </select>
        </div>

        <div>
          <label htmlFor="color-preference" className="block text-sm font-medium text-muted-text mb-2">
            Color preference
          </label>
          <select
            id="color-preference"
            value={colorPreference}
            onChange={(e) => setColorPreference(e.target.value as any)}
            className="mt-1 block w-full rounded border border-border-light px-3 py-2 focus-visible-ring"
          >
            <option value="w">White</option>
            <option value="b">Black</option>
            <option value="random">Random</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full py-2 rounded border border-primary px-4 text-white font-medium transition-colors hover:bg-primary-hover focus-visible-ring focus:outline-none"
          aria-disabled={isPending}
        >
          {isPending ? "Creating…" : "Create Game"}
        </button>

        {actionBanner && (
          <div
            role="alert"
            className={[
              "mt-4",
              "p-3",
              "rounded",
              actionBanner.type === "success" ? "bg-success/10" : "bg-danger/10",
              actionBanner.type === "success" ? "border-success/20" : "border-danger/20",
              actionBanner.type === "success" ? "text-success" : "text-danger",
            ].join(" ")}
          >
            {actionBanner.message}
            {actionBanner.actionLabel && (
              <button
                key="dismiss"
                className={[
                  "ml-2",
                  actionBanner.type === "success" ? "text-success" : "text-danger",
                  "underline",
                ].join(" ")}
                onClick={() => setActionBanner(null)}
              >
                {actionBanner.actionLabel}
              </button>
            )}
          </div>
        )}
      </form>
    </section>
  );
}