---
slug: logic-chess-core
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8]
supports: []
depends-on: none
created: 2026-12-30
updated: 2026-12-30
---

# Plan 01: Implement Logic Chess Core domain module

## Scope & Boundaries
- **Delivers:** A pure TypeScript chess rules module under `src/domain/chess/` that wraps `chess.js` as the authoritative engine for move legality, terminal state detection, and PGN serialization, with no React/Next.js/Supabase imports. The module provides the functions and types declared in `01-logic-chess-core.md` and satisfies all `AC-*` acceptance criteria.
- **Out of scope for this plan:** Client‑side countdown intervals, UI rendering, database schemas, Postgres RPCs, RLS policies, auth, API handlers, Realtime broadcasts, sprite IDs, Pokémon names, image URLs, clocks, increments, flag‑fall detection, resignation, draw offers, aborts, custom rule re‑implementation beyond `chess.js` delegation, any `any` types, unsafe assertions, or silenced lint/TS rules.
- **Stack / Agent note:** Single‑stack TypeScript domain; no cross‑stack boundaries. Specialist agent: `manual` (as per constitution).

## Calibrated Decisions
- **Test framework:** Vitest (ES‑module, zero‑config TypeScript support, vitest‑axe for a11y).
- **Error‑reporting style:** Pure return‑based `DomainResult<T>`; no `throw` anywhere in the domain module. Internal helpers may use limited `try / catch` only around `chess.js` API calls that may throw on corrupt input.
- **Module layout:** Single barrel file `src/domain/chess/index.ts` re‑exporting all public types (`Piece`, `BoardSnapshot`, `LegalMoveOption`, …) and functional APIs (`createInitialSnapshot`, `inspectBoard`, `getLegalMovesFromSquare`, `applyMove`, `applySanMove`, `replayMovesToPgn`).
- **`chess.js` version:** Pin to `0.15.0` (stable, immutable API) as preferred by constitution’s Dependencies guardrail.
- **Type exports:** Public re‑exports of domain types from the barrel are required so consumers can type‑safely use return values.

## Grounded Context & Reuse
- **Inspected files:** No existing domain code in this repository (greenfield). Constitution guardrails inspected: Dependencies, Architecture & restraint, Security & privacy, Code style.
- **Reused helpers/patterns:** None (new module). Any future reuse will follow the same pure‑TypeScript, `DomainResult<T>` pattern.
- **Assumptions:** `chess.js` v0.15.0 API is available via `npm install chess@0.15.0`. No other external dependencies will be added.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  %% No existing domain module; only constitutive files reference the upcoming module.
  C[chess@0.15.0] -->|import| D[src/domain/chess/]
```
<plain-text-summary: The only new dependency is `chess@0.15.0`; all other project files are unchanged.>

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  A[Application code (06, 08, etc.)] -->|import| B[src/domain/chess/index.ts - NEW]
  B -->|uses| C[chess@0.15.0 - NEW]
  style B fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
  style C fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
```
<plain-text-summary: The new barrel imports `chess` and re‑exports functions/types consumed by `06‑ui‑board‑and‑controls` and `08‑ui‑game‑hud‑and‑feedback`.>

### Data Flow — Current
```mermaid
flowchart TD
  %% No existing data flow for this capability; this plan creates the foundational module.
```
<plain-text-summary: No existing flow; this plan creates the foundational module.>

### Data Flow — Proposed
```mermaid
flowchart TD
  I[Input: FEN string or MoveRequest] --> V[validateFEN / inspectBoard - AC‑4]
  V -->|DomainResult<T>| P[processMove / applyMove - AC‑5]
  P -->|DomainResult<T>| O[output: snapshot, PGN, legal moves - AC‑1, AC‑2, AC‑3, AC‑6, AC‑7, AC‑8]
  O -->|DomainResult<T>| C[Consumers: 06 board, 08 HUD, server BFF - AC‑1..AC‑8]
```
<plain-text-summary: Entry → FEN validation → move processing → typed output consumed by board/HUD/components. Errors propagate as `DomainResult` without throws.>

## Blast Radius & Risks
- **Files touched:** `src/domain/chess/index.ts` (new), `package.json` (add `chess@0.15.0`), `vitest.config.ts` (if not already present), test file `src/domain/chess/__tests__/index.test.ts` (new).
- **Call sites / contracts impacted:** `06‑ui‑board‑and‑controls` and `08‑ui‑game‑hud‑and‑feedback` will import from this barrel; no existing callers depend on it yet.
- **Risks / approvals needed:** Pinning `chess@0.15.0` version; ensuring `DomainResult<T>` pure pattern holds; TypeScript strict compilation with zero `any`.

## Dependencies
- **Depends on:** `none` (first plan in spec).

## Tasks (Implementation Slices)

### T-01: Scaffold project structure and install `chess@0.15.0`
- **Status:** pending
- **Covers:** AC‑1 (compile under strict TS), AC‑2 (no throws)
- **Files:** `src/domain/chess/index.ts` (new), `package.json` (modify), `vitest.config.ts` (ensure exists)
- **Change:** Add `chess@0.15.0` to `dependencies` in `package.json`; create directory `src/domain/chess/`; verify `npm install` succeeds.
- **Verify:** `npm ls chess` -> version `0.15.0`; `npx tsc --noEmit` in the project root passes with zero `any`.

