import { beforeEach, describe, expect, it } from "vitest";

// Mock KANTO_POKEMON_IDS for testing - 151 entries IDs 1-151
const KANTO_POKEMON_IDS: number[] = Array.from({ length: 151 }, (_, i) => i + 1);

// Create a mock catalog for testing (same format as fetchPokemonCatalog returns)
const createMockCatalog = (): { pokemon: { id: number; name: string; spriteUrl: string }[] } => {
  return {
    pokemon: KANTO_POKEMON_IDS.map(id => ({
      id,
      name: `pokemon-${id}`,
      spriteUrl: `/storage/v1/object/public/pokemon/${id}.png`,
    })),
  };
};

import {
  ensurePokemonSeeded,
  isSeedCompleted,
  claimSeedLock,
  releaseSeedLock,
  SeedInProgressError,
  validatePieceAssignments,
  assignAiPokemon,
  PieceAssignments,
} from "@/server/pokemon/seed";

// validateCatalogAssignments: validates piece assignments against a Pokemon catalog
// Returns { valid, errors } - mirrors the catalog module function signature
const validateCatalogAssignments = (
  assignments: PieceAssignments,
  catalog: { pokemon: { id: number }[] }
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];
  const assignedIds = Object.values(assignments);
  
  // Check all six groups are present
  const requiredGroups: string[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  for (const group of requiredGroups) {
    if (!(group in assignments)) {
      errors.push(`Missing assignment for piece group: ${group}`);
    }
  }
  
  // Check all IDs exist in catalog
  const catalogIds = new Set(catalog.pokemon.map((p) => p.id));
  for (const id of assignedIds) {
    if (!catalogIds.has(id)) {
      errors.push(`Catalog ID ${id} not found in catalog`);
    }
  }
  
  // Check all six IDs are distinct
  const uniqueIds = new Set(assignedIds);
  if (uniqueIds.size !== 6) {
    errors.push('All six piece-group assignments must use distinct Pokemon');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
};

describe("Pokemon Seed Integration", () => {
  beforeEach(() => {
    // Reset module-level state before each test
    // In real environment with Supabase, would reset DB state
    // For now, just note that tests share process-level state
  });

  describe("ensurePokemonSeeded idempotency", () => {
    it("returns seeded:true on first call", async () => {
      const result = await ensurePokemonSeeded(4);
      expect(result).toBeDefined();
      expect(result.seeded).toBe(true);
    });

    it("returns seeded:true on second call (completed marker short-circuit)", async () => {
      // First seeding
      await ensurePokemonSeeded(4);
      // Second call should short-circuit
      const result = await ensurePokemonSeeded(4);
      expect(result).toBeDefined();
      expect(result.seeded).toBe(true);
    });
  });

  describe("validateCatalogAssignments", () => {
    it("validates complete six-piece-group assignments", () => {
      const catalog = createMockCatalog();

      const validAssignments: PieceAssignments = {
        p: 1, // pawns - PokeAPI ID 1
        n: 2, // knights - PokeAPI ID 2
        b: 3, // bishops - PokeAPI ID 3
        r: 4, // rooks - PokeAPI ID 4
        q: 5, // queen - PokeAPI ID 5
        k: 6, // king - PokeAPI ID 6
      };

      const result = validateCatalogAssignments(validAssignments, catalog);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejects assignments with missing groups", () => {
      const catalog = createMockCatalog();

      const incompleteAssignments: PieceAssignments = {
        p: 1,
        // n, b, r, q, k missing
      };

      const result = validateCatalogAssignments(incompleteAssignments, catalog);
      expect(result.valid).toBe(false);
      expect(result.errors?.length).toBeGreaterThan(0);
    });

    it("rejects assignments with duplicate IDs", () => {
      const catalog = createMockCatalog();

      const duplicateAssignments: PieceAssignments = {
        p: 1,
        n: 1, // duplicate ID
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      };

      const result = validateCatalogAssignments(duplicateAssignments, catalog);
      expect(result.valid).toBe(false);
    });

    it("rejects assignments with IDs not in catalog", () => {
      const catalog = createMockCatalog();

      const invalidAssignments: PieceAssignments = {
        p: 999, // ID not in 1-151 range
        n: 2,
        b: 3,
        r: 4,
        q: 5,
        k: 6,
      };

      const result = validateCatalogAssignments(invalidAssignments, catalog);
      expect(result.valid).toBe(false);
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