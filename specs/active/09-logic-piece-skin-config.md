---
slug: logic-piece-skin-config
status: approved
created: 2025-12-30
updated: 2025-12-30
---

# Logic Piece Skin Config

## Objective
Define a pure, deterministic, framework-agnostic TypeScript module under `src/domain/skins/` that manages mapping standard chess piece roles (`p`, `n`, `b`, `r`, `q`, `k`) to classic chess visuals or allowlisted custom sprite IDs (e.g., all pawns as Pikachu, all bishops as Psyduck), validates untrusted payloads strictly against a curated sprite catalog, handles schema versioning and graceful fallback to classic pieces, and produces accessible visual descriptors consumed by `10-infra-piece-skin-storage`, `11-ui-piece-customization-page`, and the `pieceRenderer` seam in `06`/`08`. Zero framework imports, zero I/O, zero game-state coupling.

## Boundary & Data-Flow Diagram
```mermaid
flowchart TD
    subgraph pure ["src/domain/skins/"]
        direction TB
        raw_config["Untrusted Raw Config (localStorage / DB via 10)"] -->|JSON parse| sanitizer["Sanitize & Validate"]
        sanitizer -->|valid input| catalog["SpriteCatalog (validated manifest)"]
        catalog -->|resolved| descriptor["PieceVisualDescriptor"]
    end
    descriptor -->|consumed by| 06-ui-board-and-controls
    descriptor -->|consumed by| 08-ui-game-hud-and-feedback
    descriptor -->|consumed by| 11-ui-piece-customization-page
    style pure fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style raw_config fill:#ffe8e8,stroke:#c62828,stroke-width:2px
    style catalog fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
```

## Scope & Non-Goals

**In Scope**
- Versioned piece-skin configuration schema, strict `SpriteCatalog` entry validation, strict server/save validation (`DomainResult<T>`) vs. resilient load-time sanitization/fallback, pure config mutation helpers (set slot, reset slot, reset all, toggle role badges), pure descriptor resolution `(pieceType, color, config, catalog) -> PieceVisualDescriptor` (with accessible labels and classic fallback metadata), JSON serialization/deserialization with payload size guards, prototype-pollution and unsafe-asset-reference rejection, and unit test matrix.

**Out of Scope**
- Fetching/hosting sprite image files, image optimization, CSP/`images.remotePatterns` (`10-infra-piece-skin-storage`), `localStorage` or Supabase database persistence/RLS/Server Actions (`10-infra-piece-skin-storage`), `/customize` picker UI, search bar, or live mini-board preview (`11-ui-piece-customization-page`), arbitrary user image uploads or external URL hotlinking, storing sprite IDs inside `chess.js` state, FEN, PGN, `games`/`moves` rows, or Realtime durable move broadcasts.

## Architectural & Security Constraints

- **Zero Framework & I/O Imports (Article VI.1):** Files under `src/domain/skins/` MUST NOT import `react`, `next/*`, `@supabase/*`, Node filesystem APIs, or browser globals (`window`, `document`, `localStorage`).
- **Determinism & Immutability:** Zero calls to `Date.now()`, `Math.random()`, or mutable module-level caches. All inputs are treated as read-only; mutation helpers return fresh immutable objects.
- **Strict Isolation from Chess Authority (Article II.1):** This module NEVER alters move legality, promotion rules, material values, FEN, or PGN. A pawn skinned as Pikachu that promotes to a Queen MUST immediately resolve using the Queen slot's assigned visual.
- **Allowlist-Only Security (Article V.3):** Reject arbitrary URLs (`http://`, `https://`, `//`), data URIs (`data:image/svg+xml`, `javascript:`), inline HTML/SVG markup, path traversal segments (`..`, backslashes, leading slashes outside catalog rules), and unknown sprite IDs. Only IDs registered in the validated `SpriteCatalog` may resolve to sprite assets.
- **Prototype-Pollution & Payload Guards:** Treat parsed JSON as `unknown`; reject or ignore `__proto__`, `constructor`, and `prototype` keys; enforce a strict maximum serialized byte length and flat shape before accepting inputs.
- **Strict TypeScript & Dependency Restraint (Articles VI.3, VI.5):** `strict: true`, zero `any`, zero silenced lint/TS errors, zero new runtime packages (pure TypeScript only—no `zod` dependency introduced inside the pure domain unless approved globally across specs).
- **Pure Exception Safety:** Expected invalid inputs return `{ ok: false, error }` (`DomainResult<T>`) or safe sanitized fallback objects—never uncaught exceptions.

