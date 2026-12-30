---
slug: 11-ui-piece-customization-page
status: approved
created: 2026-12-30
updated: 2026-12-30
version: 0.1.0
---

# Multiplayer Chess — UI Piece Customization Page (Phase 2)

## Objective

Define the `/customize` App Router configuration page (linked directly from `/` before a user creates, joins, or signs into a game), the shared `PieceRenderer` adapter bridging `09`/`10` into `06-ui-board-and-controls` and `08-ui-game-hud-and-feedback`, the live mini-board preview and readability controls (White/Black team distinction + optional role-badge glyphs), guest and authenticated persistence wiring, and safe end-to-end integration back into active matches—without modifying chess rules, `games`/`moves`, FEN, PGN, or Realtime game broadcasts.

## Navigation, Composition & Rendering Diagrams

### flowchart: Customization Entry & Rendering Pipeline

```mermaid
flowchart TD
    subgraph App ["Next.js 16 App Router"]
        direction TB
        LO["/ Layout Root"] -->|shared navigation| NH["Nav Header"]
        NH -->|CTAs| CT["Create Game"]
        NH -->|CTAs| JG["Join Game"]
        NH -->|CTAs| CP["Customize Pieces"]
        CP -->|reserved slot| CW["/customize"]
        CW -->|Server Component| SH["Shell: auth session + initial saved pref"]
        SH -->|hydrate config| PR["PieceRenderer Adapter"]
        PR -->|feed| CB["ChessBoard (06) interactionMode='preview'"]
        PR -->|feed| CPT["CapturedPiecesTray (08)"]
        CB -->|preview updates| SH
        CPT -->|preview updates| SH
        SH -->|return/create/join| LO
    end
```

### stateDiagram-v2: `/customize` Editor Lifecycle

```mermaid
stateDiagram-v2
    [*] --> hydrating
    note right of hydrating: Server Component resolves auth session<br/>and initial saved preference (if signed in);<br/>defaults to guest localStorage mount
    hydrating --> clean: config loaded, UI rendered
    clean --> dirty: user assigns a sprite to a slot, toggles showRoleBadges,<br/>or changes orientation
    dirty --> saving: user clicks "Save Changes"
    saving --> saved: Server Action succeeds, preference persisted
    saved --> clean: UI refreshes with persisted config
    clean --> save_error: Server Action returns error code
    note right of save_error: Non-leaking error mapped to ARIA live announcement<br/>(RATE_LIMITED, VALIDATION_ERROR, UNAUTHORIZED, STORAGE_UNAVAILABLE, INTERNAL_ERROR)
    dirty --> sanitized_warning: sanitizeSkinConfig() emits warnings for removed/unknown sprite IDs<br/>(config auto-resets affected slots to Classic)
    sanitized_warning --> clean: dismissible notice displayed, customization stays active
    clean --> sync_conflict: user signs in after customizing as guest;<br/>server preference wins by default, local preference offered as merge option
    note right of sync_conflict: Accessible merge prompt; user choice stored, no data loss
    [*] --> hydrating
```

## Scope & Non-Goals

### In Scope

