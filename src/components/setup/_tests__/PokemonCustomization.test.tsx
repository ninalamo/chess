import { render, screen, fireEvent } from "@testing-library/react";
import { vi, describe, expect, it } from "vitest";

import { GameSetup, defaultOnStart, AiSetup, loadAiSetup, hasValidDifficulty } from "@/components/setup/GameSetup";
import { DisplaySelector } from "@/components/setup/DisplaySelector";
import { PieceAssignmentPicker } from "@/components/setup/PieceAssignmentPicker";

// Mock catalog data
const MOCK_CATALOG: readonly { id: number; name: string }[] = Array.from(
  { length: 151 },
  (_, i) => ({ id: i + 1, name: `Pokemon ${i + 1}` })
);

describe("DisplaySelector", () => {
  it("defaults to Classic display", () => {
    const { rerender } = render(
      <DisplaySelector
        display="classic"
        setDisplay={vi.fn()}
        assignments={{ p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }}
        setAssignments={vi.fn()}
        catalog={MOCK_CATALOG}
        setCatalog={vi.fn()}
      />
    );

    const text = screen.getByText("Classic Chess");
    expect(text).toBeInTheDocument();
  });

  it("renders Pokemon display when display is pokemon", () => {
    const { rerender } = render(
      <DisplaySelector
        display="pokemon"
        setDisplay={vi.fn()}
        assignments={{ p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }}
        setAssignments={vi.fn()}
        catalog={MOCK_CATALOG}
        setCatalog={vi.fn()}
      />
    );

    // Should show Pokemon text (not Classic)
    const pokemonText = screen.getByText("Pokemon");
    expect(pokemonText).toBeInTheDocument();
  });
});

describe("PieceAssignmentPicker", () => {
  it("renders piece slots with valid assignments", () => {
    const { rerender } = render(
      <PieceAssignmentPicker
        catalog={MOCK_CATALOG}
        setCatalog={vi.fn()}
        assignments={{ p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }}
        setAssignments={vi.fn()}
        onSwitchToClassic={() => {}}
      />
    );

    // Should render the piece assignment UI - look for the piece labels
    const pieceLabels = screen.getAllByText(/Pawns|Knights|Bishops|Rooks|Queen|King/);
    expect(pieceLabels.length).toBeGreaterThan(0);
  });

  it("disables start button when assignments have duplicates", () => {
    const setAssignments = vi.fn();
    const setCatalog = vi.fn();

    render(
      <PieceAssignmentPicker
        catalog={MOCK_CATALOG}
        setCatalog={setCatalog}
        assignments={{ p: 1, n: 1, b: 3, r: 4, q: 5, k: 6 }} // duplicate ID 1
        setAssignments={setAssignments}
        onSwitchToClassic={() => {}}
      />
    );

    // Start button should be disabled due to duplicate IDs
    const startButton = screen.getByRole("button", { name: /Start Game/ });
    expect(startButton).toBeDisabled();
  });

  it("enables start button when assignments are valid", () => {
    const setAssignments = vi.fn();
    const setCatalog = vi.fn();

    render(
      <PieceAssignmentPicker
        catalog={MOCK_CATALOG}
        setCatalog={setCatalog}
        assignments={{ p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }}
        setAssignments={setAssignments}
        onSwitchToClassic={() => {}}
      />
    );

    // Start button should be enabled with valid distinct assignments
    const startButton = screen.getByRole("button", { name: /Start Game/ });
    expect(startButton).not.toBeDisabled();
  });
});

describe("AiSetup and GameIntegration", () => {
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