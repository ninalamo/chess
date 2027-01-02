import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { isEnabled, useFeature, featureFlags } from "../featureFlags";

// Mock process.env before each test
beforeEach(() => {
  // @ts-ignore – vitest has noEnv setting
  process.env.FEATURE_ENABLE_AI_SUGGESTIONS = "true";
  process.env.FEATURE_ENABLE_NEW_BOARD_LAYOUT = "false";
});

afterEach(() => {
  // Clean up env vars
  delete process.env.FEATURE_ENABLE_AI_SUGGESTIONS;
  delete process.env.FEATURE_ENABLE_NEW_BOARD_LAYOUT;
});

describe("featureFlags utility", () => {
  test("isEnabled returns true for AI suggestions when env var is set", () => {
    expect(isEnabled("ENABLE_AI_SUGGESTIONS")).toBe(true);
  });

  test("isEnabled returns false for AI suggestions when env var is not set", () => {
    // Reset to default
    delete process.env.FEATURE_ENABLE_AI_SUGGESTIONS;
    expect(isEnabled("ENABLE_AI_SUGGESTIONS")).toBe(false);
  });

  test("isEnabled returns false for unknown flag", () => {
    expect(isEnabled("NONEXISTENT_FLAG")).toBe(false);
  });

  test("useFeature returns same value as isEnabled", () => {
    expect(isEnabled("ENABLE_AI_SUGGESTIONS")).toBe(useFeature("ENABLE_AI_SUGGESTIONS"));
  });

  test("featureFlags object has expected keys", () => {
    expect(featureFlags).toHaveProperty("ENABLE_AI_SUGGESTIONS");
    expect(featureFlags).toHaveProperty("ENABLE_NEW_BOARD_LAYOUT");
  });
});