- **Direct entry from `/`:** The reserved `"Customize Pieces"` CTA/link on `/` (and optional header nav slot) reaches `/customize` without sign-in wall, zero active-game requirement, full client-side persistence via `10-infra-piece-skin-storage`'s `localStorage` adapter.
- **`/customize` route (`page.tsx`, `loading.tsx`, `error.tsx`):** Server Component wrapper hydrating initial auth preference when signed in, or passing default for guest `localStorage` mount; interactive client workspace.
- **Shared `PieceSkinProvider` / hook + `createPieceSkinRenderer()` adapter:** Bridges `09`/`10` into `06-ui-board-and-controls` and `08-ui-game-hud-and-feedback`; classic SVG fallback when `kind === 'classic'`, `usedFallback === true`, `resolveSpriteAssetSrc()` returns `null`, or `<img>` triggers `onError`; team-side visual framing (`w` vs. `b`); optional corner role-badge overlay (`showRoleBadge`); square-safe sizing (`rem`/`%` + `object-fit: contain`).
- **6-slot role selector strip:** `p`, `n`, `b`, `r`, `q`, `k` with classic role icon, current assigned visual/name, duplicate warning cue (if same sprite used across multiple roles and duplicates are allowed), and per-slot reset back to Classic.
- **Searchable/filterable sprite picker grid:** Filters live by name/ID (and optional tags pending `09` catalog metadata); includes a clear `"Classic Chess Piece"` option at the top; renders a friendly empty-search state with `"Clear search"`; supports full keyboard navigation and focus retention.
- **Live mini-board preview:** Mounts `06-ui-board-and-controls`'s `ChessBoard` in `interactionMode="preview"` using `PREVIEW_SHOWCASE_FEN` (zero move emissions, zero turn errors); updates instantly when picking a sprite, toggling `showRoleBadges`, or flipping preview orientation (`White` / `Black`); optionally previews a compact promotion row (`q`, `r`, `b`, `n`) and captured-piece sample strip so players verify readability in every in-game surface before playing.
- **White vs. Black team differentiation styling:** Distinct non-color-only visual differentiation (base ring/pedestal border style, outline/shape cue) plus accessible `aria-label` from `resolvePieceVisual()` such as `"White Pawn — Pikachu"` / `"Black Pawn — Pikachu"`.
- **`showRoleBadges` corner glyph overlay & toggle:** Classic role-badge glyphs displayed in corner when enabled; consistent between config default and explicit HUD override.
- **Save / Apply, per-slot Reset, Reset All to Classic, and return/create/join CTAs:** Save persists via `10`'s Server Actions (with guest `localStorage` fallback during UI-first development); Reset All uses an accessible confirmation dialog.
- **Storage warning & error feedback (`aria-live="polite"`)** : Guest `QuotaExceededError`, blocked storage, Server Action errors announced politely.
- **Active-match wiring contract for `/games/[gameId]`:** Passes resolved `pieceRenderer` and `showRoleBadges` into `GameRoomClientProps` (`08`) -> `ChessBoard` (`06`), promotion picker, and `CapturedPiecesTray`.
- **SCSS layout/token contract:** Responsive layout geometry, semantic tokens reused from `07`.
- **Accessibility baseline:** Semantic roles, keyboard navigation, focus rings, `aria-live` announcements, `prefers-reduced-motion` static fallback.
- **Unit/component/E2E/accessibility test matrix.**

### Out of Scope

- Pure mapping/validation/fallback logic (`09-logic-piece-skin-config`), `localStorage` adapter internals, SQL migrations, RLS policies, Server Action implementation, or sprite manifest hosting/CSP (`10-infra-piece-skin-storage`), modifying `chess.js` rules, FEN/PGN formats, `games`/`moves` rows, or Realtime game broadcasts, arbitrary user image file uploads or external URL inputs, and unapproved audio/animations.

## Architectural, Security, Caching, Styling & Accessibility Constraints

### Pre-Auth & Pre-Match Direct Entry

Users MUST reach `/customize` directly from `/` with zero sign-in wall, zero active-game requirement, and full client-side persistence via `10-infra-piece-skin-storage`'s `localStorage` adapter.

### Chess Integrity Isolation (Articles II.1, II.2)

Customizing sprites alters strictly visual presentation. Board legality, pawn promotion rules (a Pikachu pawn promoted to Queen renders as the assigned Queen sprite), captured material math, and server outcomes remain unaffected.

### No Unsafe Asset Injection (Article V.3)

Render catalog sprites exclusively through standard `<img>` elements resolved via `resolveSpriteAssetSrc()` from `10-infra-piece-skin-storage`—NEVER inject SVG markup via `dangerouslySetInnerHTML`, and NEVER expose a free-text image URL input or file uploader.

### Broken-Image Resilience

Wrap sprite `<img>` elements with an `onError` guard keyed by `assetKey` (preventing blank squares AND preventing infinite error loops) that immediately falls back to the classic SVG piece from `06-ui-board-and-controls` with zero layout shift.

### Caching & SSR Safety (Articles IV.1, IV.3, IV.4)

