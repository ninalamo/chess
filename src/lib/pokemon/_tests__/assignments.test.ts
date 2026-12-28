import { describe, expect, it, vi } from "vitest";
import {
  validatePieceAssignments,
  assignAiPokemon,
  sameAssignments,
  countAvailablePokemon,
  PieceAssignments,
  PieceGroup,
} from "@/lib/pokemon/assignments";

// Mock catalog IDs (1-151 Kanto Pokemon)
const MOCK_CATALOG_IDS: ReadonlySet<number> = new Set(
  Array.from({ length: 151 }, (_, i) => i + 1)
);

const createValidAssignments = (overrides?: Partial<PieceAssignments>): PieceAssignments => {
  const base: PieceAssignments = {
    p: 1, // pawns
    n: 2, // knights
    b: 3, // bishops
    r: 4, // rooks
    q: 5, // queen
    k: 6, // king
  };
  return { ...base, ...overrides };
};

describe("validatePieceAssignments", () => {
  it("validates complete six-group assignments against a catalog", () => {
    const value: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const result = validatePieceAssignments(value, MOCK_CATALOG_IDS);
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("rejects assignments with missing pawn group", () => {
    const value: PieceAssignments = {
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
      // p missing
    };
    const result = validatePieceAssignments(value, MOCK_CATALOG_IDS);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Missing assignment for piece group: p");
  });

  it("rejects assignments with missing knight group", () => {
    const value: PieceAssignments = {
      p: 1,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
      // n missing
    };
    const result = validatePieceAssignments(value, MOCK_CATALOG_IDS);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Missing assignment for piece group: n");
  });

  it("rejects assignments with ID not in catalog", () => {
    const value: PieceAssignments = {
      p: 999, // ID not in 1-151 range
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const result = validatePieceAssignments(value, MOCK_CATALOG_IDS);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("not found in Pokemon catalog");
  });

  it("rejects assignments with duplicate IDs", () => {
    const value: PieceAssignments = {
      p: 1,
      n: 1, // duplicate ID as pawns
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const result = validatePieceAssignments(value, MOCK_CATALOG_IDS);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("must use distinct Pokemon");
  });
});

describe("assignAiPokemon", () => {
  it("selects six distinct IDs disjoint from human assignments", () => {
    const humanAssignments: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    const result = assignAiPokemon(humanAssignments, MOCK_CATALOG_IDS);

    // Should return 6 IDs
    expect(result).toHaveLength(6);

    // None should overlap with human's IDs
    const humanIds = new Set(Object.values(humanAssignments));
    for (const id of result) {
      expect(humanIds.has(id)).toBe(false);
    }

    // All IDs should be in the catalog range
    for (const id of result) {
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(151);
    }
  });

  it("works when human has no overlapping IDs with available pool", () => {
    // Human uses IDs 1-6, AI should get 7-12 or similar
    const humanAssignments: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    const result = assignAiPokemon(humanAssignments, MOCK_CATALOG_IDS);
    expect(result).toHaveLength(6);

    // Verify no overlap
    const humanIds = new Set(Object.values(humanAssignments));
    for (const id of result) {
      expect(humanIds.has(id)).toBe(false);
    }
  });

  it("uses deterministic RNG when injected", () => {
    const humanAssignments: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    // Fixed RNG that always returns 0.5 (will produce deterministic sort order)
    const fixedRng = () => 0.5;
    const result1 = assignAiPokemon(humanAssignments, MOCK_CATALOG_IDS, fixedRng);
    const result2 = assignAiPokemon(humanAssignments, MOCK_CATALOG_IDS, fixedRng);

    // Same RNG seed should produce same results
    expect(result1).toEqual(result2);
  });

  it("returns fewer than 6 IDs if not enough available", () => {
    // Human uses almost all IDs (1-150), leaving only 1 available
    const humanAssignments: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    // Use a restricted catalog with only 3 available IDs
    const restrictedCatalog: ReadonlySet<number> = new Set([100, 101, 102]);
    const result = assignAiPokemon(humanAssignments, restrictedCatalog);
    // Should return at most what's available
    expect(result.length).toBeLessThanOrEqual(3);
  });
});

describe("sameAssignments", () => {
  it("returns true for identical assignments", () => {
    const a: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const b: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    expect(sameAssignments(a, b)).toBe(true);
  });

  it("returns false when king assignment differs", () => {
    const a: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const b: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 7, // different king ID
    };

    expect(sameAssignments(a, b)).toBe(false);
  });

  it("returns false when pawn assignment differs", () => {
    const a: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const b: PieceAssignments = {
      p: 8, // different pawn ID
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };

    expect(sameAssignments(a, b)).toBe(false);
  });
});

describe("countAvailablePokemon", () => {
  it("returns total catalog size when assignments are invalid", () => {
    const invalidAssignments: PieceAssignments = {
      p: 1,
      // n, b, r, q, k missing
    };
    const result = countAvailablePokemon(invalidAssignments, MOCK_CATALOG_IDS);
    expect(result).toBe(151);
  });

  it("returns reduced count when valid assignments exclude some IDs", () => {
    const validAssignments: PieceAssignments = {
      p: 1,
      n: 2,
      b: 3,
      r: 4,
      q: 5,
      k: 6,
    };
    const result = countAvailablePokemon(validAssignments, MOCK_CATALOG_IDS);
    // 151 total - 6 human choices = 145 available
    expect(result).toBe(145);
  });
});