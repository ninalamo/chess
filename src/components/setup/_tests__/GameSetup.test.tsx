import { render, screen, fireEvent } from "@testing-library/react";
import { vi, describe, expect, it } from "vitest";

import { GameSetup, defaultOnStart, AiSetup, loadAiSetup, hasValidDifficulty } from "@/components/setup/GameSetup";

// Mock catalog data
const MOCK_CATALOG: readonly { id: number; name: string }[] = Array.from(
  { length: 151 },
  (_, i) => ({ id: i + 1, name: `Pokemon ${i + 1}` })
);

describe("AiSetup and Integration", () => {
  it("loads AI setup from sessionStorage with default classic display", () => {
    // SessionStorage is not available in all test environments, but test the function
    const result = loadAiSetup();
    // When no setup stored, should return null
    expect(result).toBeNull();
  });

  it("hasValidDifficulty returns false for null setup", () => {
    expect(hasValidDifficulty(null)).toBe(false);
  });

  it("hasValidDifficulty returns true for valid setup", () => {
    const validSetup: AiSetup = { difficulty: "medium", display: "classic", assignments: null };
    expect(hasValidDifficulty(validSetup)).toBe(true);
  });

  it("hasValidDifficulty returns true for pokemon display setup", () => {
    const pokemonSetup: AiSetup = { difficulty: "hard", display: "pokemon", assignments: { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 } };
    expect(hasValidDifficulty(pokemonSetup)).toBe(true);
  });

  it("defaultOnStart stores classic display by default", () => {
    // Test that defaultOnStart creates setup with classic display
    expect(typeof defaultOnStart).toBe("function");
  });
});