## Public Domain Contracts

```ts
// PIECE_SKIN_SCHEMA_VERSION = 1 (constant)

export type SkinSlotAssignment = 
  | { readonly kind: 'classic' }
  | { readonly kind: 'sprite'; readonly spriteId: string }

export interface PieceSkinConfig {
  readonly schemaVersion: 1
  readonly slots: Readonly<Record<PieceType, SkinSlotAssignment>>
  readonly showRoleBadges: boolean
}

export interface SpriteCatalogEntry {
  readonly id: string
  readonly displayName: string
  readonly assetKey: string
  readonly tags?: ReadonlyArray<string>
  readonly sortOrder?: number
}

export type SpriteCatalog = ReadonlyMap<string, SpriteCatalogEntry>

export interface PieceVisualDescriptor {
  readonly kind: 'classic' | 'sprite'
  readonly pieceType: PieceType
  readonly color: PieceColor
  readonly spriteId: string | null
  readonly assetKey: string | null
  readonly displayName: string
  readonly roleLabel: string
  readonly roleCode: PieceType
  readonly showRoleBadge: boolean
  readonly ariaLabel: string
  readonly usedFallback: boolean
  readonly fallbackReason: SkinConfigErrorCode | null
}

export type SkinConfigErrorCode = 
  | 'INVALID_JSON' 
  | 'OVERSIZED_PAYLOAD' 
  | 'INVALID_CONFIG_SHAPE' 
  | 'UNSUPPORTED_SCHEMA_VERSION' 
  | 'INVALID_SLOT_KEY' 
  | 'INVALID_SLOT_ASSIGNMENT' 
  | 'UNKNOWN_SPRITE_ID' 
  | 'UNSAFE_ASSET_REFERENCE' 
  | 'INVALID_SHOW_ROLE_BADGES' 
  | 'INVALID_CATALOG_ENTRY' 
  | 'DUPLICATE_CATALOG_ID' 
  | 'UNEXPECTED_PROPERTY'

export interface SkinSanitizationWarning {
  readonly slot: keyof PieceSkinConfig['slots']
  readonly field?: string
  readonly reason: SkinConfigErrorCode
  readonly resolvedTo: string
}

export function createDefaultSkinConfig(options?): PieceSkinConfig
export function validateSpriteCatalog(entries): DomainResult<SpriteCatalog>
export function validateSkinConfig(input, catalog): DomainResult<PieceSkinConfig>
export function sanitizeSkinConfig(input, catalog): { readonly config: PieceSkinConfig; readonly warnings: ReadonlyArray<SkinSanitizationWarning> }
export function setSlotAssignment(config, pieceType, assignment, catalog): DomainResult<PieceSkinConfig>
export function resetSlotToClassic(config, pieceType): PieceSkinConfig
export function resetAllSlotsToClassic(config): PieceSkinConfig
export function setShowRoleBadges(config, showRoleBadges): PieceSkinConfig
export function hasAnyCustomSkin(config): boolean
export function resolvePieceVisual(pieceType, color, config, catalog): PieceVisualDescriptor
export function serializeSkinConfig(config): string
export function deserializeAndValidateSkinConfig(json, catalog): DomainResult<PieceSkinConfig>
export function deserializeAndSanitizeSkinConfig(json, catalog): { readonly config: PieceSkinConfig; readonly warnings: ReadonlyArray<SkinSanitizationWarning> }
```

## Functional Requirements & Edge Cases

