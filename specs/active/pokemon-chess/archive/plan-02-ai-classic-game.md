---
slug: pokemon-chess
plan-id: plan-02
status: approved
covers: [AC-15, AC-16]
supports: [AC-1, AC-14, AC-24]
depends-on: plan-01
created: 2026-12-28
updated: 2026-12-28
---

# Plan 02: AI Setup, Classic Board, and Versus-AI Gameplay

## Scope & Boundaries
- **Delivers:** The home setup flow for versus-AI (Easy/Medium/Hard, no join code), the in-browser AI move provider, the one-shot game handoff, and the classic chess board with promotion picker, status, and result lock.
- **Out of scope for this plan:** Pokemon display and piece-group Pokemon assignments (plan-03), PvP rooms/lobby (plan-04), PvP gameplay (plan-05), clocks/undo/resign/draw offers (spec Non-Goals).
- **Stack / Agent note:** Next.js 16 App Router client components under `nextjs-developer`; AI runs entirely in the browser.

## Calibrated Decisions
- **AI provider (AC-16):** In-house minimax/alpha-beta in the browser using `chess.js` legal moves; Easy = depth 1 with injected randomness, Medium = depth 2, Hard = depth 3 alpha-beta; no Stockfish/WASM/API. RNG and provider are injectable for deterministic tests. All rule logic stays in the plan-01 `ChessGame` adapter.
- **Difficulty & start (AC-15, supports AC-14):** Setup offers Easy, Medium, and Hard; starting versus-AI requires no join code and begins immediately on `/game/ai`.
- **One-shot game setup (no-resume Non-Goal):** Setup is stored in `sessionStorage` and removed when `/game/ai` reads it. A refresh or direct visit with no setup redirects to `/` instead of resuming; AI games are never persisted.
- **Colors (AC-15):** Human is White and moves first; AI is Black and moves automatically.
- **Classic baseline (supports AC-1):** Plan-02 renders only the classic board with no Pokemon option or assignment requirement; plan-03 extends the same setup and board components with the optional Pokemon display and piece-group assignments.
- **Tooling:** `npm run test:unit -- <path>` runs the targeted Vitest file; no new dependencies are added in this plan.

## Grounded Context & Reuse
- **Inspected files:** `constitution.md`, `specs/active/pokemon-chess/spec.md`, `specs/active/pokemon-chess/plan-01-foundation-rules.md`; no app code exists on disk at planning time.
- **Reused helpers/patterns:** Planned (not yet on disk) plan-01 artifacts `src/lib/chess/chess-game.ts`, `src/lib/chess/types.ts`, the Vitest harness, and `chess.js@1.4.0`; all other files are new.
- **Assumptions (if any):** Commands and plan-01 files are `UNVERIFIED` on disk until plan-01 is implemented. Files marked `[UNCHANGED from plan-01]` assume plan-01's listed paths/exports were delivered as planned.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C["constitution.md (verified)"] -. governs .-> S["specs/active/pokemon-chess/spec.md (verified)"]
  S -. "no implementation" .-> E["No app, manifest, tests, or code (verified)"]
```
Only docs and draft plans exist on disk; the plan-01 baseline is planned, not yet verified.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  PAGE["src/app/page.tsx [MOD T-02]"] --> SETUP["src/components/setup/GameSetup.tsx [NEW T-02]"]
  SETUP --> CFG["src/lib/game/ai-setup.ts [NEW T-02]"]
  AIPAGE["src/app/game/ai/page.tsx [NEW T-05]"] --> AIGAME["src/components/game/AiGame.tsx [NEW T-05]"]
  AIGAME --> CFG
  AIGAME --> HOOK["src/lib/game/use-ai-game.ts [NEW T-03]"]
  AIGAME --> BOARD["ChessBoard.tsx + PromotionPicker.tsx [NEW T-04]"]
  AIGAME --> STATUS["src/components/game/GameStatus.tsx [NEW T-04]"]
  HOOK --> AI["src/lib/ai/ai-provider.ts [NEW T-01]"]
  HOOK --> RULES["src/lib/chess/chess-game.ts [UNCHANGED from plan-01]"]
  AI --> LIB["chess.js@1.4.0 [UNCHANGED from plan-01]"]
```
Setup hands one-shot config to `/game/ai`; `AiGame` composes the hook, board, and status; the hook uses the plan-01 rules adapter and a separate AI provider.

### Data Flow — Current
```mermaid
flowchart TD
  N["No existing flow (new capability; verified docs only)"] --> X["No runtime behavior"]
```
No existing flow (new capability).

### Data Flow — Proposed
```mermaid
flowchart TD
  A["Home setup: difficulty Easy/Medium/Hard [T-02]"] --> B["Store one-shot ai-setup in sessionStorage + navigate /game/ai"]
  B --> C{"Read + delete ai-setup on mount [T-05]"}
  C -->|"missing (refresh/direct)"| R["Redirect to / (no game) [T-05]"]
  C -->|valid| D["useAiGame starts ChessGame: human White to move [T-03]"]
  D --> E["ChessBoard select + destination [T-04]"]
  E -->|"promotion needed"| P["PromotionPicker -> emit promotion move [T-04]"]
  E -->|"normal move"| F["game.move('w', input)"]
  P --> F
  F -->|"rejected"| E2["Show error; board unchanged [T-03]"]
  F -->|accepted| G["Snapshot updated; turn = Black"]
  G --> H["AI chooses legal move automatically [T-01/T-03]"]
  H --> I["game.move('b', move); turn returns to White"]
  I --> J["GameStatus shows turn/check/result; board locked when ended [T-04]"]
```
Human moves apply to White only; the effect-driven AI provider answers automatically as Black and returns the turn, while ended games render a locked board with the result.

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
Plan-02 depends on plan-01; its setup and board components are extended by plans 03-05.

