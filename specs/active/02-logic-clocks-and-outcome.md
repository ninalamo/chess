---
slug: logic-clocks-and-outcome
status: approved
created: 2026-12-30
updated: 2026-12-30
---

# Logic Clocks and Outcomes

## Goal
Provide a pure TypeScript chess clocks and outcome module under `src/domain/chess/` ( alongside `01-logic-chess-core`) that calculates remaining clock time from persisted server UTC timestamps, adjudicates flag-fall and non-board outcomes, and unifies board status with match status. Used authoritatively on the server and safely reused by the client strictly for display countdowns (never client-side flag adjudication). Zero imports from `react`, `next/*`, `@supabase/*`, Node filesystem/runtime APIs, or browser globals.

## Dependency & Data-Flow Diagram
```mermaid
flowchart TD
    subgraph Server [Server Authority]
        direction TB
        B[BoardStatus from 01-logic-chess-core] --> C[ClockState]
        T[Persisted Server UTC Timestamps] --> C
        A[Player Action / Move] --> C
        C --> D[adjudicateFlagFall]
        C --> E[advanceClockOnMove]
        C --> F[resolveMatchStatus]
    end
    subgraph Client [Client Display Only]
        direction TB
        C --> G[ticking display countdown]
        G -->|read-only| H[UI HUD]
    end
    style Server fill:#e1f5fe,stroke:#0b5394,stroke-width:2px
    style Client fill:#e8f5e9,stroke:#2e7d32,stroke-width:1px
```

## Scope & Non-Goals

**In Scope**
- Time-control schema & validation (base Ms, increment Ms, optional untimed mode)
- Server-timestamp clock state & remaining-time calculation
- Increment application after legal moves
- Flag-fall adjudication
- Non-board terminal outcomes (resignation, mutual draw agreement, abort eligibility, abandonment timeout)
- Draw-offer state transitions
- Unified `MatchStatus` / `MatchOutcome` / `MatchTerminationReason` types
- Typed non-leaking errors via `DomainResult<T>`

**Out of Scope**
- `setInterval`/`requestAnimationFrame` UI timers
- Cron/background scheduling
- Postgres queries/RPCs
- RLS policies
- Realtime broadcast/Presence handlers
- Move legality re-implementation
- Pokémon/sprite metadata

## Architectural Constraints

- **Zero framework/runtime imports:** Files under `src/domain/chess/` MUST NOT import `react`, `next/*`, `@supabase/*`, Node filesystem APIs, or browser globals (`window`, `document`, `localStorage`).
- **Zero auto clock reads:** Zero calls to `Date.now()`, `performance.now()`, `new Date()`, or `Math.random()` inside domain functions—callers **MUST** inject UTC epoch milliseconds (`nowMs: number`).
- **Strict TypeScript:** `strict: true`, no `any`, no suppressed lint/TS errors, pure immutable inputs/outputs.
- **DomainResult<T> for all expected failures:** All expected invalid inputs return `{ ok: false, error }` instead of throwing.
- **Advisory Presence disconnect state is never authoritative input:** Only server-persisted timestamps drive timeouts/abandonment (Constitution Article III.2 & II.5).
- **Immutability:** Every function treats input state as read-only and returns fresh plain objects with no leaked class instances.

## Public Domain Contracts

```ts
// Time control schema
export type TimeControlMode = 'untimed' | 'timed'

export interface TimeControlTimed {
  readonly mode: 'timed'
  readonly baseMs: number    // base time in milliseconds
  readonly incrementMs: number // increment added after each legal move
}

export type TimeControl = TimeControlTimed // discriminated union; presets defined elsewhere

export interface ClockState {
  readonly whiteRemainingMs: number
  readonly blackRemainingMs: number
  readonly turnStartedAtMs: number | null   // when the current turn's clock started
  readonly activeColor: PieceColor
  readonly isRunning: boolean               // true when clock is ticking
}

export interface ClockSnapshot {
  readonly whiteRemainingMs: number    // clamped at 0 for display
  readonly blackRemainingMs: number    // clamped at 0 for display
  readonly flaggedColor: PieceColor | null
  readonly asOfMs: number                // the nowMs used to compute this snapshot
}

export type DrawOfferState = {
  readonly pending: boolean
  readonly offeredBy: PieceColor | null
  readonly offeredAtPly: number
  readonly offeredAtMs: number
}

export type NonBoardTerminationReason =
  | 'timeout'
  | 'resignation'
  | 'draw_agreement'
  | 'aborted'
  | 'abandonment'

export type UnificationTerminationReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'timeout'
  | 'resignation'
  | 'draw_agreement'
  | 'aborted'
  | 'abandonment'

export interface UnifiedTermination {
  readonly reason: UnificationTerminationReason
  readonly outcome: MatchOutcome
}

export type MatchOutcome =
  | 'ongoing'
  | 'white_win'
  | 'black_win'
  | 'draw'
  | 'aborted'

export type MatchStatus = {
  readonly isOver: boolean
  readonly outcome: MatchOutcome
  readonly termination: UnifiedTermination | null
  readonly boardTermination: BoardTerminationReason | null
  readonly clockTermination: NonBoardTerminationReason | null
  readonly clockState: ClockSnapshot
  readonly drawOfferState: DrawOfferState
}

// Error codes for clock/outcome domain
export type ClockAndOutcomeErrorCode =
  | 'INVALID_TIME_CONTROL'
  | 'INVALID_TIMESTAMP'
  | 'CLOCK_SKEW_NEGATIVE_ELAPSED'
  | 'GAME_ALREADY_OVER'
  | 'GAME_NOT_STARTED'
  | 'CLOCK_FLAGGED'
  | 'ABORT_NOT_ALLOWED'
  | 'INVALID_DRAW_OFFER'
  | 'CANNOT_ACCEPT_OWN_DRAW_OFFER'
  | 'NO_PENDING_DRAW_OFFER'

export interface ChessDomainError {
  readonly code: ClockAndOutcomeErrorCode
  readonly message: string
}

export type DomainResult<T> = {
  readonly ok: true; readonly value: T
} | { readonly ok: false; readonly error: ChessDomainError }
```

