---
slug: pokemon-chess
plan-id: plan-01
status: approved
covers: [AC-17, AC-18, AC-19, AC-20, AC-21, AC-22, AC-23]
supports: [AC-24]
depends-on: none
created: 2026-12-28
updated: 2026-12-28
---

# Plan 01: Foundation and Standard Chess Rules Core

## Scope & Boundaries
- **Delivers:** A Next.js 16 App Router scaffold with the approved toolchain plus the mode-agnostic chess rules core (wrapping `chess.js` 1.4.0), TDD-tested for legal moves, check safety, turn ownership, checkmate, all specified draws, castling, en passant, and promotion.
- **Out of scope for this plan:** Screens beyond a scaffold smoke test, AI opponent (plan-02), Pokemon display (plan-03), PvP rooms/lobby (plan-04), and PvP gameplay (plan-05).
- **Stack / Agent note:** Next.js 16.5.3 App Router + TypeScript + Tailwind 4.3.5, npm; all work routed to `nextjs-developer`. Scripts/commands below are new and become available in T-01.

## Calibrated Decisions
- **Toolchain (all ACs):** npm 11.21.3 (preinstalled; pnpm absent); Next.js 16.5.3 App Router + TypeScript + Tailwind CSS 4.3.5 + ESLint via `create-next-app@16.5.3`; Vitest 5.1.2 + `@testing-library/react` 16.3.3 + `@testing-library/jest-dom` 8.0.0 + `@testing-library/user-event` 14.6.15 + jsdom 31.3.0 for unit/component TDD; `@playwright/test` 1.66.1 installed for plans 04-05. Registry versions checked 2026-12-28.
- **Rules engine (AC-17..AC-23):** `chess.js@1.4.0` is approved and hidden behind a local rules adapter. No AI, network, UI, or mode-specific logic lives in `src/lib/chess`.
- **Mode-agnostic boundary (constitution):** AI mode (plans 02/03) and online PvP (plans 04/05) consume the same adapter; no provider re-implements chess rules.
- **Vercel deployment target:** Nothing in plan-01 depends on a server runtime; AI runs in the browser (plan-02), PvP uses Supabase (plans 04/05).
- **Verification commands:** `npm run test:unit -- <path>` runs one Vitest file with failing-test-first TDD; `npm run typecheck` runs `tsc --noEmit`.

## Grounded Context & Reuse
- **Inspected files:** `constitution.md`, `specs/active/pokemon-chess/spec.md`; filesystem scan confirms no `package.json`, app code, tests, configs, or `AGENTS.md` exist yet.
- **Reused helpers/patterns:** None exist on disk (empty app); documentation files remain untouched.
- **Assumptions (if any):** All app paths/scripts are new and do not exist until the listed task runs. `chess.js` 1.4.0 API names (`isCheckmate`, `isStalemate`, `isThreefoldRepetition`, `isDrawByFiftyMoves`, `isInsufficientMaterial`) were checked against the published type definitions on 2026-12-28.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C["constitution.md (verified)"] -. governs .-> S["specs/active/pokemon-chess/spec.md (verified)"]
  S -. "no implementation" .-> E["No app, manifest, tests, or code (verified)"]
```
Only the constitution, active spec, and draft plans exist; there is no application dependency graph yet.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  APP["src/app/page.tsx [NEW T-01]"] --> CHESS["src/lib/chess/chess-game.ts [NEW T-02..T-04]"]
  CHESS --> TYPES["src/lib/chess/types.ts [NEW T-02]"]
  CHESS --> LIB["chess.js@1.4.0 [NEW T-02]"]
  TESTS["src/lib/chess/__tests__/*.test.ts [NEW T-02..T-04]"] --> CHESS
  CFG["vitest.config.ts + package.json [NEW T-01]"] -. runs .-> TESTS
  FUT["Future AI / PvP drivers [plans 02-05]"] -. imports only .-> CHESS
```
`page.tsx` and future drivers depend on the rules adapter; the adapter depends only on `types.ts` and `chess.js` (no reverse dependency).

### Data Flow — Current
```mermaid
flowchart TD
  N["No existing flow (new capability; verified docs only)"] --> X["No runtime behavior"]
```
No existing flow (new capability).

### Data Flow — Proposed
```mermaid
flowchart TD
  IN["MoveInput + player Color"] --> GUARD{"ChessGame.move guards [T-02]"}
  GUARD -->|"game over"| E1["error: game-over (supports AC-24)"]
  GUARD -->|"wrong turn / opponent piece"| E2["error: not-your-turn / opponent-piece (AC-17)"]
  GUARD -->|"illegal or self-check"| E3["error: illegal-move (AC-18)"]
  GUARD -->|"promotion missing/invalid"| E4["error: promotion-required (AC-23)"]
  GUARD -->|valid| MOVE["chess.js move + replay adapter [T-02..T-04]"]
  MOVE --> SNAP["GameSnapshot: board, turn, check, status, result, lastMove"]
  SNAP --> END{"Ending check [T-03]"}
  END -->|"checkmate"| WIN["winner (AC-19)"]
  END -->|"stalemate / threefold / fifty-move / insufficient material"| DRAW["draw (AC-20)"]
  END -->|"ongoing"| NEXT["next-turn snapshot"]
```
A move is guarded for mode-agnostic ownership/rules errors, applied through `chess.js`, then mapped to a snapshot whose ending status drives win/draw outcomes.

