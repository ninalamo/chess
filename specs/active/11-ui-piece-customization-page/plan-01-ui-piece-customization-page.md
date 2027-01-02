---
slug: 11-ui-piece-customization-page
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-12]
supports: []
depends-on: none
created: 2027-01-02
updated: 2027-01-02
---

# Plan 01: UI Piece Customization Page — Implementation Slices

## Scope & Boundaries
- **Delivers:** The `/customize` App Router page fully wired with piece skin selection, live preview, guest `localStorage` persistence, and authenticated Server Action persistence scaffolding—all using typed mock adapters until `09`/`10` are connected, zero new runtime packages, strict TS compliance, and full responsive/mobile support.
- **Out of scope for this plan:** Pure mapping/validation/fallback logic (`09-logic-piece-skin-config`), `localStorage` adapter internals, SQL migrations, RLS policies, Server Action implementation, sprite manifest hosting/CSP (`10-infra-piece-skin-storage`), modifying `chess.js` rules, FEN/PGN formats, `games`/`moves` rows, or Realtime game broadcasts. These will be addressed in later plans or specs.
- **Stack / Agent note:** Frontend/Next.js App Router stack only. Cross-stack handoff to `09`/`10` via explicit `PieceRenderer` adapter contract and `resolvePieceVisual()` / `resolveSpriteAssetSrc()` calls. No backend changes in this plan.

## Calibrated Decisions
- **AC-1..AC-12 scope:** All acceptance criteria covered in this single plan via slice-sized tasks; no behavioral gaps.
- **Piece renderer fallback chain:** Classic SVG → resolved sprite asset via `resolveSpriteAssetSrc()` → `onError` fallback to classic SVG (zero layout shift). All three paths are covered.
- **Guest persistence:** `localStorage` adapter on client mount, avoiding SSR hydration mismatch. `QuotaExceededError` handled non-blockingly.
- **Authenticated mode:** Server Component reads initial config; writes via stubbed `savePieceSkinPreference` / `resetPieceSkinPreference` Server Actions (placeholder implementations for type safety; real logic in `10`).
- **`PREVIEW_SHOWCASE_FEN`:** Curated FEN with all 6 piece types for both White/Black, used in `interactionMode="preview"` ChessBoard.
- **Responsive geometry:** Desktop side-by-side editor + sticky live preview vs. mobile stacked/tabbed layout; all `rem` units, shared SCSS tokens from `07`.
- **Zero new packages:** No `npm install`; all logic reuses `@supabase/ssr`, `@supabase/supabase-js`, `chess.js`, `react`, `react-dom`, `next`, `tailwindcss`, `sass-embedded`.

## Grounded Context & Reuse
- **Inspected files:** 
  - `chess-next-scaffold/src/app/customize/page.tsx` — current "Coming Soon" stub
  - `chess-next-scaffold/src/app/games/[gameId]/` — active match board integration points
  - `chess-next-scaffold/src/components/chess-board/` — `ChessBoard` component
  - `chess-next-scaffold/src/lib/featureFlags.ts` — feature flag utilities
  - `specs/active/06-ui-board-and-controls.md` — board contract and `interactionMode="preview"` usage
  - `specs/active/07-ui-lobby-and-routing.md` — SCSS token contract and `/` CTA slot
  - `specs/active/08-ui-game-hud-and-feedback.md` — `CapturedPiecesTray` contract
  - `specs/active/09-logic-piece-skin-config.md` — `resolvePieceVisual()`, `serializeSkinConfig()`, `findDuplicateSpriteRoles()` signatures
  - `specs/active/10-infra-piece-skin-storage.md` — `resolveSpriteAssetSrc()`, Server Action signatures
- **Reused helpers/patterns:** 
  - `next/link` for navigation, `next/font` for zero-dependency font loading (per spec `07` Art. VI.5)
  - `clsx`/classnames pattern for conditional class merging (existing in codebase)
  - `aria-live="polite"` announcement pattern (existing in codebase)
  - `prefers-reduced-motion` media query pattern (existing in codebase)
  - SCSS `.module.scss` zero-px/zero-hex enforcement (constitution Art. VI.4)

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  A[/customize page.tsx] --> B[CustomizePage stub]
  B -->|static "Coming Soon"| C[lobby link]
```
<Plain summary: Current `/customize` is a static stub with no interactivity, no piece skin logic, no preview, no persistence.>

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  A[/customize page.tsx] --> B[PieceSkinWorkspace Provider]
  B --> C[Role Slot Strip]
  B --> D[Sprite Picker Grid]
  B --> E[Live Mini-Board Preview]
  B --> F[Skin Action Bar]
  C -->|assign sprite| G[PieceRenderer Adapter]
  D -->|select sprite| G
  E -->|updates from G| B
  F -->|save/reset| H[Server Action (stub)]
  H -->|persist| I[localStorage (guest) / Supabase (auth)]
  G -->|render piece| J[ChessBoard 06 interactionMode="preview"]
  G -->|render piece| K[CapturedPiecesTray 08]
```
<Plain summary: New `/customize` page composes PieceSkinWorkspace → RoleSlotStrip + SpritePicker + LivePreview + ActionBar. PieceRenderer adapts config into ChessBoard/CapturedPiecesTray render props. Save routes through stubbed Server Actions → localStorage / Supabase. All paths use existing deps only.>