```ts
// Pure function signatures (no throws on expected bad input)

export function validateTimeControl(input: unknown): DomainResult<TimeControl>

export function createInitialClockState(timeControl: TimeControl): DomainResult<ClockState>

export function computeRemainingClock(
  clockState: ClockState,
  nowMs: number
): DomainResult<ClockSnapshot>

export function adjudicateFlagFall(
  clockState: ClockState,
  nowMs: number,
  opponentCanCheckmate?: boolean
): DomainResult<{ readonly flagged: PieceColor; readonly snapshot: ClockSnapshot }>

export function advanceClockOnMove(
  clockState: ClockState,
  timeControl: TimeControl,
  moveColor: PieceColor,
  nowMs: number,
  nextActiveColor: PieceColor,
  isClockActiveAfterMove: boolean
): DomainResult<ClockState>

export function canAbortGame(
  plyCount: number,
  timeControl: TimeControl,
  startedAtMs: number | null,
  nowMs: number,
  policy?: { readonly idleThresholdMs: number }
): DomainResult<boolean>

export function resignGame(currentStatus: MatchStatus, resigningColor: PieceColor): DomainResult<UnifiedTermination>

export function applyDrawOfferAction(
  currentStatus: MatchStatus,
  offerState: DrawOfferState,
  action: 'offer' | 'accept' | 'decline' | 'clear_on_move'
): DomainResult<{ readonly newStatus: MatchStatus; readonly newOfferState: DrawOfferState }>

export function evaluateAbandonment(
  currentStatus: MatchStatus,
  lastActivityAtMs: number | null,
  nowMs: number,
  thresholdMs: number
): DomainResult<{ readonly isAbandoned: boolean; readonly termination: UnifiedTermination | null }>

export function resolveMatchStatus(
  boardStatus: BoardStatus,
  clockState: ClockSnapshot,
  nowMs: number,
  nonBoardEvent?: { readonly type: NonBoardTerminationReason; readonly detail?: unknown }
): DomainResult<MatchStatus>
```

## Functional Requirements & Edge Cases

- **FR-1 — Untimed games never tick:** `isRunning` stays `false`; `computeRemainingClock` returns both clocks at their initial values; `advanceClockOnMove` preserves untimed state cleanly without increment.
- **FR-2 — Integer millisecond math:** Reject `NaN`, `Infinity`, negative durations/timestamps, and floats if ms must be integer; return `INVALID_TIMESTAMP` error.
- **FR-3 — Clock-skew negative elapsed guard:** Reject `nowMs < turnStartedAtMs` with `CLOCK_SKEW_NEGATIVE_ELAPSED` rather than adding free time to a player's clock.
- **FR-4 — Move arriving after flag-fall:** If `elapsedMs >= activeRemainingMs` at `nowMs`, reject/adjudicate timeout *before* adding increment (increment never resurrects a flagged player).
- **FR-5 — Increment applies exclusively to the side that just completed a legal, non-flagging move,** and only when the game remains ongoing.
- **FR-6 — Precedence when events collide:** 
  - Board `checkmate` takes priority over simultaneous timeout check.
  - Terminal game (`isOver: true`) rejects subsequent resignation/draw/abandonment attempts.
  - `outcome === 'ongoing'` always pairs with `isOver: false` and `reason: null`; `isOver: true` always pairs with non-null `reason` and non-`'ongoing'` `outcome`.
