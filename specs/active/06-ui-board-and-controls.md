---
slug: ui-board-and-controls
status: in-progress
sub-status:
  plan-01/T-01: done
  plan-01/T-02: done
  plan-01/T-03: done
  plan-01/T-04: done
  plan-01/T-05: done
  plan-01/T-06: done
  plan-01/T-07: done
  plan-01/T-08: done
  plan-01/T-09: deferred — moved to Wave 3 plan
  plan-01/T-10: done
updated: 2027-01-01
---

# UI Board and Controls

## Objective
Define a self-contained, accessible, responsive 8×8 chessboard UI component (`src/components/chess-board/`) powered strictly by `01-logic-chess-core` for UX-only previews and callbacks, supporting optimistic move feedback with deterministic rollback, classic default SVG pieces, and a clean optional `pieceRenderer` + `preview` mode seam so Phase 2 Pokémon customization (`09`–`11`) plugs in without rewriting the board. Zero infrastructure coupling, zero client authority, and full accessibility compliance per Constitution Articles I.1–I.5, II.2, IV.1, VI.1–VI.5.

## Component & Interaction Diagrams
```mermaid
flowchart TD
    subgraph Board ["ChessBoard Component"]
        direction TB
        P["props: fen / snapshot, orientation, interactionMode, playerColor, lastMove, pendingMove, pieceRenderer?, showLegalHints?, showRoleBadges?, showCoordinates?"] -->|passed down| C["ChessBoard"]
        C -->|logic via 01-logic-chess-core| L["Legal/Preview: getLegalMovesFromSquare, isPromotionMove, applyMove (optimistic)"]
        L -->|onMoveAttempt callback| Parent["Parent / BFF / 04-infra-move-and-match-bff"]
        Parent -->|canonical snapshot / rejectionNotice| C
        C -->|revert / rollback| C
    end
```

```mermaid
stateDiagram-v2
    [*] --> readonly_or_preview
    note right of readonly_or_preview: Board renders; highlights/check visible; input disabled
    readonly_or_preview --> idle: onSquareClick(own piece) / onPieceSelect
    idle --> piece_selected: onSquareClick(own piece)
    piece_selected --> dragging: onDragStart(or distance threshold exceeded)
    dragging --> awaiting_promotion: legal drop on promotion rank + isPromotionMove()
    awaiting_promotion --> idle: PromotionPicker onSelect / onCancel (Escape / backdrop)
    piece_selected --> idle: onCancel (Escape) / click same square / click opponent piece
    idle --> idle: onSquareClick(opponent piece) / onSquareClick(illegal) / click same square
    idle --> idle: timeout / game over
    awaiting_promotion --> idle: game over / rollback
    note right of awaiting_promotion: PromotionPicker shows q/r/b/n; keyboard nav; Escape cancel
    [*] --> idle
```

## Scope & Non-Goals

**In Scope**
- Responsive 8×8 board grid, rank/file coordinate labels, White/Black perspective flip
- Interaction modes (`interactive` | `readonly` | `preview`)
- Move input (click-to-move and pointer/drag-and-drop subject to Open Questions)
- Pawn promotion picker
- UX-only highlights (selected square, legal-move dots, capture rings, last move, king in check, optional invalid/rollback flash)
- Optimistic move preview with rollback on parent rejection
- Classic default SVG piece set
- Optional `pieceRenderer` seam with fallback safety and optional role-badge slot
- SCSS styling contract (`rem` units + SCSS variables/mixins, zero hardcoded `px` or raw hex color codes)
- ARIA labels/keyboard navigation/live announcements
- Unit/component/accessibility test matrix

**Out of Scope**
- Clocks, SAN move list, captured pieces tray
- Resign/draw/abort/rematch controls
- Presence/connection banners (`08-ui-game-hud-and-feedback`)
- lobby/auth/invite pages (`07-ui-lobby-and-routing`)
- Supabase/BFF/Realtime calls (`03`–`05`)
- Authoritative move legality/outcome enforcement (`01`, `02`, `04`)
- Pokémon sprite catalog/storage/picker UI (`09`–`11`)
- Premove queuing or audio effects

## Architectural, Styling & Accessibility Constraints

