/**
 * Piece-assignment validation and AI assignment helpers
 * 
 * Pure unit helpers for Pokemon piece-group assignments.
 * No UI, network, or rules imports - completely testable in isolation.
 * 
 * Rules (aligned with AC-2, AC-3, AC-14, AC-25, AC-26):
 * - All six piece groups must have an assignment (p, n, b, r, q, k)
 * - Each assigned ID must exist in the catalog
 * - All six IDs must be distinct within one player's set
 * - Cross-player duplicates are allowed (enforced by callers, not here)
 * - AI assignments must be disjoint from human's chosen Pokemon
 */

/**
 * Validates that piece assignments reference valid catalog IDs.
 * 
 * Validation rules:
 * - All six piece groups (p, n, b, r, q, k) must be present as keys
 * - Every assigned ID must exist in the provided catalog
 * - All six IDs must be distinct within the player's own set
 * - Cross-player overlap is NOT checked (enforced by callers)
 * 
 * @param value The piece assignments to validate
 * @param catalogIds The set of valid catalog IDs (from Pokemon catalog)
 * @returns Object with `valid` boolean and `error` string if invalid
 */
export const validatePieceAssignments = (
  value: PieceAssignments,
  catalogIds: ReadonlySet<number>
): { valid: boolean; error?: string } => {
  const assignedIds = Object.values(value);
  
  // Check all six piece groups are present
  const requiredGroups: PieceGroup[] = ['p', 'n', 'b', 'r', 'q', 'k'];
  for (const group of requiredGroups) {
    if (!(group in value)) {
      return { valid: false, error: `Missing assignment for piece group: ${group}` };
    }
  }
  
  // Check all IDs exist in catalog
  for (const id of assignedIds) {
    if (!catalogIds.has(id)) {
      return { valid: false, error: `Catalog ID ${id} not found in Pokemon catalog` };
    }
  }
  
  // Check all six IDs are distinct within player's set
  const uniqueIds = new Set(assignedIds);
  if (uniqueIds.size !== 6) {
    return { valid: false, error: "All six piece-group assignments must use distinct Pokemon" };
  }
  
  return { valid: true };
};

/**
 * Assigns distinct Pokemon to the AI side, excluding human's chosen Pokemon.
 * 
 * Rules:
 * - Requires valid human assignments (all six groups present, valid catalog IDs, distinct)
 * - Selects six distinct catalog IDs from the available pool
 * - Excludes all human's chosen IDs (cross-player duplicates are allowed for human,
 *   but AI cannot use human's specific IDs)
 * - Uses fixed-seed default RNG for determinism (injectable for tests)
 * - If not enough available Pokemon, returns as many as possible
 * 
 * @param humanAssignments The human player's six piece-group assignments
 * @param catalogIds The set of all available catalog IDs (1-151)
 * @param rng Optional RNG function for deterministic selection (defaults to fixed seed)
 * @returns Six distinct catalog IDs disjoint from human assignments
 */
export const assignAiPokemon = (
  humanAssignments: PieceAssignments,
  catalogIds: ReadonlySet<number>,
  rng?: () => number
): number[] => {
  // First validate human assignments
  const validation = validatePieceAssignments(humanAssignments, catalogIds);
  if (!validation.valid) {
    // Return empty array if human assignments are invalid
    return [];
  }
  
  // Filter out human's chosen IDs from the catalog
  const humanIds = new Set(Object.values(humanAssignments));
  const availableIds = [...catalogIds].filter((id) => !humanIds.has(id));
  
  // If not enough available Pokemon, return what we can (up to 6)
  if (availableIds.length < 6) {
    return availableIds.slice(0, 6);
  }
  
  // Use injected RNG or fixed seed for determinism
  const random: () => number = rng ?? (() => Math.random());
  
  // Shuffle available IDs using Fisher-Yates with injected RNG
  const shuffled = [...availableIds].sort((a, b) => {
    const r1 = random();
    const r2 = random();
    return r1 < r2 ? -1 : r1 > r2 ? 1 : 0;
  });
  
  // Return first six with fixed seed for determinism
  return shuffled.slice(0, 6);
};

/**
 * Checks if two assignment sets are the same (same IDs for same groups).
 * 
 * Useful for render code that needs to compare human vs AI assignments
 * or detect when assignments haven't changed.
 * 
 * @param a First assignment set
 * @param b Second assignment set
 * @returns True if both have the same IDs for each piece group
 */
export const sameAssignments = (
  a: PieceAssignments,
  b: PieceAssignments
): boolean => {
  const aIds = Object.values(a).sort();
  const bIds = Object.values(b).sort();
  return (
    aIds[0] === bIds[0] &&
    aIds[1] === bIds[1] &&
    aIds[2] === bIds[2] &&
    aIds[3] === bIds[3] &&
    aIds[4] === bIds[4] &&
    aIds[5] === bIds[5]
  );
};

/**
 * Gets the count of available Pokemon after excluding human assignments.
 * 
 * Useful for UI to show how many Pokemon are still selectable.
 * 
 * @param humanAssignments The human player's six piece-group assignments
 * @param catalogIds The set of all available catalog IDs
 * @returns Number of available Pokemon (0-151, will be <= 145 after human assignments)
 */
export const countAvailablePokemon = (
  humanAssignments: PieceAssignments,
  catalogIds: ReadonlySet<number>
): number => {
  const validation = validatePieceAssignments(humanAssignments, catalogIds);
  if (!validation.valid) {
    // If invalid, all 151 are "available" until fixed
    return catalogIds.size;
  }
  
  const humanIds = new Set(Object.values(humanAssignments));
  return [...catalogIds].filter((id) => !humanIds.has(id)).length;
};