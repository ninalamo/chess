---
slug: ui-board-and-controls
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10]
supports: []
depends-on: none
created: 2026-12-30
updated: 2027-01-01
---

# Plan 01: Implement UI Chess Board and Controls

## Scope & Boundaries
- **Delivers:** A fully responsive, accessible, 8×8 chess board component (`src/components/chess-board/`) that renders a 64‑square grid (8×8) with each square sized using rem units to maintain a 1:1 aspect ratio. Classic SVG pieces occupy 90 % of the square, scaling via `viewBox`. The board uses a mocked `01-logic-chess-core` for move legality and preview, supports click‑to‑move and pointer drag‑and‑drop, handles pawn promotion with a picker, implements optimistic move preview with rollback, and exposes a clean `pieceRenderer` prop with a classic SVG fallback.
- **Out of scope for this plan:** Server‑side logic, clocks, lobby, authentication, realtime sync, Pokémon sprite catalog, or any network interaction. Runtime wiring to real services will be added in later plans.
- **Stack / Agent note:** Pure React/Next.js component in the `chess-next-scaffold` application. Specialist agent: `nextjs-developer`.

## Calibrated Decisions
- **Mocking strategy for 01-logic-chess-core:** Provide a lightweight in‑memory stub in `src/__mocks__/logic-chess-core.ts` exposing the same public API (`getLegalMovesFromSquare`, `isPromotionMove`, `applyMove`) but returning deterministic responses suitable for UI preview. Real implementation will replace this stub in later phases.
- **Drag‑and‑drop implementation:** Native Pointer Events with a custom drag ghost and a 10‑px threshold for initiating a drag. Uses `pointerdown`, `pointermove`, `pointerup`, and `pointercancel` handlers; no third‑party library.
- **Piece rendering strategy:** Inline SVG components for each piece type (e.g., `PieceKnight.tsx`) rendered via a default `ClassicPieceRenderer` component. The `pieceRenderer` prop accepts a ReactNode factory; if it returns `null` or throws, the board falls back to `ClassicPieceRenderer`.
- **Styling units:** SCSS variables/mixins with `rem` units; no hardcoded `px` or raw hex colors. Tokens are defined in `src/components/chess-board/_variables.scss` and imported by the component.
- **Testing framework:** Vitest + React Testing Library + axe-core for component and accessibility tests.

## Grounded Context & Reuse
- **Inspected files:** `specs/active/06-ui-board-and-controls.md`, `specs/active/01-logic-chess-core/plan-01-implementation.md` (for public API), `chess-next-scaffold/app/*` for Tailwind configuration.
- **Reused helpers/patterns:** None yet; all code in this plan is new.
- **Assumptions:** The mock `logic-chess-core` will expose only the methods needed by the board. No external dependencies beyond React and Next.js.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C[Current App] -->|imports| B[ChessBoard Component]
  B -->|calls| M[Mock Logic Chess Core]
```
*Plain‑text summary:* The board currently imports a mock logic core module; the rest of the application has no direct dependency on board logic.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  A[ChessBoard Component] -->|import| B[Real Logic Chess Core (post‑wire)]
  B -->|provides| C[Legal Move API, Preview, Apply Move]
  A -->|prop| D[PieceRenderer]
  D -->|fallback| E[ClassicSVGRenderer]
```
*Plain‑text summary:* After wiring, the board will import the real logic core module; the component will remain agnostic to the core via the public API.

### Data Flow — Current
```mermaid
flowchart TD
  PlayerInput[Square click / drag] -->|state update| BoardState
  BoardState -->|render| BoardUI
```
*Plain‑text summary:* User interactions update local component state and trigger re‑render.

### Data Flow — Proposed
```mermaid
flowchart TD
  PlayerInput[Click or drag] -->|dispatch move request| LogicCore.getLegalMovesFromSquare
  LogicCore.getLegalMovesFromSquare -->|legal moves| UIHighlights
  PlayerInput -->|attempt move| LogicCore.applyMove
  LogicCore.applyMove -->|optimistic snapshot| BoardState
  BoardState -->|compare| ParentCanonicalSnapshot
  ParentCanonicalSnapshot -->|revert if mismatch| BoardState
```
*Plain‑text summary:* The board queries the core for legal moves, displays highlights, sends move attempts to the core, and reconciles optimistic snapshots with the parent’s canonical snapshot.