- **Zero Client Authority (Article II.2):** `getLegalMovesFromSquare()`, `isPromotionMove()`, and `applyMove()` from `01-logic-chess-core` are used strictly for UX previews and temporary optimistic rendering. Every move intent is emitted to the parent and MUST revert cleanly if the server/parent rejects it or supplies a differing canonical snapshot.
- **Zero Infrastructure Coupling:** Files under `src/components/chess-board/` MUST NOT import `@supabase/*`, Server Actions, `route.ts` clients, or Realtime helpers.
- **Minimal Client Boundary (Article IV.1):** Keep `'use client'` strictly on interactive board components; place pure coordinate/grid/ARIA-label helper functions in framework-agnostic TypeScript modules decoupled from React for fast unit testing.
- **Styling Discipline (Article VI.4):** Use **`rem` units** and **SCSS variables/mixins** strictly—NO hardcoded `px` values and NO raw hex color literals inside component stylesheets. Maintain a responsive `1:1` aspect ratio across desktop and narrow mobile viewports without horizontal overflow or clipped overlays. Explicitly document how minimal board token defaults reconcile with `07-ui-lobby-and-routing`'s shared `_variables.scss` / `_mixins.scss`.
- **Accessibility Baseline (Article VI.4):** Semantic grid/button structure, descriptive `aria-label` per square (piece color/type, square coordinate, empty/selected/check status), visible high-contrast focus ring (never rely on color alone to distinguish selection, check, or team), full keyboard navigation (arrow keys / Tab + Enter/Space + Escape to cancel), `aria-live="polite"` announcements for selection errors, moves, check, and rollbacks, touch-friendly targets (`touch-action` discipline during drag), and `prefers-reduced-motion` handling for piece transitions and rollback flashes.
- **Phase 2 Piece-Renderer Seam:** The board component MUST contain zero Pokémon names, sprite IDs, or hardcoded Pokémon asset paths. It renders pieces exclusively through an optional `pieceRenderer` prop receiving `{ piece, square, isSelected, isDragging, showRoleBadge }`, defaulting to classic SVG pieces (and falling back to classic SVG if a custom renderer returns `null` or fails to load). `preview` mode lets Phase 2 `/customize` mount the same board with arbitrary positions and no active-turn errors.
- **Dependency Restraint (Article VI.5):** Prefer native HTML/CSS/Pointer Events over third-party drag-and-drop or chessboard packages (`react-chessboard`, `@dnd-kit`, etc.). Any proposed runtime package requires explicit justification in **Calibration & Open Questions** before installation.
- **Strict TypeScript:** `strict: true`, zero `any`, zero silenced TS/lint rules.

## Public Component & Helper Contracts

```ts
// src/components/chess-board/types.ts

export type BoardOrientation = 'w' | 'b'

export type BoardInteractionMode = 'interactive' | 'readonly' | 'preview'

export interface PieceRenderProps {
  readonly piece: Piece
  readonly square: Square
  readonly isSelected: boolean
  readonly isDragging: boolean
  readonly showRoleBadge: boolean
}

export type PieceRenderer = (props: PieceRenderProps) => ReactNode

export interface LastMoveHighlight {
  readonly from: Square
  readonly to: Square
} | null

export interface MoveRejectionNotice {
  readonly id: string
  readonly message: string
  readonly code?: string | null
}

export interface ChessBoardProps {
  /** FEN or snapshot (one canonical input; discriminated prop contract preferred) */
  readonly snapshot?: BoardSnapshot
  readonly fen?: string
  readonly orientation: BoardOrientation
  readonly playerColor: PieceColor | null
  readonly interactionMode: BoardInteractionMode
  readonly isPending?: boolean
  readonly disabledReason?: string | null
  readonly lastMove?: LastMoveHighlight
  readonly rejectionNotice?: MoveRejectionNotice
  readonly showCoordinates?: boolean
  readonly showLegalHints?: boolean
  readonly showRoleBadges?: boolean
  readonly pieceRenderer?: PieceRenderer
  readonly onMoveAttempt?: (move: MoveRequest) => void
  readonly ariaLabel?: string
}

export interface PromotionPickerProps {
  readonly color: PieceColor
  readonly targetSquare: Square
  readonly pieceRenderer: PieceRenderer
  readonly onSelect: (promotion: PromotionPiece) => void
  readonly onCancel: () => void
}

// src/components/chess-board/helpers.ts

export function getOrderedSquares(orientation: BoardOrientation): Square[]

export function getFileLabels(orientation: BoardOrientation): string[]

export function getRankLabels(orientation): BoardOrientation

export function squareToGridCoords(square: Square, orientation: BoardOrientation): { x: number; y: number }

export function formatSquareAriaLabel(cell: Square, flags: { readonly showPiece?: boolean; readonly showColor?: boolean; readonly showStatus?: boolean }): string

export function getNextFocusedSquare(current: Square, direction: 'arrowUp' | 'arrowDown' | 'arrowLeft' | 'arrowRight', orientation: BoardOrientation): Square
```

