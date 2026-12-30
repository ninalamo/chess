---
slug: pokemon-sprites-localstorage
status: approved
created: 2026-12-30
updated: 2026-12-30
---

# Pokemon Sprites LocalStorage

## Goal
When Pokemon display is selected in a PvP room, piece-group Pokemon sprites are fetched once on first access and cached in the browser's localStorage. Subsequent page loads or game sessions reuse the cached sprites without re-fetching. Sprites must also display correctly on the game page and lobby UI.

## Behavior Delta

### ADDED
- On first access to Pokemon display, sprites for all 6 piece groups (pawns, knights, bishops, rooks, queen, king) are fetched from the PokéAPI or sprite asset endpoint.
- The sprite data (URL or base64) for each piece group is stored in `localStorage` under a stable key (e.g., `pokemon-sprite-cache-v1`).
- On subsequent loads, the cached sprite data is read from `localStorage` and used directly — no network request is made.
- If the cache is missing or stale (e.g., version bump), sprites are re-fetched and the new cache is written.
- Sprites display correctly on both the lobby UI (piece previews) and the game page (board rendering via `ChessBoard` + `PokemonPiece`).

### MODIFIED
- Lobby `ModeSelector` and `PvpCreateForm`/`PvpJoinForm` now trigger the sprite-cache-aware fetch when Pokemon display is selected.
- `PokemonPiece` component reads sprite from localStorage cache first, falls back to fetching if absent.
- `ChessBoard` rendering for Pokemon display uses the cached sprite URLs; no visual regression.

### REMOVED
- No behavior is removed.

## Acceptance Criteria

- **AC-1:** Given Pokemon display is selected in a new PvP room creation, when the room is created/started, then sprite data for all 6 piece groups is stored in `localStorage` under a stable cache key.
- **AC-2:** Given an existing saved game/session with localStorage sprite cache, when the page is reloaded, then sprites display immediately without an network fetch (verified via DevTools Network panel — 0 requests for sprite assets).
- **AC-3:** Given a fresh browser session (localStorage cleared), when a Pokemon room is joined or started, then sprites are fetched from the sprite endpoint and cached, and display correctly on both lobby and game page.
- **AC-4:** Given a version bump (e.g., cache key `pokemon-sprite-cache-v1` → `v2`), when a page loads, stale cache is detected, sprites are re-fetched, and the new cache is written.

## Edge Cases & Error States

- **Failed fetch:** If the sprite endpoint returns 404 or times out, display a placeholder chess piece graphic and log the error to the console. The game remains playable with classic display fallback.
- **Corrupt cache:** If localStorage data is malformed (not valid JSON, missing expected fields), the cache is cleared and sprites are re-fetched.
- **Different display mode:** If the user switches from Pokemon display to classic display, the sprite cache is left in place but ignored; switching back to Pokemon displays cached sprites immediately.

## Non-Goals

- Optimizing sprite file sizes or converting to WebP/AVIF — only cache and display the existing sprite assets.
- Persisting the cache across device changes — this is a browser-local feature.
- Exposing the sprite endpoint URL or cache key to the user UI.

## Open Questions

- What is the exact sprite endpoint URL or asset path pattern? (Required before implementation)
- Should the cache key include the Pokemon set version (e.g., Kanto only vs. all Pokemon)?
- What is the cache TTL / staleness policy (always cache until version bump, or time-based expiration)?
- What placeholder graphic is used when sprite fetch fails?

---