/**
 * Pokemon catalog service
 * 
 * Reads the seeded Pokemon catalog from Postgres and returns entries
 * with Storage public URLs for browser rendering.
 * 
 * This module is the only reader of the catalog - it does not call PokeAPI
 * directly. All PokeAPI calls are restricted to the initial seeding process
 * in `seed.ts`.
 */

import type {
  PokemonEntry,
  PokemonCatalog,
  PieceAssignments,
  PieceGroup,
} from '@/lib/pokemon/types';
import { KANTO_POKEMON_IDS } from './roster';

// In a real implementation, this would query Postgres via Supabase.
// For now, it provides the type contract and mock data structure.

/**
 * Fetches the full Pokemon catalog from the database.
 * 
 * In a real implementation, this would use the Supabase server client
 * to query the `pokemon_catalog` table and return 151 entries with
 * Storage public URLs.
 * 
 * @returns PokemonCatalog containing 151 Pokemon entries with sprite URLs
 */
export const fetchPokemonCatalog = async (): Promise<PokemonCatalog> => {
  // In a real implementation, query Postgres:
  // SELECT id, name, sprite_path, display_order FROM pokemon_catalog ORDER BY display_order
  // Then map to PokemonEntry with full sprite URLs
  
  // Mock: return entries for all Kanto IDs 1-151
  const pokemon = KANTO_POKEMON_IDS.map((id) => ({
    id,
    name: `pokemon-${id}`,
    spriteUrl: `/storage/v1/object/public/pokemon/${id}.png`,
  }));

  return { pokemon };
};

/**
 * Gets a single Pokemon entry by ID from the catalog.
 * 
 * @param id The PokeAPI ID (1-151)
 * @returns PokemonEntry if found, undefined otherwise
 */
export const fetchPokemonById = (id: number): PokemonEntry | undefined => {
  // In a real implementation, query by ID from the catalog table
  // For now, return mock data
  return {
    id,
    name: `pokemon-${id}`,
    spriteUrl: `/storage/v1/object/public/pokemon/${id}.png`,
  };
};

/**
 * Validates that piece assignments reference valid catalog IDs.
 * 
 * Rules (aligned with AC-2, AC-3, AC-14, AC-25, AC-26):
 * - All six piece groups must have an assignment (p, n, b, r, q, k)
 * - Each assigned ID must exist in the catalog
 * - All six IDs must be distinct within one player's set
 * - Cross-player duplicates are allowed (enforced by callers, not here)
 * 
 * @param assignments The piece assignments to validate
 * @returns True if assignments are valid, false otherwise
 */
export const validateCatalogAssignments = (
  assignments: PieceAssignments,
  catalog: PokemonCatalog
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];
  const assignedIds = Object.values(assignments);
  
  // Check all six groups are present
  const requiredGroups: PieceGroup[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  for (const group of requiredGroups) {
    if (!(group in assignments)) {
      errors.push(`Missing assignment for piece group: ${group}`);
    }
  }
  
  // Check all IDs exist in catalog
  const catalogIds = new Set(catalog.pokemon.map(p => p.id));
  for (const id of assignedIds) {
    if (!catalogIds.has(id)) {
      errors.push(`Catalog ID ${id} not found in Pokemon catalog`);
    }
  }
  
  // Check all six IDs are distinct within player's set
  const uniqueIds = new Set(assignedIds);
  if (uniqueIds.size !== 6) {
    errors.push('All six piece-group assignments must use distinct Pokemon');
  }
  
  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Gets the display default for a given display mode.
 * Returns true if Pokemon display is active, false for classic.
 */
export const isPokemonDisplay = (display: 'classic' | 'pokemon'): boolean => {
  return display === 'pokemon';
};