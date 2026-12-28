import { describe, expect, it } from "vitest";
import {
  claimSeedLock,
  releaseSeedLock,
  isSeedCompleted,
  ensurePokemonSeeded,
  SeedInProgressError,
  validatePieceAssignments,
  assignAiPokemon,
  fetchPokemonCatalog,
  validateCatalogAssignments,
  PieceGroup,
  PieceAssignments,
  PokemonEntry,
} from "@/server/pokemon/seed";

// Mock KANTO_POKEMON_IDS for testing - 151 entries IDs 1-151
const KANTO_POKEMON_IDS: number[] = Array.from({ length: 151 }, (_, i) => i + 1);

// Create a mock catalog for testing
const createMockCatalog = (): { pokemon: PokemonEntry[] } => {
  return {
    pokemon: KANTO_POKEMON_IDS.map(id => ({
      id,
      name: `pokemon-${id}`,
      spriteUrl: `/sprites/pokemon-${id}.png`,
    })),
  };
};

describe("Pokemon Seed Service - Contract Tests", () => {
  describe("validatePieceAssignments", () => {
    it("validates complete six-group assignments against a catalog", () => {
      const catalog = createMockCatalog();

      const validAssignments: PieceAssignments = {
        p: 1, // pawns
        n: 2, // knights
        b: 3, // bishops
        r: 4, // rooks
        q: 5, // queen
        k: 6, // king
      };

      const result = validatePieceAssignments(validAssignments, catalog);
      expect(result).toBe(true);
    });

    it("rejects assignments with missing groups", () => {
      const catalog = createMockCatalog();

      const incompleteAssignments: PieceAssignments = {
        p: 1,
        // n, b, r, q, k missing
      };

      const result = validatePieceAssignments(incompleteAssignments, catalog);
      expect(result).toBe(false);
    });

    it("rejects assignments with duplicate IDs", () => {
      const catalog = createMockCatalog();

      const duplicateAssignments: PieceAssignments = {
        p: 1,
        n: 1, // same ID as pawns
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      };

      const result = validatePieceAssignments(duplicateAssignments, catalog);
      expect(result).toBe(false);
    });

    it("rejects assignments with IDs not in catalog", () => {
      const catalog = createMockCatalog();

      const invalidIdAssignments: PieceAssignments = {
        p: 999, // ID not in 1-151 range
        n: 2,
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      };

      const result = validatePieceAssignments(invalidIdAssignments, catalog);
      expect(result).toBe(false);
    });
  });

  describe("assignAiPokemon", () => {
    it("selects six distinct IDs disjoint from human assignments", () => {
      const catalog = createMockCatalog();

      // Human has IDs 1-6 assigned
      const humanAssignments: PieceAssignments = {
        p: 1,
        n: 2,
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      };

      const aiAssignments = assignAiPokemon(humanAssignments, catalog);

      // Should return 6 IDs
      expect(aiAssignments).toHaveLength(6);

      // None should overlap with human's IDs
      const humanIds = new Set(Object.values(humanAssignments));
      for (const id of aiAssignments) {
        expect(humanIds.has(id)).toBe(false);
      }
    });

    it("works when catalog has enough Pokemon available", () => {
      const catalog = createMockCatalog();

      // Human has no assignments (use IDs that will leave enough available)
      const humanAssignments: PieceAssignments = {
        p: 10,
        n: 20,
        b: 30,
        r: 40,
        q: 50,
        k: 60,
      };

      const aiAssignments = assignAiPokemon(humanAssignments, catalog);
      expect(aiAssignments).toHaveLength(6);
    });
  });
});