## Functional Requirements & Edge Cases

- **Perspective & coordinates:** White orientation renders rank `8 → 1` top-to-bottom and file `a → h` left-to-right; Black orientation flips both axes with edge labels tracking the flipped layout.
- **Mode & turn gating:** `readonly` disables input while keeping highlights/check visible; `preview` renders arbitrary boards (e.g., Phase 2 `/customize` showcase) without requiring `playerColor` or emitting moves; `interactive` permits selecting/moving only when `playerColor === status.activeColor`, `!status.isOver`, and no move is currently pending.
- **Click-to-move lifecycle:** Select own piece → highlight legal targets; click legal target → emit `onMoveAttempt` (or open promotion picker if `isPromotionMove` is true); click another own piece → switch selection; click same square / illegal square / `Escape` → clear selection cleanly.
- **Pointer / drag-and-drop lifecycle (if enabled in Open Questions):** Clean click-vs-drag distance threshold, pointer capture + drag ghost, snap-back on illegal or off-board drop, `touch-action: none` on draggable pieces/board while dragging so mobile viewports do not scroll mid-move, and clean cancellation on `pointercancel` / blur.
- **Pawn promotion flow:** Detect via `isPromotionMove()` from `01-logic-chess-core`; open accessible picker displaying `q`, `r`, `b`, `n` via the active `pieceRenderer` (so Pokémon skins stay consistent everywhere); support keyboard navigation and `Escape` / backdrop cancel without mutating board state; keep positioning clamped inside the board container on both desktop and mobile.
- **Castling, *en passant*, & check:** Clearly differentiate empty legal-target dots from capture rings (including *en passant* square); apply distinct check cue (non-color-only border/pattern/ring) on `kingInCheckSquare`.
- **Optimistic preview & rollback:** Apply temporary preview via `applyMove()` strictly while awaiting parent confirmation; block duplicate submission while pending; on rejection (`rejectionNotice` change) or canonical `snapshot` update disagreeing with the optimistic FEN, revert immediately to the canonical props, trigger a brief reduced-motion-safe rollback feedback cue, and announce the non-leaking reason via `aria-live`.
- **Custom `pieceRenderer` resilience:** Guard against missing/null return or failed custom visual by falling back cleanly to the classic SVG piece so a square is never silently blank.
- **Board state edge cases:** Invalid FEN input passed by parent renders a safe non-leaking fallback message rather than crashing the React tree.

## SCSS Design Token & Visual State Contract

List the semantic token names (zero raw hex values and zero hardcoded `px` literals) and visual states required:

- Light/dark square surfaces, coordinate label color, selected square, legal empty-move dot, legal capture ring, last-move highlight (`from` & `to`), king-in-check cue, high-contrast keyboard focus ring, drag origin dim/lift, optimistic pending state, rollback flash, disabled/readonly tone, promotion picker overlay/surface/backdrop, and corner role-badge slot.
- Explicit rule on SVG scaling (`viewBox` + `rem` / `%` sizing) and responsive breakpoints via SCSS mixins.

## Acceptance Criteria

- **AC-1:** Strict TypeScript compilation with zero `any`, zero suppressions, zero forbidden imports (React, Next.js, Supabase, BFF, Realtime).
- **AC-2:** Zero Supabase/BFF/Realtime imports in `src/components/chess-board/`.
- **AC-3:** Zero Pokémon identifiers or assets in `06-ui-board-and-controls` (no sprite/Pokémon references in styles, types, or JSX).
- **AC-4:** SCSS check confirming zero raw hex colors and zero hardcoded `px` literals throughout component stylesheets.
- **AC-5:** Responsive `1:1` board layout verified across desktop and mobile viewports with unclipped promotion picker.
- **AC-6:** Full keyboard-only move execution, `Escape` cancellation, descriptive square `aria-label`s, and `aria-live` announcements for selection/move/check/rollback.
- **AC-7:** `pieceRenderer` defaults to classic SVGs and accepts a mocked custom renderer with zero board edits (and falls back cleanly when returning `null`).
- **AC-8:** `preview` mode works independently for Phase 2 `/customize` without active-turn errors.
- **AC-9:** Optimistic move previews lock duplicates and roll back cleanly on rejection with canonical FEN reconciliation.
- **AC-10:** Unit/component/accessibility tests pass against mocked fixtures; diff scoped exclusively to `06-ui-board-and-controls`.