### Cross-Plan Dependencies
```mermaid
flowchart LR
  P1["plan-01 foundation + rules - covers AC-17..AC-23 - supports AC-24 - T-01..T-04"] --> P2["plan-02 AI game - covers AC-15, AC-16 - supports AC-1, AC-14, AC-24 - T-01..T-05"]
  P2 --> P3["plan-03 catalog + display - covers AC-2, AC-3, AC-5, AC-14 - supports AC-1, AC-4, AC-24, AC-25, AC-26 - T-01..T-07"]
  P3 --> P4["plan-04 PvP rooms + lobby - covers AC-1, AC-4, AC-6, AC-7, AC-9..AC-12, AC-25, AC-26 - supports AC-2, AC-3, AC-5, AC-14, AC-24 - T-01..T-07"]
  P4 --> P5["plan-05 PvP gameplay + E2E - covers AC-8, AC-13, AC-24 - supports AC-2, AC-3, AC-5, AC-14, AC-17..AC-23 - T-01..T-05"]
  P1 -. "shared rules adapter" .-> P5
  P3 -. "display + assignments" .-> P5
```
Plans execute in order 01 → 02 → 03 → 04 → 05; the rules core from plan-01 is reused directly by PvP gameplay in plan-05.

## Blast Radius & Risks
- **Files touched:** 0 existing code files (none exist); ~17 new scaffold/core/test files created.
- **Call sites / contracts impacted:** New `ChessGame` contract becomes the shared rules boundary for plans 02-05; changing error codes later ripples downstream.
- **Risks / approvals needed:** Packages were explicitly approved during calibration. Installs and scaffold mutate the workspace only; no DB, auth, secrets, or migrations in this plan. Keep `constitution.md` and `specs/` intact when scaffolding at repo root.

## Dependencies
- **Depends on:** `none`

## Tasks (Implementation Slices)

### T-01: Scaffold Next.js app and test harness
- **Status:** done
### T-02: Rules adapter - legal moves, turn ownership, check safety
- **Status:** done
- **Covers:** AC-17, AC-18, AC-19, AC-20, AC-21, AC-22, AC-23
- **Files:** `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs` (new); `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css` (new); `vitest.config.ts`, `src/test/setup.ts`, `src/app/page.test.tsx` (new)
- **Change:** Scaffold Next.js 16.5.3 App Router + TypeScript + Tailwind 4.3.5 + ESLint at the repo root without altering `constitution.md` or `specs/`. Install the approved test packages (`vitest@5.1.2`, `@vitejs/plugin-react@6.4.0`, `jsdom@31.3.0`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@8.0.0`, `@testing-library/user-event@14.6.15`, `@playwright/test@1.66.1`). Define npm scripts `test:unit` (`vitest run`), `typecheck` (`tsc --noEmit`), and `lint` (`eslint .`). Configure Vitest with jsdom, `@/*` alias to `src/*`, and jest-dom setup. Replace the template home with a minimal accessible chess placeholder heading and write its RTL smoke test first.
- **Verify:** `npm run test:unit -- src/app/page.test.tsx` -> Vitest exits 0 and the smoke test passes.

### T-02: Rules adapter - legal moves, turn ownership, check safety
- **Status:** pending
- **Covers:** AC-17, AC-18
- **Files:** `src/lib/chess/types.ts` (new), `src/lib/chess/chess-game.ts` (new), `src/lib/chess/__tests__/chess-game.test.ts` (new); `package.json`, `package-lock.json` (modify: add `chess.js@1.4.0`)
- **Change:** Failing tests first for a mode-agnostic `ChessGame` wrapper around `chess.js` exposing local types (`Color`, `MoveInput`, `GameSnapshot`, `MoveOutcome`, `GameStatus`, `MoveErrorCode`) plus an initial-game factory and a `ChessGame.fromMoves(moves)` replay factory (for persisted online games later). `move(player, input)` must reject out-of-turn attempts, opponent-piece moves, illegal moves, and moves leaving the mover's own king in check with deterministic errors and an unchanged snapshot. Keep `src/lib/chess` free of UI, AI, and network imports.
- **Verify:** `npm run test:unit -- src/lib/chess/__tests__/chess-game.test.ts` -> all tests pass.

### T-03: Endings - checkmate, draws, and game-over lock
- **Status:** pending
- **Covers:** AC-19, AC-20
- **Files:** `src/lib/chess/chess-game.ts` (modify), `src/lib/chess/types.ts` (modify), `src/lib/chess/__tests__/chess-endings.test.ts` (new)
- **Change:** Failing tests first for checkmate winner, stalemate, threefold repetition, fifty-move rule, insufficient material, and in-check exposure in the snapshot. Map each ending into `status`, `winner`, and `drawReason`; once ended, every `move()` returns `game-over` with the final snapshot unchanged. Ensure replay-from-moves preserves repetition history.
- **Verify:** `npm run test:unit -- src/lib/chess/__tests__/chess-endings.test.ts` -> all tests pass.

### T-04: Special moves - castling, en passant, promotion
- **Status:** pending
- **Covers:** AC-21, AC-22, AC-23
- **Files:** `src/lib/chess/chess-game.ts` (modify), `src/lib/chess/types.ts` (modify), `src/lib/chess/__tests__/chess-special-moves.test.ts` (new)
- **Change:** Failing tests first for legal and rejected kingside/queenside castling, en passant available only on the immediately following move, and promotion requiring an explicit Queen/Rook/Bishop/Knight choice (missing or invalid choice returns `promotion-required` with unchanged board; valid choice replaces the pawn on the last rank). No UI logic.
- **Verify:** `npm run test:unit -- src/lib/chess/__tests__/chess-special-moves.test.ts` -> all tests pass.

## Open Decisions
