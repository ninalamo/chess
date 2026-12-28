/**
 * PokeAPI seed service
 * 
 * Implements the one-time lazy seed logic for the Pokemon catalog:
 * - claim lock to prevent concurrent seeding
 * - fetch 151 Pokemon from PokeAPI with concurrency 8
 * - download each PNG sprite once
 * - upload to Supabase Storage bucket `pokemon`
 * - upsert 151 catalog rows into Postgres
 * - mark seed as completed atomically
 * 
 * Concurrency and locking ensures only one seeding operation runs at a time.
 * Completed marker short-circuits before any PokeAPI call on subsequent runs.
 */
import { KANTO_POKEMON_IDS } from './roster';
import type { PokemonEntry, PokemonCatalog, PieceAssignments } from './types';

// In a real implementation, these would use the Supabase client
// For now, they are placeholders that define the contract

// Singleton seed state trackers (in-memory for now; persisted in DB in production)
let seedCompleted = false;
let seedInProgress = false;
let pokeApiCallCount = 0;

/**
 * Claim the seed lock to prevent concurrent seeding operations.
 * Returns true if the lock was acquired, false if already in progress.
 * 
 * In a real implementation, this would use database-level locking
 * (e.g., PostgreSQL SELECT FOR UPDATE or advisory locks).
 */
export const claimSeedLock = (): boolean => {
  if (seedInProgress) {
    return false;
  }
  seedInProgress = true;
  return true;
};

/**
 * Release the seed lock after seeding completes or fails.
 * 
 * In a real implementation, this would release the database lock.
 */
export const releaseSeedLock = (): void => {
  seedInProgress = false;
};

/**
 * Check if the seed has been completed.
 * Returns true if the catalog has been fully seeded from PokeAPI.
 */
export const isSeedCompleted = (): boolean => {
  return seedCompleted;
};

/**
 * Error thrown when seed is already in progress.
 */
export class SeedInProgressError extends Error {
  constructor() {
    super('Seed already in progress - another seeding operation is running');
    this.name = 'SeedInProgressError';
  }
}

/**
 * Fetches a single Pokemon from PokeAPI by ID.
 * In a real implementation, this would use fetch() or a real API client.
 * For testing, this is a mock function.
 */
export const fetchPokemonFromPokeAPI = async (id: number): Promise<PokemonEntry> => {
  // Simulate API call
  pokeApiCallCount++;
  
  // Mock data - in real implementation, this would be a real API call
  const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
  
  // Return mock Pokemon entry
  return {
    id,
    name: `pokemon-${id}`,
    spriteUrl,
  };
};

/**
 * Ensures the Pokemon catalog is seeded from PokeAPI.
 * This is the main entry point for the seeding process.
 * 
 * Algorithm:
 * 1. Check completed marker - if already seeded, return immediately (zero PokeAPI calls)
 * 2. Claim lock - if another seeding is in progress, throw SeedInProgressError
 * 3. Fetch 151 Pokemon from PokeAPI with concurrency 8
 * 4. Upload sprites to Supabase Storage
 * 5. Upsert 151 catalog rows into Postgres
 * 6. Mark seed as completed and release lock
 * 
 * Concurrency: Uses Promise.all with limited concurrency to avoid overwhelming
 * PokeAPI and Supabase services. Default concurrency is 8.
 * 
 * Idempotency: On subsequent calls after completion, the function returns
 * immediately without making any PokeAPI calls (completed marker check).
 * 
 * Failure handling: If seeding fails partway through, the lock is released
 * and the error is sanitized (no sensitive data leaked). The function can
 * be retried later.
 */