Keep authenticated preference reads dynamic (never write per-user skin configs into `'use cache'` entries). Never read `window.localStorage` during SSR; handle guest hydration safely without React hydration mismatches. Do NOT query skin preferences in `proxy.ts`.

### Key Hygiene (Article V.1)

Zero `SUPABASE_SECRET_KEY` or legacy `anon`/`service_role` key references in client modules.

### Styling Discipline (Article VI.4)

Use **`rem` units** and shared **SCSS variables/mixins** from `07-ui-lobby-and-routing` (`src/styles/_variables.scss`, `_mixins.scss`)—zero hardcoded `px` values and zero raw hex color literals in `.module.scss` files. Ensure consistent square aspect framing for varied sprite proportions.

### Accessibility & Non-Color-Only Readability (Article VI.4)

- White vs. Black piece differentiation MUST combine visual contrast with non-color-only cues (e.g., distinct base ring/pedestal border style, outline/shape cue, plus accessible `aria-label` from `resolvePieceVisual()` such as `"White Pawn — Pikachu"` / `"Black Pawn — Pikachu"`).
- Semantic roles & keyboard navigation across the 6-slot strip, search field, sprite grid (`Arrow` keys / `Tab` + `Enter`/`Space` to assign), toggles, and Reset/Save controls.
- Visible high-contrast focus rings, `aria-live="polite"` announcements for slot assignments, save success/failure, reset, and sanitization warnings, and `prefers-reduced-motion` static fallback if animated sprites are ever enabled.

### Strict TypeScript & Dependency Restraint (Articles VI.3, VI.5)

`strict: true`, zero `any`, zero silenced lint/TS rules, zero new runtime packages.

## Route, Adapter & Component Contracts

### Main page integration (`/` in `07`)

Activate the reserved `"Customize Pieces"` CTA/link pointing to `/customize` alongside Create Game and Join Game (visible before login and before creating/joining a match).

### Route shell (`/customize`)

- **`page.tsx`** (Server Component resolving auth session and initial saved preference if signed in; dynamic rendering).
- **`loading.tsx`** skeleton.
- **`error.tsx`** non-leaking recovery boundary.

### Shared renderer adapter (`src/components/piece-skins/create-piece-skin-renderer.tsx`)

- Exports `createPieceSkinRenderer(config, catalog, options)` returning a `PieceRenderer` compatible with `06-ui-board-and-controls` (`{ piece, square, isSelected, isDragging, showRoleBadge } => ReactNode`) and `08-ui-game-hud-and-feedback`'s `CapturedPiecesTray`.
- Consumes `resolvePieceVisual()` (`09`) and `resolveSpriteAssetSrc()` (`10`).
- Handles: classic SVG fallback (when `kind === 'classic'`, `usedFallback === true`, `resolveSpriteAssetSrc()` returns `null`, or `<img>` triggers `onError`), team-side visual framing (`w` vs. `b`), optional corner role-badge overlay (`showRoleBadge` resolved consistently between config default and explicit HUD override), and square-safe sizing (`rem`/`%` + `object-fit: contain`).

### Pure helper contracts (`src/components/piece-skins/helpers.ts`)

- `filterSpriteCatalog(entries, query, filters?)` (case-insensitive match on `displayName`, `id`, and optional `tags`, pure and deterministic).
- `findDuplicateSpriteRoles(config)` (returns roles sharing the same `spriteId` so UI can warn cleanly if duplicates are permitted).
- `isSkinConfigDirty(draft, persisted)` (uses `serializeSkinConfig()` from `09` for deterministic equality comparison).
- `PREVIEW_SHOWCASE_FEN` (curated valid FEN containing all 6 piece types for both White and Black clearly arranged on a realistic board so readability is immediately visible).

### Component prop interfaces (`src/components/piece-skins/types.ts`)