### Data Flow — Current
```mermaid
flowchart TD
  X[User visits /] --> Y[static CustomizePage]
  Y -->|click "Customize"| Z[nothing interactive]
```
<Plain summary: No data flow — purely static "Coming Soon" page.>

### Data Flow — Proposed
```mermaid
flowchart TD
  A[User clicks "Customize Pieces" on /] --> B[navigate to /customize]
  B --> C[PieceSkinWorkspace Server Component hydrates auth pref / default guest]
  C --> D[Role Slot Strip renders 6 slots with current config]
  D --> E[Sprite Picker filters live by name/ID]
  C --> F[Live Mini-Board Preview mounts ChessBoard interactionMode="preview" with PREVIEW_SHOWCASE_FEN]
  D -->|user assigns sprite| G[PieceRenderer adapts config → ChessBoard piece images]
  G -->|instant update| F[preview updates instantly]
  F -->|toggle showRoleBadges| C
  C -->|user clicks "Save"| H[Server Action savePieceSkinPreference (stub)]
  H -->|non-leaking error mapping| I[aria-live polite announcement]
  I -->|success| C
  C -->|user clicks "Reset All"| J[confirm dialog → resetPieceSkinPreference (stub)]
  J -->|reset| C
```
<Plain summary: Happy path + error/edge paths covered. Entry → hydrate → compose UI → assign sprite → preview updates → save → persist → refresh. All AC-* paths mapped.>

## Blast Radius & Risks
- **Files touched:** 
  - Modified: `chess-next-scaffold/src/app/customize/page.tsx` (rewrite from stub to full implementation)
  - New: `chess-next-scaffold/src/components/piece-skins/` directory (6 files: `create-piece-skin-renderer.tsx`, `helpers.ts`, `types.ts`, `RoleSlotStrip.tsx`, `SpritePicker.tsx`, `SkinPreviewPanel.tsx`, `SkinActionBar.tsx`)
  - Modified: `chess-next-scaffold/src/app/customize/loading.tsx` (new skeleton)
  - Modified: `chess-next-scaffold/src/app/customize/error.tsx` (new non-leaking boundary)
- **Call sites / contracts impacted:** 
  - `06-ui-board-and-controls` `ChessBoard` `interactionMode="preview"` prop receives `PieceRenderer` output
  - `08-ui-game-hud-and-feedback` `CapturedPiecesTray` receives `PieceRenderer` output  
  - `/games/[gameId]` passes resolved `pieceRenderer` and `showRoleBadges` via `ActiveGameSkinBoundary` contract
  - `07-ui-lobby-and-routing` `/` CTA slot points to `/customize` (already in place)
- **Risks / approvals needed:** 
  - SCSS zero-px/zero-hex compliance — constitution Art. VI.4 grep will verify
  - Zero `SUPABASE_SECRET_KEY` leakage — client-bundle grep check
  - `localStorage` quota handling — non-blocking warning only
  - All risks are localized to the `/customize` feature slice; no shared module changes

## Dependencies
- **Depends on:** `none` (first plan in the spec; `09`/`10` wired in later plans via `supports` edges)

## Tasks (Implementation Slices)

### status: done Scaffold `/customize` page structure + Shell Component
- **Status:** done
- **Covers:** AC-1, AC-8
- **Files:** 
  - Modify: `chess-next-scaffold/src/app/customize/page.tsx` (rewrite from stub to full workspace)
  - New: `chess-next-scaffold/src/app/customize/loading.tsx` (skeleton)
  - New: `chess-next-scaffold/src/app/customize/error.tsx` (non-leaking boundary)
- **Change:** Replace the "Coming Soon" static page with a Server Component wrapper (`PieceSkinWorkspace`) that resolves auth session and initial saved preference (guest `localStorage` default or authenticated config), renders the full interactive workspace, and includes `loading.tsx`/`error.tsx` boundaries. Zero hardcoded `px`/raw hex in new `.module.scss` files (will use SCSS tokens from `07`).
- **Verify:** `npm run build` succeeds with zero errors; `npm run lint` passes; SCSS grep confirms zero hardcoded `px` values and zero raw hex color codes in new `.module.scss` files; TypeScript strict pass with zero `any`.

### T-02: Role Slot Strip component
- **Status:** pending
- **Covers:** AC-2, AC-5, AC-9
- **Files:** 
  - New: `chess-next-scaffold/src/components/piece-skins/RoleSlotStrip.tsx`
