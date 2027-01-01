/**
 * Shared type definitions for the chess lobby routing area.
 */

export type ActionBannerState = {
  type: "success" | "error" | "info";
  message: string;
  autoDismissMs: number | null;
  actionLabel: string | null;
};

export type CreateGameFormState = {
  timeControl: "bullet" | "blitz" | "rapid" | "untimed" | string;
  visibility: "public" | "private" | "invite_only";
  colorPreference: "w" | "b" | "random";
  isPending: boolean;
  error: string | null;
};