## Blast Radius & Risks
- **Files touched:** 2 prior-plan files modified (`src/app/page.tsx`, `src/app/page.test.tsx`), 14 new files created; no other module touched.
- **Call sites / contracts impacted:** `GameSetup`, `ChessBoard`, and `useAiGame` are reused/extended by plans 03-05; keep props (`viewerColor`, `onMove`, snapshot types) stable.
- **Risks / approvals needed:** Hard-depth search must stay responsive; cap at depth 3 with alpha-beta and measure in unit tests. No new packages, schemas, secrets, or migrations.

## Dependencies
- **Depends on:** `plan-01` — must finish before this plan starts

## Tasks (Implementation Slices)

### T-01: AI move provider
- **Status:** pending
- **Covers:** AC-16
- **Files:** `src/lib/ai/ai-provider.ts` (new), `src/lib/ai/__tests__/ai-provider.test.ts` (new)
- **Change:** Failing tests first for `Difficulty = 'easy' | 'medium' | 'hard'` and `chooseAiMove(snapshot, difficulty, rng?)` returning a legal `MoveInput` for the side to move without mutating the input snapshot. Easy searches depth 1 with injectable randomness, Medium depth 2, Hard depth 3 alpha-beta with material plus simple piece-square scoring; find a mate-in-one when within depth. Keep all AI code under `src/lib/ai`; `src/lib/chess` must not import it.
- **Verify:** `npm run test:unit -- src/lib/ai/__tests__/ai-provider.test.ts` -> all tests pass.

### T-02: Home setup for versus-AI
- **Status:** in-progress
- **Covers:** AC-15
- **Files:** `src/components/setup/GameSetup.tsx` (new), `src/lib/game/ai-setup.ts` (new), `src/app/page.tsx` (modify), `src/app/page.test.tsx` (modify), `src/components/setup/__tests__/GameSetup.test.tsx` (new)
- **Change:** Failing RTL tests first for a home setup with Easy/Medium/Hard difficulty choices, a Start versus-AI action, and no join-code input. On start, write one-shot setup (`{ difficulty }`) to `sessionStorage` and navigate to `/game/ai`. Render classic chess only (no Pokemon choice or piece-group assignment yet, supporting AC-1's default). Use accessible roles/labels and keyboard-operable controls.
- **Verify:** `npm run test:unit -- src/components/setup/__tests__/GameSetup.test.tsx` -> all tests pass.

### T-03: AI game state hook
- **Status:** in-progress
- **Files:** `src/lib/game/use-ai-game.ts` (new), `src/lib/game/__tests__/use-ai-game.test.ts` (new)
- **Covers:** AC-15, AC-16
- **Change:** Failing hook tests first for `useAiGame({ difficulty, provider? })`: starts a `ChessGame` from the standard initial position with human White to move first; `submitHumanMove(input)` applies a White move (promotion input respected) and rejects moves when it is not White's turn or the game has ended with state unchanged. When the snapshot shows Black to move and the game is ongoing, an effect invokes the AI provider and applies its Black move automatically exactly once (guard StrictMode double-invocation) and returns the turn to White. Inject the provider in tests.
- **Verify:** `npm run test:unit -- src/lib/game/__tests__/use-ai-game.test.ts` -> all tests pass.

### T-04: Classic board, promotion picker, and status UI
- **Status:** done
- **Covers:** AC-15, AC-16
- **Files:** `src/components/chess/ChessBoard.tsx` (new), `src/components/chess/PromotionPicker.tsx` (new), `src/components/game/GameStatus.tsx` (new), `src/components/chess/__tests__/ChessBoard.test.tsx` (new)
- **Change:** Failing RTL tests first for an accessible 8x8 board (White at bottom) rendering classic piece glyphs from `GameSnapshot` with `viewerColor` and optional `onMove`. Clicking a movable own piece selects it; clicking a destination emits the move; own-turn/opponent-piece/out-of-turn selection never emits. A pawn reaching the last rank opens PromotionPicker (Queen/Rook/Bishop/Knight) and emits only after a choice. When the game has ended, selection is disabled and GameStatus shows winner/draw; otherwise it shows side to move and check. Keep piece rendering isolated so plan-03 can add a Pokemon renderer and plans 04-05 can reuse the board.
- **Verify:** `npm run test:unit -- src/components/chess/__tests__/ChessBoard.test.tsx` -> all tests pass.

### T-05: AI game page integration
- **Status:** pending
- **Covers:** AC-15, AC-16
- **Files:** `src/app/game/ai/page.tsx` (new), `src/components/game/AiGame.tsx` (new), `src/components/game/__tests__/AiGame.test.tsx` (new)
- **Change:** Failing tests first for `AiGame`: on mount read and immediately remove the one-shot AI setup; if missing (refresh or direct visit) redirect to `/` without starting a game. With valid setup, start immediately (no join code, human White first, AI Black), wire `useAiGame`, ChessBoard, and GameStatus, and auto-apply AI moves. No display/difficulty controls exist inside the game. `src/app/game/ai/page.tsx` renders `<AiGame />`.
- **Verify:** `npm run test:unit -- src/components/game/__tests__/AiGame.test.tsx` -> all tests pass.

## Open Decisions