- `PieceSkinWorkspaceProps` (initial server config or `null` for guest, `isAuthenticated`, `catalog`)
- `RoleSlotStripProps` (`activeSlot`, `config`, `catalog`, `duplicateRoles`, `onSelectSlot`, `onResetSlot`)
- `SpritePickerProps` (`activeSlot`, `selectedSpriteId`, `entries`, `query`, `onQueryChange`, `onSelectClassic`, `onSelectSprite`)
- `SkinPreviewPanelProps` (`config`, `catalog`, `orientation`, `onToggleOrientation`, `showRoleBadges`, `onToggleRoleBadges`, optional `previewFenMode`)
- `SkinActionBarProps` (`isDirty`, `isSaving`, `hasAnyCustomSkin`, `saveStatus`, `onSave`, `onResetAll`)
- `ActiveGameSkinBoundary` contract specifying how `/games/[gameId]` passes the resolved `pieceRenderer` and `showRoleBadges` into `GameRoomClientProps` (`08`) -> `ChessBoard` (`06`), promotion picker, and `CapturedPiecesTray`.

## Functional Requirements & Edge Cases

- **Direct entry & zero auth friction:** Visiting `/` lets any visitor click `"Customize Pieces"` → land on `/customize` → assign e.g. Pawns = Pikachu, Bishops = Psyduck → preview immediately → persist → return to `/` and create or join a game with those sprites active.
- **Role slot workflow:** Displays all 6 chess roles (`Pawn`, `Knight`, `Bishop`, `Rook`, `Queen`, `King`) with classic role icon, current assigned visual/name, duplicate warning cue (if same sprite used across multiple roles and duplicates are allowed), and per-slot reset back to Classic.
- **Searchable sprite picker:** Filters live by name/ID (and optional tags pending `09` catalog metadata); includes a clear `"Classic Chess Piece"` option at the top; renders a friendly empty-search state with `"Clear search"`; supports full keyboard navigation and focus retention.
- **Live mini-board preview:** Mounts `06-ui-board-and-controls`'s `ChessBoard` in `interactionMode="preview"` using `PREVIEW_SHOWCASE_FEN` (zero move emissions, zero turn errors); updates instantly when picking a sprite, toggling `showRoleBadges`, or flipping preview orientation (`White` / `Black`); optionally previews a compact promotion row (`q`, `r`, `b`, `n`) and captured-piece sample strip so players verify readability in every in-game surface before playing.
- **Team & role readability:** Applies distinct non-color-only visual differentiation for White vs. Black sides when custom sprites are active (plus crisp corner classic role-badge glyphs when `showRoleBadges` is enabled) so two Pikachus on opposing sides remain instantly distinguishable.
- **Persistence, warnings & errors:**
  - Guest mode reads/writes `10`'s `localStorage` adapter on client mount, avoiding SSR hydration mismatch.
  - Authenticated mode reads initial config via Server Component (zero flash) and writes via `10`'s `savePieceSkinPreference` / `resetPieceSkinPreference` Server Actions (with non-leaking inline error mapping for `RATE_LIMITED`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `STORAGE_UNAVAILABLE`, `INTERNAL_ERROR`).
  - When `sanitizeSkinConfig()` emits warnings (e.g., a previously saved Pokémon ID was removed from the catalog), show a clear dismissible notice naming the affected role(s) reset to Classic without blocking customization or play.
  - When `localStorage` is blocked or throws `QuotaExceededError`, display a non-blocking warning and keep the editor responsive without crashing.
- **Active-match handoff:** Entering `/games/[gameId]` renders the user's active configuration across the chessboard, pawn promotion picker, and captured-piece trays (with `aria-label` reflecting `"White Pawn — Pikachu"`). If a custom image fails to load mid-game, only that failed sprite degrades cleanly to the classic SVG without interrupting moves or clocks.
- **Reset All guard:** Guard destructive `"Reset All to Classic"` with an accessible confirmation dialog (`Escape` cancels, focus returns to trigger).
- **Mobile & narrow viewport usability:** Controls, sprite picker, and live preview stay reachable without horizontal overflow or tiny tap targets.

## SCSS Layout & Visual State Contract

Responsive layout geometry (desktop side-by-side editor + sticky live preview vs. mobile stacked/tabbed layout) and semantic tokens reused from `07`:

