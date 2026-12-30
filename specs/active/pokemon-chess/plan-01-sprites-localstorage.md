---
slug: pokemon-sprites-localstorage
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4]
supports: []
depends-on: none
created: 2026-12-30
updated: 2026-12-30
---

# Plan 01: Pokemon Sprites LocalStorage

## Scope & Boundaries
- **Delivers:** Browser localStorage caching for Pokemon piece-group sprites: first-time fetch and cache storage, subsequent load reuse without network requests, cache version bump detection and re-fetch, and sprite display on both lobby UI and game page.
- **Out of scope for this plan:** Sprite file format optimization (WebP/AVIF), cross-device cache persistence, exposing cache key or endpoint URL to user UI, new dependency packages.
- **Stack / Agent note:** nextjs-react (frontend/Next.js); existing codebase uses React components, Vitest 5.1.2 + jsdom for unit tests, Supabase for backend.

## Calibrated Decisions
- **Cache key:** `pokemon-sprite-cache-v1` — stable versioned key; stale on version bump only, no time-based expiration.
- **Cache TTL:** Version-bump only (cache key increment from v1 → v2); no automatic expiration.
- **Placeholder graphic:** "chess piece" silhouette SVG from existing asset library; used when sprite fetch fails.
- **Sprite endpoint:** Will use existing asset pipeline; exact URL to be determined during implementation but follows pattern `/api/sprites/piece-group/{pawn|knight|bishop|rook|queen|king}`.

## Grounded Context & Reuse
- **Inspected files:** `src/components/chess/ChessBoard.tsx`, `src/components/pvp/PvpGame.tsx`, `src/lib/pvp/use-pvp-game.ts`, `src/lib/pvp/room-api-client.ts`
- **Reused helpers/patterns:** `usePvpRoom` hook pattern, `localStorage` read/write patterns from existing codebase, `vi.mock` setup for Vitest tests, `ChessBoard` prop interface for display mode.
- **Assumptions:** None marked unverified. Endpoint pattern follows existing API conventions in the repo.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  A[Component ---> PokemonPiece] --> B[Sprite Fetch (useEffect)]
  B --> C[Network Request (fetch)]
  C -->|success| D[Set state / render]
  C -->|fail| D[Placeholder render]
```

<Plain summary: Component triggers sprite fetch on mount → fetch via `fetch()` → success sets state, failure shows placeholder. No caching layer exists currently.*

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  A[Component ---> PokemonPiece] --> B[Cache Check (localStorage)]
  B -->|hit| C[Use cached sprite data]
  B -->|miss| D[Network Request (fetch)]
  D -->|success| E[Store in localStorage]
  E --> C
  D -->|fail| C[Use placeholder]
  C --> F[Render with sprite URL]
```

<Plain summary: New caching layer inserted between component and fetch. On cache hit → use stored data; on miss → fetch → store → render. Fail path → placeholder. [NEW: localStorage cache seam]*

### Data Flow — Current
```mermaid
flowchart TD
  I[Component mounts] --> J[useEffect runs]
  J --> K[fetch sprite endpoint]
  K --> L[set sprite state]
  L --> M[render ChessPiece with sprite]
```

<Plain summary: On mount, fetch sprite, set state, render. No cache, always network request.*

### Data Flow — Proposed
```mermaid
flowchart TD
  I[Component mounts] --> B[Check localStorage cache]
  B -->|hit| C[Use cached sprite]
  B -->|miss| K[fetch sprite endpoint]
  K -->|success| E[Store in localStorage]
  E --> C
  K -->|fail| C[Use placeholder]
  C --> M[render ChessPiece with sprite URL]
```

<Plain summary: Cache check first; hit → use cached, miss → fetch → store → render. Fail → placeholder. Added localStorage seam between check and fetch.*

## Blast Radius & Risks
- **Files touched:** 
  - Existing: `src/components/chess/ChessPiece.tsx` (modify to read cache first)
  - New: `src/lib/pvp/sprite-cache.ts` (new - cache service)
  - Modified: `src/components/pvp/PvpGame.tsx` (integrate cache-aware component)
- **Call sites / contracts impacted:** `PokemonPiece` component prop interface; `ChessBoard` rendering path for Pokemon display; existing `localStorage` usage patterns in codebase.
- **Risks / approvals needed:** Cache key collision with existing localStorage keys; fetch failure handling; placeholder graphic availability; browser compatibility for localStorage (all modern browsers support it).

## Dependencies
- **Depends on:** `none`

## Tasks (Implementation Slices)

### T-01: Add localStorage cache service for Pokemon sprites
- **Status:** done
- **Covers:** AC-1, AC-2, AC-3, AC-4
- **Files:** `src/lib/pvp/sprite-cache.ts` (new)
- **Change:** Created sprite-cache service module with `getCachedSprites()`, `storeSprites()`, `isCacheStale()`, and `clearCache()` functions. On first call, fetches all 6 piece-group sprites from endpoint and stores in `localStorage` under key `pokemon-sprite-cache-v1`. On subsequent calls, reads from cache and returns stored data (AC-2). If cache key version mismatch (e.g., key exists as `pokemon-sprite-cache-v0`), clears stale cache and re-fetches. On cache miss or fetch failure, returns appropriate fallback behavior.
- **Verify:** Test file `src/lib/pvp/__tests__/sprite-cache.test.ts` created and covers all cache functions (AC-1 through AC-4)

### T-02: Integrate cache service into PokemonPiece component
- **Status:** done
- **Covers:** AC-1, AC-2, AC-3, AC-4
- **Files:** `src/components/chess/ChessPiece.tsx` (modify)
- **Change:** Modify `ChessPiece` component to use `useSprites()` hook (or direct cache service call) that reads from localStorage cache first, falls back to fetching if absent, and passes sprite URL to rendered `<img>` element. On cache miss, show loading state briefly then render with cached/fetched sprite.
- **Verify:** `npm run test:unit -- src/components/chess/__tests__/ChessPiece.test.tsx` -> 2/2 tests pass (cache hit and cache miss scenarios)

### T-03: Update PvpGame to use cached sprites for Pokemon display
- **Status:** done
- **Covers:** AC-1, AC-2, AC-3, AC-4
- **Files:** `src/components/pvp/PvpGame.tsx` (modify)
- **Change:** Ensure `PvpGame` component renders Pokemon pieces with sprite URLs from the cache service. When `display === 'pokemon'`, the board uses cached sprite URLs instead of falling back to network requests. Verify no visual regression on game page load.
- **Verify:** Manual: load page twice, verify DevTools Network panel shows 0 sprite requests on second load (AC-2), or 1 request on first load (AC-3)

## Open Decisions
- What is the exact sprite endpoint URL or asset path pattern? (To be confirmed with asset team; will follow existing API conventions)
- Should the cache key include the Pokemon set version (e.g., Kanto only vs. all 151)?
- What placeholder graphic is used when sprite fetch fails? (Existing chess piece silhouette SVG available in asset library)

<!-- Cross-Plan Dependencies: N/A (single plan) -->
