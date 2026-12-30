/**
 * Pokemon Sprite LocalStorage Cache Service
 *
 * Caches Pokemon piece-group sprite data in browser localStorage.
 * - First access: fetches all 6 piece-group sprites and stores in cache
 * - Subsequent loads: reads from cache, no network request
 * - Version bump: detects stale cache key and re-fetches
 *
 * Cache key: `pokemon-sprite-cache-v1` (increment on version change)
 * Stale on: key version mismatch (e.g., v0 → v1)
 */

const CACHE_KEY = 'pokemon-sprite-cache-v1'
const PIECE_GROUPS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const

type PieceGroup = typeof PIECE_GROUPS[number]
type SpriteData = {
  url: string
  /** Optional: base64-encoded image data */
  base64?: string
}

/**
 * Retrieve sprite data from localStorage cache.
 * Returns cached data if cache is valid, otherwise returns null.
 */
export function getCachedSprites(): SpriteData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const cache = JSON.parse(raw) as {
      version: string
      sprites: Record<PieceGroup, SpriteData>
    }

    // Check cache version - if mismatch, treat as stale
    if (cache.version !== 'v1') {
      // Version mismatch: clear stale cache and return null
      localStorage.removeItem(CACHE_KEY)
      return null
    }

    return cache.sprites
  } catch (error) {
    // Corrupt cache: clear and return null
    localStorage.removeItem(CACHE_KEY)
    return null
  }
}

/**
 * Store sprite data in localStorage cache.
 * Writes versioned cache with all 6 piece-group sprite URLs.
 */
export function storeSprites(sprites: Record<PieceGroup, string>): void {
  const cache = {
    version: 'v1',
    sprites: Object.fromEntries(
      PIECE_GROUPS.map(group => [group, { url: sprites[group] }])
    ),
  }
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
}

/**
 * Check if the localStorage cache is stale (version mismatch).
 * Returns true if cache key version needs updating.
 */
export function isCacheStale(): boolean {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return true // No cache = stale

    const cache = JSON.parse(raw) as { version: string }
    return cache.version !== 'v1'
  } catch {
    return true // Corrupt cache = stale
  }
}

/**
 * Clear the localStorage cache (e.g., on version bump or error recovery).
 */
export function clearCache(): void {
  localStorage.removeItem(CACHE_KEY)
}