## Unit, Component & Accessibility Test Matrix

| Test Category | Required Scenarios |
|---|---|
| **Coordinate/label ordering** | Keyboard arrow navigation for both White and Black orientations; file/rank labels correct per orientation |
| **Interactive turn/color guards** | `interactive` mode permits moves only when `playerColor === activeColor`, `!isOver`, `!isPending` |
| **Click-to-move** | Select own piece → legal dots → click target → `onMoveAttempt` emitted → clear selection; click same/illegal/Escape → clear selection |
| **Drag-and-drop** (if enabled) | Click-vs-drag threshold, valid drop snap-back, illegal off-board drop, `pointercancel` cleanup, `touch-action: none` discipline |
| **Promotion picker** | Open picker, select all 4 pieces (q/r/b/n), Escape cancel, clamping inside board, custom `pieceRenderer` integration |
| **Optimistic preview** | Render preview on `onMoveAttempt` lock duplicate, roll back on `rejectionNotice`/canonical FEN update, ARIA live announcement |
| **Readonly/preview modes** | Block move emission; `preview` renders arbitrary FEN without active-turn errors |
| **Custom pieceRenderer** | Injection + `null` fallback to classic SVG + `showRoleBadges` pass-through |
| **Invalid FEN** | Safe non-leaking fallback message; no React tree crash |
| **Keyboard-only focus ring** | Verification across desktop/mobile viewports |
| **aria-label accuracy** | Square piece/color/status labels; `aria-live` check/move/rejection announcements |
| **Reduced-motion check** | Animation disabled under `prefers-reduced-motion` media query |
| **SCSS lint/grep** | Zero raw hex codes, zero hardcoded `px` literals |

## Calibration & Open Questions (Requires Human Sign-Off Before `approved`)

1. [resolved] Input modes → **Ship click-to-move + drag-and-drop (native Pointer Events) together in Phase 1**: Consistent with modern chess UI expectations and Constitution Article VI.5 preference for native over third-party DnD libraries.

2. [resolved] Zero-dependency DnD & board → **Confirm native HTML/CSS/Pointer Events instead of adding react-chessboard, @dnd-kit, or similar runtime libraries**: Constitution Article VI.5 explicitly prefers native over third-party packages.

3. [resolved] Classic SVG piece assets → **Cburnett-derived Wikimedia SVGs with proper attribution/license file**: Consistent with open source licensing practices for chess projects.

4. [resolved] Coordinate placement → **Inside corner squares (a-h on rank 1 / 1-8 on file a, flipping with orientation) and always shown**: Standard chessboard design; always shown is more user-friendly than toggleable.

5. [resolved] Promotion picker UX → **Always open the picker (aligning with MISSING_PROMOTION in 01-logic-chess-core); clicking outside cancels cleanly; no auto-queen shortcut in Phase 1**: Consistent with the "hard error" approach for missing promotion in the domain module.

6. [resolved] Piece transition animation → **Include subtle CSS transform slide transitions (automatically disabled under prefers-reduced-motion)**: Provides better UX while respecting accessibility requirements.

7. [resolved] Optimistic moves default → **Enable optimistic preview on move attempt (rolling back on server conflict/rejection)**: Standard approach for good UX in chess apps; wait-for-server-confirmation creates poor user experience.

8. [resolved] Shared SCSS token sequencing → **Define minimal board tokens locally inside 06-ui-board-and-controls and migrate/alias into 07-ui-lobby-and-routing's shared _variables.scss / _mixins.scss once drafted; introduce starter shared SCSS token partial directly in 06**: Modular approach; starter tokens in 06 for immediate consistency.

9. [resolved] Component & accessibility test tooling → **Confirm Vitest + React Testing Library (plus axe-core / vitest-xe if approved) and Playwright for responsive desktop/mobile viewport and drag checks**: Standard testing stack for React projects; axe-core for automated accessibility testing.

10. [resolved] Carry-over from 01-logic-chess-core → **All items resolved**: {from, to, promotion?} vs. UCI string = {from, to, promotion?} per spec 1 user confirmation; auto-promotion error behavior = MISSING_PROMOTION error (hard authority per spec 1); automatic vs. claimable repetition/50-move draws = automatic (bare minimum per spec 1 user "bare minimum" resolution).

---