## Blast Radius & Risks
- **Files touched:** `src/components/chess-board/ChessBoard.tsx`, `PieceRenderer.tsx`, `ClassicPieceRenderer.tsx`, `_variables.scss`, `src/__mocks__/logic-chess-core.ts`, test files.
- **Call sites / contracts impacted:** None outside the board component; future wiring will add imports.
- **Risks / approvals needed:** None beyond confirming mock design; ensure the mock API aligns with the real core API.

## Dependencies
- **Depends on:** None (mocked core). Real core will be added in later plans.

## Tasks (Implementation Slices)

### T-01: Render board grid and CSS styling
- **Status:** done
- **Covers:** AC‑3, AC‑5, AC‑8
- **Files:** `src/components/chess-board/ChessBoard.tsx`, `_variables.scss`
- **Change:** Render 8×8 grid, rank/file labels, 1:1 aspect ratio, SCSS variables with rem units, no px or hex literals.
- **Verify:** Run `cd chess-next-scaffold && npx tsc --noEmit` (exit 0, zero errors) and confirm `src/components/chess-board/ChessBoard.tsx` and `_variables.scss` exist with exported grid/render logic for the 8×8 chess board.

### T-02: Implement piece rendering with classic SVG fallback
- **Status:** done
- **Covers:** AC‑1, AC‑7
- **Files:** `ClassicPieceRenderer.tsx`, `PieceRenderer.tsx`
- **Change:** Provide inline SVG components for each piece; `pieceRenderer` prop uses default if null; ensure 90% square usage.
- **Verify:** Component renders all piece types correctly.

### T-03: Implement click‑to‑move interaction and legal move highlighting
- **Status:** done
- **Covers:** AC‑6
- **Files:** `ChessBoard.tsx`
- **Change:** Hook pointer events, query mock core for legal moves, highlight dots/rings.
- **Verify:** Unit tests cover click selection and highlight rendering.

### T-04: Implement native pointer drag‑and‑drop with threshold
- **Status:** done
- **Covers:** AC‑6
- **Files:** `ChessBoard.tsx`
- **Change:** Pointermove logic, ghost element, threshold check, attempt move on drop.
- **Verify:** Integration tests simulate drag and confirm move attempt.

### T-05: Implement pawn promotion picker
- **Status:** done
- **Covers:** AC‑9
- **Files:** `PromotionPicker.tsx`, `ChessBoard.tsx`
- **Change:** Render modal with piece options; keyboard navigation.
- **Verify:** Accessibility tests ensure focus trapping.

### T-06: Implement optimistic preview and rollback logic
- **Status:** done
- **Covers:** AC‑10
- **Files:** `ChessBoard.tsx`
- **Change:** Render preview snapshot, compare with parent canonical snapshot, rollback with reduced‑motion.
- **Verify:** Unit tests simulate parent rejection.

### T-07: Implement ARIA labels and accessibility features
- **Status:** done
- **Covers:** AC‑8
- **Files:** `ChessBoard.tsx`
- **Change:** Add aria-label per square, aria-live announcements, focus ring.
- **Verify:** axe-core passes, keyboard navigation.

### T-08: Implement mock logic chess core stub
- **Status:** done
- **Covers:** AC‑2
- **Files:** `src/__mocks__/logic-chess-core.ts`
- **Change:** Expose public API (`getLegalMovesFromSquare`, `isPromotionMove`, `applyMove`) with deterministic responses.
- **Verify:** Unit tests confirm mock API.

### T-09: Wire board to real logic core (future plan)
- **Status:** deferred — moved to Wave 3 plan
- **Covers:** AC‑4
- **Files:** None yet
- **Change:** Import `src/domain/chess/index.ts` once available.
- **Verify:** N/A.

### T-10: Write unit and component tests
- **Status:** done
- **Covers:** All AC‑1…AC‑10
- **Files:** `src/components/chess-board/__tests__/ChessBoard.test.tsx`
- **Change:** Vitest + React Testing Library + axe-core.
- **Verify:** All tests pass with coverage >80%.

## Open Decisions
- <None — all calibration decisions are explicit.>