- **Role slot cards:** Active selection border/focus ring, duplicate-role warning indicator, reset button.
- **Sprite picker responsive grid:** `rem` sizing, selected check indicator, keyboard focus ring, empty state.
- **Team differentiation framing for White vs. Black custom sprites:** Distinct base ring/pedestal border style, subtle contrast backing so dark/light sprites stay readable on both light and dark squares.
- **Corner role-badge overlay sizing (`rem`), legibility halo/pill, and placement that never obscures critical sprite silhouette details.**
- **Image framing (`object-fit: contain`, padding inside square) and reduced-motion static rule.**
- **Save status / sanitization warning / error banners.**
- **Explicit check forbidding hardcoded `px` values and raw hex color codes in `.module.scss`.**

## Acceptance Criteria

1. `/` displays active `"Customize Pieces"` entry reachable before creating/joining a game or signing in.
2. `/customize` works cleanly for both guests (`localStorage`) and authenticated users (Supabase Server Actions) with zero SSR hydration mismatch and zero per-user data inside `'use cache'`.
3. Replacing `p -> pikachu` and `b -> psyduck` updates the live `ChessBoard` preview (`interactionMode="preview"`), role strip, and active `/games/[gameId]` board + promotion picker + captured-piece trays while leaving `chess.js` legality, FEN, PGN, `moves`, and Realtime payloads completely untouched.
4. Broken sprite `<img>` falls back cleanly to classic SVG with no blank squares or error loop.
5. White vs. Black team cues use contrast + non-color-only framing and `aria-label` includes role + sprite name.
6. `showRoleBadges` toggles classic role glyphs accurately.
7. Zero `dangerouslySetInnerHTML`, zero arbitrary URL inputs, zero `SUPABASE_SECRET_KEY` leaks.
8. SCSS check confirms zero hardcoded `px` values and zero raw hex color codes in `.module.scss` files.
9. Full keyboard navigation, focus rings, accessible `alt`/`aria-label`, and `aria-live` announcements pass.
10. Responsive desktop/mobile layouts have zero horizontal overflow.
11. Strict TS with zero `any`.
12. Tests pass; diff scoped strictly to `11-ui-piece-customization-page`.

## Unit, Component, E2E & Accessibility Test Matrix

| Test Category | Required Scenarios |
|---|---|
| **filterSpriteCatalog** | name/ID/tag match, case-insensitivity, empty results |
| **findDuplicateSpriteRoles** & `isSkinConfigDirty` | deterministic equality |
| **createPieceSkinRenderer** | classic default, custom sprite `<img>` src + `aria-label`, `showRoleBadge` on/off, team framing `w` vs. `b`, `null` asset src fallback, runtime `img` `onError` fallback to classic SVG without infinite loop |
| `/` entry link navigates directly to `/customize` while logged out | |
| `/customize` role selection + picking Pikachu for Pawns updates live preview immediately and preserves other slots | |
| Pawn-to-Queen promotion preview renders Queen slot visual | |
| search filter + `"Clear search"` + `"Classic Chess Piece"` reset | |
| per-slot reset & Reset All guard | |
| guest save/reload persistence via `localStorage` with zero SSR hydration warning | |
| blocked/`QuotaExceededError` storage warning | |
| sanitization warning banner when stored config holds a removed sprite ID | |
| authenticated save via Server Action + `RATE_LIMITED`/`INTERNAL_ERROR` feedback | |
| active match `/games/[gameId]` renders configured sprites across board, promotion picker, and captured-piece tray while moves/FEN/PGN remain pure standard chess | |
| full keyboard-only customization flow (`Tab`, arrows, `Enter`, `Escape`) + `aria-live` announcements + contrast/focus checks | |
| responsive mobile & desktop overflow checks | |
| SCSS zero-hex/zero-px grep | |
| client-bundle grep proving zero `SUPABASE_SECRET_KEY` or `dangerouslySetInnerHTML` SVG injection | |

## Calibration & Open Questions

All calibration questions have been resolved and approved:
- **Reset All guard:** Accessible confirmation dialog (`Escape` cancels, focus returns to trigger).
- **New runtime packages:** None added.
- **No pending open questions.**

---