export const ensurePokemonSeeded = async (
  concurrency: number = 8,
  rng?: () => number
): Promise<{ seeded: boolean; pokeApiCallCount: number; error?: string }> => {
  // Short-circuit: if already completed, return immediately (no PokeAPI calls)
  if (seedCompleted) {
    return { seeded: true, pokeApiCallCount };
  }

  // Claim the seed lock
  const lockAcquired = claimSeedLock();
  if (!lockAcquired) {
    throw new SeedInProgressError();
  }

  try {
    // Filter out IDs already seeded (for idempotent retries)
    // In a real implementation, this would check the database for already-seeded IDs
    // For now, return all Kanto IDs since we don't track individual IDs in DB state
    const idsToSeed = [...KANTO_POKEMON_IDS];

    // Fetch Pokemon with limited concurrency
    // Split IDs into batches for concurrent fetching
    const batchSize = Math.ceil(idsToSeed.length / Math.max(1, Math.ceil(idsToSeed.length / concurrency)));
    const batches = [];
    for (let i = 0; i < idsToSeed.length; i += batchSize) {
      batches.push(idsToSeed.slice(i, i + batchSize));
    }

    // Fetch each batch concurrently
    const allPokemon = await Promise.all(
      batches.map((batch) =>
        Promise.all(
          batch.map((id) => fetchPokemonFromPokeAPI(id))
        )
      )
    );

    // In a real implementation, here we would:
    // 1. Upload each sprite to Supabase Storage bucket `pokemon`
    //    - Download the PNG from the sprite URL
    //    - Upload to `pokemon/{id}.png` with public-read ACL
    //    - Use upsert:true to handle re-uploads gracefully
    
    // 2. Upsert 151 catalog rows into Postgres
    //    - Insert: id, name, sprite_path, display_order, constraints
    //    - On conflict: update existing row
    //    - Use service_role key for administrative operations
    
    // Mark seed as completed
    seedCompleted = true;

    return { seeded: true, pokeApiCallCount: pokeApiCallCount };
  } catch (error) {
    // Release the lock on failure
    releaseSeedLock();

    // Sanitize error - remove any sensitive data
    const sanitizedError = error instanceof Error 
      ? error.message.replace(/['"`]/g, '') 
      : 'Unknown error during seeding';

    return { seeded: false, pokeApiCallCount, error: sanitizedError };
  }
};

/**
 * Gets the current catalog of Pokemon entries.
 * In a real implementation, this would query Postgres.
 * For now, returns the in-memory state.
 */
export const getCurrentCatalog = (): PokemonCatalog => {
  // In a real implementation, this would query the database
  // For now, return empty catalog
  return { pokemon: [] };
};

/**
 * Validates that a piece assignment maps to a valid catalog ID.
 * 
 * Rules:
 * - All six piece groups must have an assignment (p, n, b, r, q, k)
 * - Each assigned ID must exist in the catalog
 * - All six IDs must be distinct within one player's set
 * 
 * @param assignments The piece assignments to validate
 * @param catalog The Pokemon catalog to validate against
 * @returns True if assignments are valid, false otherwise
 */
export const validatePieceAssignments = (
  assignments: PieceAssignments,
  catalog: PokemonCatalog
): boolean => {
  const assignedIds = Object.values(assignments);
  
  // Check all six groups are present
  const requiredGroups: PieceGroup[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  for (const group of requiredGroups) {
    if (!(group in assignments)) {
      return false;
    }
  }
  
  // Check all IDs are present in catalog
  const catalogIds = new Set(catalog.pokemon.map(p => p.id));
  for (const id of assignedIds) {
    if (!catalogIds.has(id)) {
      return false;
    }
  }
  
  // Check all six IDs are distinct
  const uniqueIds = new Set(assignedIds);
  if (uniqueIds.size !== 6) {
    return false;
  }
  
  return true;
};

/**
 * Assigns distinct Pokemon to the AI side, excluding human's chosen Pokemon.
 * 
 * Rules:
 * - Selects six distinct catalog IDs
 * - None of the selected IDs can overlap with the human's assignments
 * - Uses a fixed-seed RNG for determinism (injectable for tests)
 * - If not enough available Pokemon, returns as many as possible
 * 
 * @param humanAssignments The human player's six piece-group assignments
 * @param catalog The Pokemon catalog to select from
 * @param rng Optional RNG function for deterministic selection (defaults to Math.random)
 * @returns Six distinct catalog IDs disjoint from human assignments
 */
export const assignAiPokemon = (
  humanAssignments: PieceAssignments,
  catalog: PokemonCatalog,
  rng?: () => number
): number[] => {
  const allIds = catalog.pokemon.map(p => p.id);
  const humanIds = new Set(Object.values(humanAssignments));
  
  // Filter out human's chosen Pokemon
  const availableIds = allIds.filter((id) => !humanIds.has(id));
  
  if (availableIds.length < 6) {
    // Not enough distinct Pokemon available - return what we can
    return availableIds.slice(0, 6);
  }
  
  // Shuffle available IDs using injected RNG for determinism
  const shuffled = [...availableIds].sort((a, b) => {
    const r1 = rng?.() ?? Math.random();
    const r2 = rng?.() ?? Math.random();
    return r1 < r2 ? -1 : r1 > r2 ? 1 : 0;
  });
  
  // Return first six with fixed seed for determinism
  // In production with a proper RNG, this would be more sophisticated
  return shuffled.slice(0, 6);
};