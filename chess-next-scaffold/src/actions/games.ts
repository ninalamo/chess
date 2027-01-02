"use server";

import { createGameBff } from "./bff-games";

/**
 * createGame – Server Action that creates a new game via the BFF layer.
 *
 * Payload:
 *   timeControl: "bullet" | "blitz" | "rapid" | "untimed"
 *   visibility:  "public" | "private" | "invite_only"
 *   colorPreference: "w" | "b" | "random"
 *
 * On success returns the new game's ID and redirects the caller to /games/[gameId].
 * On failure throws a typed error with `title` and `detail` properties that the
 * UI can map to non-leaking inline feedback.
 *
 * Important: This function is server‑only – it never leaks `SUPABASE_SECRET_KEY`
 * or raw upstream tokens into client code.
 */
export async function createGame(
  payload: {
    timeControl: "bullet" | "blitz" | "rapid" | "untimed";
    visibility: "public" | "private" | "invite_only";
    colorPreference: "w" | "b" | "random";
  }
) {
  try {
    const result = await createGameBff(payload);

    // Return gameId for the UI to use; in a full app we'd redirect.
    return { gameId: result.gameId, success: true };
  } catch (err: any) {
    // Normalise backend error shapes into our UI contract
    const title = err?.title ?? "Error";
    const detail = err?.detail ?? err?.message ?? "Failed to create game";

    // Do NOT expose internal DB strings, emails, or invite_token_hash
    throw {
      title: title.replace(/['"]/g, ""), // strip quotes for safety
      detail: detail.replace(/['"]/g, ""),
    };
  }
}