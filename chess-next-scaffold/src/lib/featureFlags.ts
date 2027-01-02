/**
 * Feature flags for optional UI additions.
 *
 * Values are read from `process.env.FEATURE_*` environment variables.
 * If an env var is not set, the flag defaults to `false` so the app
 * works out‑of‑the‑box. Flags that are always‑on (like piece customization)
 * are omitted from this utility.
 *
 * To enable a flag in development or CI, add it to `.env.local`:
 *   FEATURE_ENABLE_AI_SUGGESTIONS=true
 *   FEATURE_ENABLE_NEW_BOARD_LAYOUT=true
 * etc.
 */

// ---------------------------------------------------------------------------
// Flag names – keep these in sync with usage across the codebase.
// ---------------------------------------------------------------------------
export type FeatureFlagName =
  | "ENABLE_AI_SUGGESTIONS"
  | "ENABLE_NEW_BOARD_LAYOUT";

// ---------------------------------------------------------------------------
// Central flag object – each key maps to the env‑var name (without the
// FEATURE_ prefix) and a default boolean value.
// ---------------------------------------------------------------------------
const featureFlags: Record<FeatureFlagName, boolean> = {
  // AI-powered move suggestions (future feature)
  ENABLE_AI_SUGGESTIONS:
    process.env.ENABLE_AI_SUGGESTIONS === "true" ||
    process.env.FEATURE_ENABLE_AI_SUGGESTIONS === "true",

  // New board layout experiment
  ENABLE_NEW_BOARD_LAYOUT:
    process.env.FEATURE_ENABLE_NEW_BOARD_LAYOUT === "true",
};

// ---------------------------------------------------------------------------
// Simple export – consumers can import the whole object or individual flags.
// ---------------------------------------------------------------------------
export { featureFlags };

// ---------------------------------------------------------------------------
// Helper – returns true if the given flag is enabled.
// Accepts a string; validates it against the known FeatureFlagName values.
// ---------------------------------------------------------------------------
export function isEnabled(flag: string): boolean {
  switch (flag) {
    case "ENABLE_AI_SUGGESTIONS":
      return featureFlags.ENABLE_AI_SUGGESTIONS;
    case "ENABLE_NEW_BOARD_LAYOUT":
      return featureFlags.ENABLE_NEW_BOARD_LAYOUT;
    default:
      console.warn(`Unknown feature flag: "${flag}"`);
      return false;
  }
}

// ---------------------------------------------------------------------------
// Hook for React components – re‑reads the flag on mount so that env‑var
// changes (e.g. in a development restart) are picked up immediately.
// ---------------------------------------------------------------------------
// (Use: const enabled = useFeature(FeatureFlagName.ENABLE_AI_SUGGESTIONS);)
export function useFeature(flag: FeatureFlagName): boolean {
  // Runtime check – the hook reads the same `featureFlags` constant.
  // No re‑fetch needed because values come from process.env, which is stable
  // for the lifetime of the Node process.
  return isEnabled(flag);
}