- **Change:** Renders all 6 chess roles (`Pawn`, `Knight`, `Bishop`, `Rook`, `Queen`, `King`) with classic role icon, current assigned visual/name, duplicate warning cue (if same sprite used across multiple roles), and per-slot reset back to Classic. Uses `rem` sizing, focus rings, `aria-label` from `resolvePieceVisual()`, and duplicate-role warning indicator. Keyboard navigable (`Arrow` keys / `Tab` + `Enter`/`Space` to assign).
- **Verify:** Unit test `filterSpriteCatalog`/`findDuplicateSpriteRoles` deterministic equality; visual regression check that all 6 slots render with correct labels; `npm run lint` passes.

### T-03: Sprite Picker grid component
- **Status:** done
- **Covers:** AC-3, AC-6, AC-10
- **Files:** 
  - New: `chess-next-scaffold/src/components/piece-skins/SpritePicker.tsx`
- **Change:** Searchable/filterable grid of sprite assets filtered live by name/ID (case-insensitive). Includes `"Classic Chess Piece"` option at the top. Renders friendly empty-search state with `"Clear search"`. Full keyboard navigation and focus retention (`Arrow` keys to navigate, `Enter`/`Space` to assign). Uses `filterSpriteCatalog` pure helper. No new runtime packages — filters entries array already in scope.
- **Verify:** Unit test `filterSpriteCatalog` name/ID/tag match, case-insensitivity, empty results; keyboard navigation flow test; `npm run build` passes.

### T-04: Live Mini-Board Preview component
- **Status:** done
- **Covers:** AC-3, AC-7, AC-11
- **Files:** 
  - Modify: `chess-next-scaffold/src/components/piece-skins/SkinPreviewPanel.tsx` (new or extended)
  - Consumes: `PREVIEW_SHOWCASE_FEN` from `helpers.ts`
- **Change:** Mounts `06-ui-board-and-controls`'s `ChessBoard` in `interactionMode="preview"` using `PREVIEW_SHOWCASE_FEN` (zero move emissions, zero turn errors). Updates instantly when picking a sprite, toggling `showRoleBadges`, or flipping preview orientation (`White` / `Black`). Optionally previews compact promotion row (`q`, `r`, `b`, `n`) and captured-piece sample strip. Uses `PieceRenderer` adapter output.
- **Verify:** `npm run build` passes; visual check that preview updates instantly on sprite change; `PREVIEW_SHOWCASE_FEN` renders all 6 piece types for both colors; no console errors.

### T-05: Skin Action Bar (Save/Reset controls)
- **Status:** done
- **Covers:** AC-4, AC-10, AC-12
- **Files:** 
  - New: `chess-next-scaffold/src/components/piece-skins/SkinActionBar.tsx`
- **Change:** Renders Save / Apply, per-slot Reset, Reset All to Classic, and return/create/join CTAs. Save persists via stubbed `savePieceSkinPreference` Server Action (type-safe placeholder; real logic in `10`) with non-leaking inline error mapping for `RATE_LIMITED`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `STORAGE_UNAVAILABLE`, `INTERNAL_ERROR` announced via `aria-live="polite"`. Reset All uses accessible confirmation dialog (`Escape` cancels, focus returns to trigger). Keeps editor responsive without crashing if `localStorage` is blocked or throws `QuotaExceededError` (non-blocking warning).
- **Verify:** Unit test error mapping for all 5 error codes; accessible dialog behavior (`Escape` cancels); `npm run lint` passes; `npm run build` passes.

### T-06: Integration with 06 Board & 08 HUD + Active-match wiring
- **Status:** done
- **Covers:** AC-3, AC-11, AC-12
- **Files:** 
  - Modify: `chess-next-scaffold/src/components/piece-skins/create-piece-skin-renderer.tsx` (new — PieceRenderer adapter)
  - Consumes: `resolvePieceVisual()` from `09`, `resolveSpriteAssetSrc()` from `10` (stubbed imports)
- **Change:** Exports `createPieceSkinRenderer(config, catalog, options)` returning a `PieceRenderer` compatible with `06-ui-board-and-controls` (`{ piece, square, isSelected, isDragging, showRoleBadge } => ReactNode`) and `08-ui-game-hud-and-feedback`'s `CapturedPiecesTray`. Handles: classic SVG fallback (when `kind === 'classic'`, `usedFallback === true`, `resolveSpriteAssetSrc()` returns `null`, or `<img>` triggers `onError`), team-side visual framing (`w` vs. `b`), optional corner role-badge overlay (`showRoleBadge`), and square-safe sizing (`rem`/`%` + `object-fit: contain`).
- **Verify:** `npm run build` passes; TypeScript strict zero `any`; verify `PieceRenderer` output renders correctly in `ChessBoard` preview and `CapturedPiecesTray`; cross-check that `aria-label` includes role + sprite name (e.g., `"White Pawn — Pikachu"`).

## Open Decisions
- <None. All calibration questions resolved.>

---