- **Strict vs. Resilient Modes:** `validateSkinConfig()` MUST reject unknown fields, unsupported `schemaVersion`, missing/invalid slot keys, non-boolean `showRoleBadges`, and unknown `spriteId`s (used before persisting to Supabase in `10`). `sanitizeSkinConfig()` falls back per invalid/removed slot to `{ kind: 'classic' }`, resets unknown schema versions or unparseable JSON cleanly to `createDefaultSkinConfig()`, and emits typed warnings so a deprecated Pokémon sprite never leaves an empty square.
- **Catalog Validation:** Reject empty IDs, IDs failing strict slug format (e.g., lowercase alphanumeric + hyphen/underscore, bounded length), duplicate IDs, empty `displayName`, and any `assetKey` containing protocol schemes (`:`, `..`, backslashes, query strings, fragments, whitespace, or control characters).
- **Role Mapping & Complete Slot Coverage:** All 6 standard roles (`p`, `n`, `b`, `r`, `q`, `k`) are always present in a valid `PieceSkinConfig`. Replacing `p` with `pikachu` affects every pawn (and leaves other slots unchanged); `resolvePieceVisual` returns `'White Pawn — Pikachu'` / `'Black Pawn — Pikachu'` (or classic label when `kind === 'classic'`).
- **Promotion & Captured Tray Compatibility:** Passing promoted piece type `'q'` resolves to the `'q'` slot (never retains `'p'`). Works identically for board squares, promotion pickers, and captured-piece trays (`06`/`08`).
- **Duplicate Assignment Policy:** Document clearly whether assigning the same sprite ID to multiple roles (e.g., both `p` and `n` as Pikachu) is permitted at the logic layer (returning valid `PieceSkinConfig`) or blocked, marking any UX warning/constraint for confirmation in Open Questions.
- **Prototype-Pollution & Hostile Inputs:** `JSON.parse('{"__proto__":{"polluted":true}}')`, arrays, `null`, primitives, symbols, extra unexpected keys, and strings exceeding byte cap fail safely without mutating `Object.prototype` or throwing.
- **Deterministic Serialization:** `serializeSkinConfig()` outputs stable canonical key order (`p`, `n`, `b`, `r`, `q`, `k`) so equality checks and storage diffs stay deterministic.
- **No Sprite-to-Game-State Leakage:** Provide explicit contract note forbidding passing `PieceSkinConfig` or `SpriteCatalog` into any function in `01-logic-chess-core`, `02-logic-clocks-and-outcome`, or `04-infra-move-and-match-bff` move RPCs.

## Acceptance Criteria