- **FR-7 — `aborted` is distinct from `white_win`/`black_win`/`draw`** (does not count as a rated loss).
- **FR-8 — Draw offer rules:** Max one pending offer; cannot accept own offer; auto-cleared when a move is played or on decline/game end.
- **FR-9 — Pure exception safety on malformed inputs:** All functions return `DomainResult<T>`; never throw on bad user input.

## Acceptance Criteria

- **AC-1:** All files under `src/domain/chess/` compile under strict TypeScript (`strict: true`) with zero `any`, zero suppressions, and zero forbidden imports (React, Next.js, Supabase, Node I/O, DOM).
- **AC-2:** Every pure function matches the contracts in Section 5 (public domain contracts) and handles malformed/hostile inputs via `DomainResult<T>` without throwing.
- **AC-3:** `computeRemainingClock` returns both clocks clamped at `0` and `flaggedColor` set to the flagged player color when `nowMs - turnStartedAtMs >= baseRemainingMs + incrementMs` (or appropriate flag condition).
- **AC-4:** `adjudicateFlagFall` returns `flagged: 'w'` or `flagged: 'b'` and sets `flagged: null` when game is not flagged; rejects `nowMs < turnStartedAtMs` with `CLOCK_SKEW_NEGATIVE_ELAPSED`.
- **AC-5:** `advanceClockOnMove` applies increment only to the side that just moved, only when `isClockActiveAfterMove: true` and game is ongoing; returns `INVALID_TIMESTAMP` if `nowMs` produces negative elapsed.
- **AC-6:** `canAbortGame` returns `ok: true` only when idle timeout threshold is met; returns `INVALID_TIMESTAMP` if `nowMs < startedAtMs`; `ok: false` with `ABORT_NOT_ALLOWED` for untimed games or insufficient ply.
- **AC-7:** `resignGame` returns `MatchOutcome 'white_win'` or `'black_win'` when resigning color loses; returns `ok: false` with `GAME_ALREADY_OVER` if game already terminated; `aborted` outcome never produced in `01-logic-chess-core` conformant games.
- **AC-8:** `applyDrawOfferAction` enforces: max one pending offer, cannot accept own offer, auto-clears on `clear_on_move` or when a move is played; returns `INVALID_DRAW_OFFER` / `CANNOT_ACCEPT_OWN_DRAW_OFFER` / `NO_PENDING_DRAW_OFFER` as appropriate.
- **AC-9:** `evaluateAbandonment` uses strict `<` vs. `>=` boundary per configured `idleThresholdMs`; returns `abandonment` termination only when threshold exceeded and game is timed.
- **AC-10:** `resolveMatchStatus` produces correct `MatchStatus` precedence: checkmate > timeout > resignation > draw agreement > abandonment; unifies `BoardStatus` and `ClockSnapshot`; invariant: `isOver === true` ↔ non-null `reason` ∧ non-`'ongoing'` `outcome`.
- **AC-11:** Full unit test pass without network/DB access; diff scope limited strictly to `02-logic-clocks-and-outcome` (no UI, DB, or package bloat).

## Unit Test Matrix

| Category | Required Scenarios |
|---|---|
| **Time-control validation** | Valid presets (Bullet 1+0, Blitz 3+2, Rapid 10+10, Untimed); negative/NaN/bounds rejection |
| **Untimed behavior** | `isRunning: false`; `computeRemainingClock` preserves initial values; `advanceClockOnMove` no-op |
| **Elapsed time & display clamping** | Display clamped at `0`; never negative; `0 ms` shown as `0` |
| **Clock-skew negative elapsed** | `nowMs < turnStartedAtMs` → `CLOCK_SKEW_NEGATIVE_ELAPSED`; no free time awarded |
| **Increment application** | Increment only to moving player; skipped on game over/flag; zero effect on untimed |
| **Move-after-flag rejection** | After flag-fall, subsequent move attempts → timeout adjudicated before increment |
| **Flag-fall adjudication** | White/Black flag detection; optional insufficient-material draw edge case |
| **Abort eligibility boundary** | Idle threshold met → `ok: true`; untimed → `ok: false`; `ABORT_NOT_ALLOWED` |
| **Resignation** | Both colors + post-game rejection; `aborted` outcome never produced |
| **Draw-offer lifecycle** | Offer, reject self-accept, decline, accept, clear on move; cooldown optional |
| **Abandonment threshold** | Strict `<` vs. `>=` boundary; timed only; auto-closure logic |
| **Unified MatchStatus precedence** | checkmate > timeout > resignation > draw agreement > abandonment |
| **Immutability / determinism** | Repeated calls with same inputs produce deep-equal results; mutating returned state does not corrupt |

## Open Questions
