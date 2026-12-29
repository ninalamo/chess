import { render, screen } from "@testing-library/react";
import { vi, describe, expect, it } from "vitest";

import { ChessBoard, Piece, ViewerColor } from "@/components/chess/ChessBoard";
import { PokemonPiece } from "@/components/chess/PokemonPiece";
import { PlayerStrip } from "@/components/game/PlayerStrip";
import type { PokemonEntry, PieceAssignments } from "@/lib/pokemon/types";

// Mock catalog data
const MOCK_CATALOG: readonly PokemonEntry[] = Array.from(
  { length: 151 },
  (_, i) => ({ id: i + 1, name: `Pokemon ${i + 1}`, spriteUrl: `/pokemon/${i + 1}.png` })
);

// Valid piece assignments for each side
const WHITE_ASSIGNMENTS: PieceAssignments = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const BLACK_ASSIGNMENTS: PieceAssignments = { p: 7, n: 8, b: 9, r: 10, q: 11, k: 12 };

// Initial board setup (standard chess)
const createBoardSquares = (): Piece[][] => [
  ["r", "n", "b", "q", "k", "b", "n", "r"], // rank 8 (black)
  ["p", "p", "p", "p", "p", "p", "p", "p"], // rank 7 (black)
  [null, null, null, null, null, null, null, null], // rank 6
  [null, null, null, null, null, null, null, null], // rank 5
  [null, null, null, null, null, null, null, null], // rank 4
  [null, null, null, null, null, null, null, null], // rank 3
  ["p", "p", "p", "p", "p", "p", "p", "p"], // rank 2 (white)
  ["r", "n", "b", "q", "k", "b", "n", "r"], // rank 1 (white)
];

describe("ChessBoard display modes", () => {
  it("renders classic mode with glyphs when display is classic", () => {
    const squares = createBoardSquares();
    render(<ChessBoard squares={squares} viewerColor="w" display="classic" />);

    // Should have piece glyphs (Unicode characters)
    const pieces = document.querySelectorAll(".text-2xl");
    expect(pieces.length).toBe(32);
  });

  it("renders Pokemon mode with Pokemon images when display is pokemon", () => {
    const squares = createBoardSquares();
    render(
      <ChessBoard
        squares={squares}
        viewerColor="w"
        display="pokemon"
        pieceAssignments={{ w: WHITE_ASSIGNMENTS, b: BLACK_ASSIGNMENTS }}
        catalog={MOCK_CATALOG}
      />
    );

    // Should have 32 Pokemon piece images
    const pieceImages = document.querySelectorAll("img[src]");
    expect(pieceImages.length).toBe(32);
  });
});

describe("PokemonPiece component", () => {
  it("renders a single piece with sprite and side chip", () => {
    // Mock catalog with one entry for ID=1
    const mockCatalog: readonly PokemonEntry[] = [
      { id: 1, name: "Bulbasaur", spriteUrl: "/pokemon/1.png" },
    ];
    // 'P' (uppercase) = white side in ChessBoard logic
    render(
      <PokemonPiece
        piece="P"
        viewerColor="w"
        sideAssignments={{ w: { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }, b: null }}
        catalog={mockCatalog}
      />
    );

    const img = screen.getByRole("img");
    expect(img).toBeInTheDocument();
    expect(img.getAttribute("src")).toBe("/pokemon/1.png");
  });

  it("renders side chip with data-side attribute", () => {
    // 'P' (uppercase) = white side in ChessBoard logic
    render(
      <PokemonPiece
        piece="P"
        viewerColor="w"
        sideAssignments={{ w: null, b: null }}
        catalog={null}
      />
    );

    const sideChip = screen.getByRole("img").closest(".relative")?.querySelector("[data-side]");
    expect(sideChip).toBeInTheDocument();
    expect(sideChip).toHaveAttribute("data-side", "w");
  });
});

describe("PlayerStrip component", () => {
  it("renders generic White side marker (no Pokemon avatars)", () => {
    render(<PlayerStrip color="w" />);

    const whiteMarker = screen.getByLabelText(/Side: White/);
    expect(whiteMarker).toBeInTheDocument();
    // Should NOT contain any images
    const image = whiteMarker.querySelector("img");
    expect(image).not.toBeInTheDocument();
  });

  it("renders generic Black side marker (no Pokemon avatars)", () => {
    render(<PlayerStrip color="b" />);

    const blackMarker = screen.getByLabelText(/Side: Black/);
    expect(blackMarker).toBeInTheDocument();
    // Should NOT contain any images
    const image = blackMarker.querySelector("img");
    expect(image).not.toBeInTheDocument();
  });
});

describe("Distinguishability when both sides share Pokemon", () => {
  it("renders distinguishable pieces when White and Black use same Pokemon IDs", () => {
    // Both sides use same assignments (shouldn't happen in practice but tests distinguishability)
    const sharedAssignments: PieceAssignments = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

    render(
      <ChessBoard
        squares={createBoardSquares()}
        viewerColor="w"
        display="pokemon"
        pieceAssignments={{ w: sharedAssignments, b: sharedAssignments }}
        catalog={MOCK_CATALOG}
      />
    );

    // All pieces should still have visible side chips for distinguishability
    const sideChips = document.querySelectorAll("[data-side]");
    expect(sideChips.length).toBe(32);
  });
});