### T-02: Implement domain types and barrel file `src/domain/chess/index.ts`
- **Status:** pending
- **Covers:** AC‑1 (type export), AC‑2 (no throws, DomainResult usage)
- **Files:** `src/domain/chess/index.ts` (modify/create)
- **Change:** Write the single barrel file that imports `chess`, defines and re‑exports `Piece`, `BoardCell`, `MoveRequest`, `LegalMoveOption`, `BoardStatus`, `AppliedMove`, `BoardSnapshot`, `DomainResult`, `ChessDomainError`, and the six functions (`createInitialSnapshot`, `inspectBoard`, `getLegalMovesFromSquare`, `applyMove`, `applySanMove`, `replayMovesToPgn`). All functions return `DomainResult<T>` without throwing.
- **Verify:** `npx tsc --noEmit` passes; `import { createInitialSnapshot } from './src/domain/chess'` works in a quick Node test.

### T-03: Implement `createInitialSnapshot()` and `inspectBoard(fen)`
- **Status:** pending
- **Covers:** AC‑4 (FEN validation), AC‑1 (compile), AC‑2 (DomainResult)
- **Files:** `src/domain/chess/index.ts` (modify)
- **Change:** Implement `createInitialSnapshot()` returning canonical starting position with 8×8 grid ordered rank 8→rank 1, file a→h. Implement `inspectBoard(fen)` validating FEN and returning `DomainResult<BoardSnapshot>` with typed board state, rejecting malformed, truncated, wrong‑piece‑count, missing‑king, or invalid en passant square FEN strings with `INVALID_FEN`.
- **Verify:** `npx vitest run --reporter=verbose` for T‑03 tests passes; `inspectBoard('invalid')` returns `{ ok: false, error: ChessDomainError }` with code `INVALID_FEN`.

### T-04: Implement `getLegalMovesFromSquare(fen, square)`
- **Status:** pending
- **Covers:** AC‑3 (kingInCheckSquare accuracy indirectly), AC‑5 (error classification order)
- **Files:** `src/domain/chess/index.ts` (modify)
- **Change:** Implement `getLegalMovesFromSquare(fen, square)` returning legal moves from a given square with `LegalMoveOption` details. Handle edge cases: empty origin, wrong turn, pinned piece, moving into check, blocked path, invalid castling, expired en passant.
- **Verify:** Unit test asserts legal moves for starting position pawn on `e2` → `[{from:'e2',to:'e3'},{from:'e2',to:'e4'}]`; illegal square returns `DomainResult` with appropriate error code.

### T-05: Implement `applyMove(fen, move)` and `applySanMove(fen, san)`
- **Status:** pending
- **Covers:** AC‑5 (error classification order), AC‑6 (terminal state detection), AC‑7 (PGN replay error index)
- **Files:** `src/domain/chess/index.ts` (modify)
- **Change:** Implement `applyMove(fen, move)` executing a move request returning `{move, snapshot}` with full error classification per the order: INVALID_FEN → INVALID_SQUARE/INVALID_MOVE_FORMAT → GAME_ALREADY_OVER → NO_PIECE_AT_ORIGIN → WRONG_TURN → MISSING_PROMOTION → UNEXPECTED_PROMOTION → ILLEGAL_MOVE → INVALID_MOVE_HISTORY. Implement `applySanMove(fen, san)` with same result type.
- **Verify:** Tests confirm `applyMove` with omitted promotion returns `MISSING_PROMOTION`; `applyMove` on already‑over game returns `GAME_ALREADY_OVER`; `applySanMove` correctly maps SAN strings.

### T-06: Implement `replayMovesToPgn(moves, options?)`
- **Status:** pending
- **Covers:** AC‑7 (PGN deterministic output, INVALID_MOVE_HISTORY), AC‑8 (promotion handling)
- **Files:** `src/domain/chess/index.ts` (modify)
- **Change:** Implement `replayMovesToPgn(moves, options?)` replaying a move list to deterministic PGN output. Return `INVALID_MOVE_HISTORY` identifying the zero‑based move index when any illegal entry exists. Handle pawn promotion returns `MISSING_PROMOTION` when promotion piece omitted; `UNEXPECTED_PROMOTION` when promotion token carried on non‑promotion move.
- **Verify:** PGN output for standard start‑position move e4 e5 Nf3 is deterministic; illegal move at index 2 yields `{ ok: false, error: ChessDomainError }` with code `INVALID_MOVE_HISTORY` and index `2`.

### T-07: Write unit test suite covering all `AC-*` criteria
- **Status:** pending
- **Covers:** All `AC‑1` through `AC‑8` exercise exercised through test runner.
- **Files:** `src/domain/chess/__tests__/index.test.ts` (new)
- **Change:** Using Vitest, write tests for each function, covering happy path, edge cases, and error classifications. Ensure no `any`, no framework imports, and that each `AC‑*` has at least one assert. Use `DomainResult` pattern in test expectations.
- **Verify:** `npx vitest run --reporter=verbose` passes 100% of tests; `npx tsc --noEmit` passes.

### T-08: Final TypeScript strict check and documentation
- **Status:** pending
- **Covers:** AC‑1 (zero `any`, zero suppressions)
- **Files:** `src/domain/chess/index.ts` (final review), `package.json` (scripts)
- **Change:** Run `npx tsc --noEmit` and `npx vitest run`; update `package.json` scripts if needed (`"typecheck": "tsc --noEmit"`, `"test": "vitest run"`). Add a brief JSDoc comment block at top of `index.ts` summarising the module’s purpose and contracts.
- **Verify:** Both commands exit 0; no `any` errors; test suite passes.

## Open Decisions
- <None — all calibration questions resolved.>