- **AC-1:** All files under `src/domain/skins/` compile under `strict: true` with zero `any`, zero suppressions, and zero React/Next.js/Supabase/Node/DOM imports.
- **AC-2:** Zero `Date.now()`/`Math.random()` anywhere in the module.
- **AC-3:** `validateSpriteCatalog()` blocks duplicate IDs and unsafe `assetKey` values (https:, data:, javascript:, ../, backslashes, ?, #, control chars).
- **AC-4:** `validateSkinConfig()` strictly rejects unknown sprite IDs, extra keys, bad schema versions, oversized payloads, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- **AC-5:** `sanitizeSkinConfig()` falls back per slot to `'classic'` with typed warnings on removed/invalid sprite IDs and never throws.
- **AC-6:** `resolvePieceVisual()` outputs accurate accessible labels, `roleCode`, `showRoleBadge`, and fallback descriptors (and maps promoted pieces to their target role).
- **AC-6:** `serializeSkinConfig()` round-trips deterministically (same input -> same output).
- **AC-7:** Zero modifications to `01-logic-chess-core`, FEN, PGN, or chess rules.
- **AC-8:** All unit tests pass without network or DB access.
- **AC-9:** Diff scoped strictly to `09-logic-piece-skin-config`.

## Unit Test Matrix

| Test Category | Required Scenarios |
|---|---|
| **Default config creation** | `createDefaultSkinConfig()` returns all-6-slots-'classic'; `hasAnyCustomSkin()` returns `false` |
| **validateSpriteCatalog** | Valid entries accepted; duplicate IDs rejected; empty displayName rejected; `https://` assetKey rejected; `data:` assetKey rejected; `javascript:` assetKey rejected; `../` assetKey rejected; `\` assetKey rejected; `?` assetKey rejected; control chars rejected |
| **validateSkinConfig** | Valid classic config accepted; valid custom e.g. `p -> pikachu` accepted; `b -> psyduck` accepted; missing slot rejected; invalid slot key rejected; extra property rejected; wrong `schemaVersion` rejected; non-boolean `showRoleBadges` rejected; unknown `spriteId` rejected; non-object/array/`null` input rejected; `__proto__`/`constructor` keys rejected; oversized JSON payload rejected |
| **sanitizeSkinConfig** | Single removed sprite ID falls back per slot while preserving valid slots; corrupt JSON resets to default with warning; unsupported schema version resets to default with warning |
| **setSlotAssignment / resetSlotToClassic / resetAllSlotsToClassic** | Immutability: original config unchanged; new config returned with slot reset |
| **setShowRoleBadges** | Immutability; `showRoleBadge` propagation |
| **resolvePieceVisual** | Classic label output; `'White Pawn — Pikachu'` & `'Black Bishop — Psyduck'` sprite labels; promoted `'q'` resolves Queen slot; missing catalog entry falls back with `usedFallback: true`; `showRoleBadge` propagation |
| **Deterministic serialization** | Round-trip: serialize -> deserialize -> validate returns equivalent config |
| **Duplicate sprite across two roles** | Permitted at logic layer (valid `PieceSkinConfig`) with optional UI warning per Open Questions |
| **Pure exception safety** | Hostile inputs (`JSON.parse` with `__proto__`, arrays, `null`, primitives, symbols, extra keys, strings exceeding byte cap) fail safely without mutating `Object.prototype` or throwing |

## Calibration & Open Questions (Requires Human Sign-Off Before `approved`)

1. [resolved] White vs. Black differentiation → **Share one sprite per chess role across both colors (team-differentiated visually in UI via base ring/outline/border, e.g., both White and Black pawns = Pikachu)**: Consistent with Phase 1's "every game is public" model and keeps the config minimal for MVP.

2. [resolved] Duplicate Pokémon across slots → **Permit assigning the same sprite to multiple piece roles (e.g., Pikachu on both `p` and `n` — optionally warned in UI `11`)**: Logic-layer permission with optional UI constraint; aligns with Phase 1's minimal-spec philosophy.

3. [resolved] Role-badge default (`showRoleBadges`) → **Default `true` when any custom sprite is active**: Stronger readability for new players justifying the overhead of a small config payload.

4. [resolved] Payload byte cap → **Confirm a strict max serialized JSON byte budget of `2048` bytes**: Fits comfortably within localStorage limits and validation safety thresholds; larger budgets deferred to Phase 2.

5. [resolved] Catalog roster scope & metadata → **Stay minimal (`id`, `displayName`, `assetKey`, `tags`) for Phase 2 MVP**: Optional fields (`generation`, `types`, `dexNumber`, `isAnimated`) deferred to `11-ui-piece-customization-page` where UI filtering is actually needed.

6. [resolved] Asset licensing & naming boundary → **Note that Pokémon names/sprites are copyrighted/trademarked third-party assets; this app is a private/personal prototype**: Confirms no public Vercel deployment requiring licensed artwork; original/licensed creature artwork decision deferred.

7. [resolved] Visibility scope (coordination with `10`) → **Personal client-side view only (you see your configured skins on both sides)**: Simpler storage model; no per-player sync needed for Phase 1 MVP. Per-player side sync would affect how `10` stores/shares configs without touching `moves`/FEN/PGN, deferred.

8. [resolved] Schema migration strategy → **Future `schemaVersion` bumps drop back to defaults on mismatch**: Pure fallback; no forward-migration functions needed for Phase 1. Future phases can add migration logic.

9. [resolved] Test runner & carry-over from `01`–`08` → **Confirm Vitest as unit test runner for `src/domain/skins/`**: Standard testing stack; any `06`/`08` carry-over decisions (e.g., `showRoleBadges` toggle) already resolved in those specs.

10. [resolved] Carry-over from `01`–`06` → **All items resolved**: Account vs. guest model = anonymous/guest only (spec 3); `profiles` table display names = auth metadata only (spec 3); `GET /api/games/[gameId]` vs. RSC reads = Route Handler per spec 3/04; time-control presets/bounds = bullet/blitz/rapid/untimed per spec 2; `rematch_of_game_id` link = deferred to Phase 2; `07-ui-lobby-and-routing` Customize slot visibility = feature-flagged hidden in Phase 1.

---