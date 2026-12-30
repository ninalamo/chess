---
slug: 08-ui-game-hud-and-feedback
status: draft
created: 2026-12-30
updated: 2026-12-30
version: 0.1.0
---

# Multiplayer Chess — Game HUD and Feedback (Phase 1)

## Objective

Define the in-game client orchestrator and HUD components (`src/components/game-hud/`) that mount into the active-game composition slots of `07-ui-lobby-and-routing`, connecting `06-ui-board-and-controls`, `05-infra-realtime-and-sync`'s headless sync controller, and `04-infra-move-and-match-bff`'s Server Actions. Covers display-only ticking clocks, player strips with advisory Presence badges, SAN move list with optional ply review, captured pieces and material delta, turn/check/game-over banners, match action controls, and reconnect/resync indicators—while threading a single shared `pieceRenderer` seam through the board, promotion picker, and captured-piece trays for Phase 2.

## Composition & State-Flow Diagrams

### flowchart: Game‑Room Client Composition

```mermaid
flowchart TD
    subgraph App [Next.js 16 App Router]
        direction TB
        SH[/games/[gameId] Shell] -->|Server Component| GO[Game‑Room Orchestrator (use client)]
        GO -->|binds| SY[game-sync.ts (05)]
        GO -->|calls| SA[BFF Server Actions (04)]
        SY -->|server timestamps| CT[computeRemainingClock() (02)]
        SY -->|move stream| ML[Move List (SAN)]
        SY -->|captured material| MC[Captured Pieces Tray]
        GO -->|pieceRenderer| CB[ChessBoard (06)]
        GO -->|pieceRenderer| PP[Promotion Picker]
        GO -->|pieceRenderer| CTy[Captured Pieces Tray]
        CB -->|updates| GO
        PP -->|updates| GO
        CTy -->|updates| GO
        GO -->|controls| MA[Match Actions (Resign, Abort, Draw, Flip, Rematch)]
        GO -->|banners| BA[Turn/Check/Game‑Over Banners]
        GO -->|status| CR[Connection/Resync Indicators]
```

### stateDiagram-v2: Game‑Room UI States

```mermaid
stateDiagram-v2
    [*] --> syncing
    note right of syncing: Initial load, fetch canonical snapshot from Postgres via BFF
    syncing --> live_my_turn: opponent move received, turn = my colour
    syncing --> live_opponent_turn: my move submitted, waiting for broadcast
    note right of live_my_turn: Clocks tick from server UTC timestamps; board interactive
    note right of live_opponent_turn: Opponent’s move arrives via Broadcast‑from‑DB
    live_my_turn --> spectating: game over or resign
    live_opponent_turn --> spectating: same
    spectating --> viewing_history_ply: user selects a ply from the move list
    note right of viewing_history_ply: ChessBoard rendered readonly, “Viewing move X — Return to live” banner
    viewing_history_ply --> live_my_turn: “Return to live” clicked or new live move arrives
    live_my_turn --> reconnecting: WebSocket / sync state drops
    note right of reconnecting: Move submissions disabled; banner shows “Reconnecting…”
    reconnecting --> resyncing: canonical snapshot fetched from Postgres
    note right of resyncing: Board and HUD re‑hydrated from authoritative state
    resyncing --> live_my_turn: sync complete, moves re‑applied
    live_my_turn --> terminal: unified termination reason received
    note right of terminal: Game‑over banner shown, move submissions disabled
    terminal --> [*]
```

## Scope & Non-Goals

### In Scope

- **Game Room Client Orchestrator** – mounts into `/games/[gameId]` composition slot, binds sync, BFF, clocks, and shared `pieceRenderer`.
- **Idempotency key lifecycle** per move intent: generate UUID, reuse on retry, clear on server accept or definitive rejection/conflict.
- **Display‑only ticking clocks** anchored to server UTC timestamps (`turnStartedAtMs`, `whiteRemainingMs`, `blackRemainingMs`, optional `serverNowMs` skew offset) via `computeRemainingClock()` from `02-logic-clocks-and-outcome`. Never accumulate elapsed time solely from `setInterval` ticks; never declare a game lost locally when the display hits `00:00`—surface a verifying state and/or trigger a server‑authoritative `claimTimeout` check.
- **Opponent & self player bars** with advisory Presence status (`online`, `offline`, `unknown`). Badges must **not** imply forfeit, pause server clocks, or start client‑side win countdowns.
- **SAN move list** with optional ply‑history review. Auto‑scroll to latest move only when user is already pinned to the live tail; selecting a historical ply puts `ChessBoard` in `readonly` mode with a “Viewing move X — Return to live” banner.
- **Captured pieces & net material delta** (`+N`) derived deterministically from canonical state/move history (handles promotions and *en passant*). Renders via shared `pieceRenderer` with fallback to classic SVG.
- **Turn/check/game‑over banners** for every `UnifiedTerminationReason` (`checkmate`, `stalemate`, `insufficient_material`, `threefold_repetition`, `fifty_move_rule`, `timeout`, `resignation`, `draw_agreement`, `aborted`, `abandonment`). `aborted` visually distinct from win/loss/draw.
- **Match action controls** – Resign, Abort, Draw Offer/Accept/Decline, Board Flip, optional Rematch, PGN Export. Confirmation dialogs with focus trap, `Escape` cancel, focus restored on close.
- **Reconnect/resync indicators** – distinguish `reconnecting` (socket dropped), `resyncing` (fetching canonical Postgres snapshot), `unauthorized` (session expired or revoked access with safe sign‑in/lobby link), and `live`. Manual “Retry Sync” button if repeated backoff attempts stall.
- **Shared `pieceRenderer` & `showRoleBadges` pass‑through seam** – uniform prop into `ChessBoard`, promotion picker, and captured‑piece tray, defaulting to classic SVGs with fallback if a custom renderer returns `null` or fails to load. Zero Pokémon names, IDs, or assets in Phase 1.
- **Pure HUD formatting helpers** – `formatClockDisplay`, `groupMovesIntoPairs`, `computeCapturedAndMaterial`, `resolveDisplayedSnapshot`, all framework‑agnostic TypeScript, no React imports.
- **SCSS layout/token contract** – responsive geometry (mobile narrow stacked vs. tablet/desktop board + side‑rail HUD), `tabular-nums` clock styling, `font-variant-numeric: tabular-nums` to prevent layout jitter, explicit check forbidding hardcoded `px` values and raw hex color codes in `.module.scss` files.
- **Accessibility baseline** – semantic controls, visible high‑contrast focus rings, accessible confirmation dialogs (focus trap, `Escape` cancel, focus restored), non‑color‑only cues for low time / check / active turn / connection status, `prefers‑reduced‑motion` support, and screen‑reader etiquette: **never announce 1‑second clock ticks into `aria-live`**—announce only turn changes, check, moves/rejections, draw offers, connection transitions, game‑over outcomes, and coarse clock warnings.
- **Strict TypeScript & Dependency Restraint** – `strict: true`, zero `any`, zero silenced lint/TS rules, no new runtime packages unless approved in Open Questions.

### Out of Scope

- Authoritative clock math or client‑side flag adjudication (`02`, `04`).
- Direct Supabase database writes from client components (`03`, `04`).
- Hosting WebSockets in Vercel Functions (`05`).
- Chessboard drag/drop/highlight internals (`06`).
- Lobby/auth/create/join routes (`07`).
- Pokémon sprite catalogs, skin persistence, or `/customize` UI (`09`–`11`).
- Audio/SFX unless approved later.

## Architectural, Security, Accessibility & Styling Constraints

### Display‑Only Clocks (Article II.5)

Recompute remaining time from persisted server UTC timestamps via `computeRemainingClock()`. NEVER accumulate elapsed time solely from `setInterval` ticks, and NEVER declare a game lost locally when the display hits `00:00`—surface a verifying state and/or trigger a server‑authoritative `claimTimeout` check.

### Advisory Presence & Reconnect Guard (Articles III.2–III.4)

Offline Presence badges MUST NOT imply forfeit, pause server clocks, or start client‑side win countdowns. While sync state is `reconnecting`, `resyncing`, or `unauthorized`, disable board move submissions cleanly so stale UI state cannot send conflicting moves; re‑enable only after canonical Postgres state reconciles.

### Zero Direct DB Mutation & Key Hygiene (Articles II.2, IV.5, V.1)

All state mutations flow strictly through `04-infra-move-and-match-bff` Server Actions. Never import `SUPABASE_SECRET_KEY` or legacy `anon`/`service_role` keys in client code.

### Spectator Read‑Only Enforcement

Hide and disable all seat‑mutating controls (Move, Resign, Abort, Draw Offer/Accept/Decline, Timeout Claim if seat‑gated) when viewing as a spectator.

### Minimal Client Boundary & Pure Helpers (Articles IV.1, VI.1)

Keep clock formatting, move‑pair grouping, captured/material delta calculation, and ply‑review FEN resolution in pure framework‑agnostic TypeScript helpers decoupled from React for fast unit testing.

### Phase 2 Shared Renderer Seam

Pass the optional `pieceRenderer` and `showRoleBadges` props uniformly into `ChessBoard` (and its promotion picker) AND the captured‑piece tray, defaulting to classic SVGs with fallback if a custom renderer returns `null` or fails to load. Zero Pokémon names, IDs, or assets in `08-ui-game-hud-and-feedback`.

### Styling Discipline (Article VI.4)

Use **`rem` units** and shared **SCSS variables/mixins** (`src/styles/_variables.scss`, `_mixins.scss` from `07`)—zero hardcoded `px` values and zero raw hex color literals inside `.module.scss` files. Apply `font-variant-numeric: tabular-nums` on clocks so ticking digits never cause layout jitter.

### Accessibility Baseline (Article VI.4)

- Semantic controls, visible high‑contrast focus rings, accessible confirmation dialogs (focus trap, `Escape` cancel, focus restored to trigger on close).
- Non‑color‑only cues for low time / check / active turn / connection status.
- `prefers‑reduced‑motion` support.
- **Screen‑reader etiquette**: NEVER announce 1‑second clock ticks into `aria-live`—announce only turn changes, check, moves/rejections, draw offers, connection transitions, game‑over outcomes, and coarse clock warnings.

### Strict TypeScript & Dependency Restraint (Articles VI.3, VI.5)

`strict: true`, zero `any`, zero silenced lint/TS rules, and no new runtime packages unless approved in Open Questions.

## Component, Helper & Wiring Contracts

### TypeScript interfaces (`src/components/game-hud/types.ts`)

```ts
export type ViewerRole = 'white' | 'black' | 'spectator';

export interface GameRoomClientProps {
  readonly snapshot: BoardSnapshot;               // canonical FEN + move history
  readonly orderedMoves: Move[];                  // SAN‑encoded, chronologically sorted
  readonly viewerRole: ViewerRole;
  readonly whiteDisplayName: string | null;
  readonly blackDisplayName: string | null;
  readonly timeControl: string;                   // e.g. 'blitz', 'bullet', 'rapid', 'untimed'
  readonly pendingDrawOffer: boolean | null;
  readonly serverNowMs?: number;                  // optional skew offset
  readonly pieceRenderer?: PieceRenderer;         // optional Phase‑2 seam
  readonly showRoleBadges?: boolean;              // optional Phase‑2 seam
}

export interface DisplayClockProps {
  readonly remainingMs: number;
  readonly isActive: boolean;                      // whose turn it is
  readonly isRunning: boolean;                     // clock ticking?
  readonly isLowTime: boolean;                     // < threshold
  readonly label: 'white' | 'black' | 'white‑time' | 'black‑time';
  readonly mode: 'standard' | 'tabular';
  readonly orientationSlot: 'left' | 'right';
}

export interface PlayerBarProps {
  readonly seat: 'white' | 'black';
  readonly displayName: string | null;
  readonly presenceStatus: 'online' | 'offline' | 'unknown';
  readonly capturedPieces: Piece[];
  readonly materialAdvantage: number;             // net delta P=1 N=3 B=3 R=5 Q=9
  readonly clock: DisplayClockProps;
  readonly isTurn: boolean;
  readonly isInCheck: boolean;
}

export interface MoveListPair {
  readonly moveNumber: number;
  readonly whiteMove: string | null;              // SAN
  readonly blackMove: string | null;              // SAN (may be null if game < that ply)
}

export interface MoveListProps {
  readonly moves: Move[];
  readonly activePly: number;                     // index into orderedMoves
  readonly reviewedPly: number | null;            // null = live, otherwise historical
  readonly onSelectPly: (ply: number) => void;
  readonly onJumpLive: () => void;
}

export interface CapturedPiecesProps {
  readonly color: 'white' | 'black';
  readonly pieces: Piece[];
  readonly materialAdvantage: number;
  readonly pieceRenderer?: PieceRenderer;
  readonly showRoleBadges?: boolean;
}

export interface GameControlsProps {
  readonly canResign: boolean;
  readonly canAbort: boolean;
  readonly onResign: () => void;
  readonly onAbort: () => void;
  readonly onDrawOffer: () => void;
  readonly onBoardFlip: () => void;
  readonly onRematch?: () => void;
  readonly onExportPGN?: () => void;
}

export interface DrawOfferBannerProps {
  readonly isOffered: boolean;
  readonly from: 'white' | 'black';
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}

export interface GameOverBannerProps {
  readonly reason: UnifiedTerminationReason;
  readonly onRematch?: () => void;
  readonly onExportPGN?: () => void;
  readonly onReturnToLobby: () => void;
}

export interface ConnectionBannerProps {
  readonly state: 'live' | 'reconnecting' | 'resyncing' | 'unauthorized';
  readonly onRetrySync: () => void;
}
```

### Pure helper signatures (`src/components/game-hud/helpers.ts`)

```ts
export function formatClockDisplay(
  remainingMs: number,
  options?: { showTenths?: boolean; threshold?: number }
): { label: string; isLowTime: boolean; coarseAriaLabel: string };

export function groupMovesIntoPairs(moves: Move[]): MoveListPair[];

export function computeCapturedAndMaterial(
  moves: Move[],
  boardSnapshot?: BoardSnapshot
): { whiteCaptured: Piece[]; blackCaptured: Piece[]; materialAdvantage: number };

export function resolveDisplayedSnapshot(
  canonicalSnapshot: BoardSnapshot,
  moves: Move[],
  reviewedPly: number | null
): BoardSnapshot;

export function createMoveIdempotencyTracker(): {
  readonly key: string;
  readonly recordAttempt: (key: string) => void;
  readonly consume: (key: string) => boolean; // returns true if consumed (accepted or definitively rejected)
};
```

## Functional Requirements & Edge Cases

### Move submission & sync reconciliation

1. **`onMoveAttempt` from `06`** → keep optimistic preview pending → call `submitMove` (`04`) with `expectedMoveNumber` + `idempotencyKey`.
2. **Three arrival orderings handled gracefully**:
   - (a) BFF response before Broadcast‑from‑DB → dedupe via idempotencyKey, no double‑apply.
   - (b) Broadcast‑from‑DB before BFF response → dedupe cleanly; if the idempotencyKey already consumed, silently ignore the BFF response.
   - (c) `STALE_TURN_VERSION` / `MOVE_CONFLICT` / `CLOCK_FLAGGED` / `INVALID_MOVE` / `RATE_LIMITED` → surface safe non‑leaking `rejectionNotice` to `06` to trigger rollback and force canonical Postgres resync where needed.
3. **Idempotency key** generated per user move intent, reused on retry of that exact move, cleared/rotated upon server accept or definitive rejection/conflict.

### Display clock lifecycle

- Clocks are **display‑only**: recompute remaining ms continuously from anchored server timestamp (drift‑free across background tabs).
- Show low‑time urgency state (non‑color‑only border/icon cue).
- When an active clock reaches `00:00`, render verifying state and handle server `claimTimeout` outcome cleanly (never resurrect a flagged clock or fabricate a local result).

### Move list & optional ply review

- Auto‑scroll to latest move only when user is already pinned to the live tail (never yank manual readers).
- Selecting a historical ply puts `ChessBoard` in `readonly` mode and displays a clear “Viewing move X — Return to live” banner.
- If a new live move arrives during review, update the badge/counter without force‑closing review.

### Captured pieces & material delta

- Derive deterministically from canonical state/move history (no stale UI counters).
- Handle pawn promotions and *en passant* cleanly.
- Render via shared `pieceRenderer` with fallback to classic SVG.

### Match controls & lifecycle edge cases

- **Abort**: Visible/enabled strictly when `canAbortGame()` (`02`) permits; hidden once past window or for spectators.
- **Resign**: Guarded against accidental single tap (confirmation modal or inline two‑step—see Open Questions) and disabled while terminal/resyncing.
- **Draw offers**: Show pending offer banner with Accept / Decline strictly to the *opponent* (offerer sees “Draw offer sent” pending state); auto‑clear immediately when a move is played or offer is declined/ended; reject self‑accept safely.
- **Board Flip**: Pure local UI preference toggling `orientation` without affecting seats or server state. Defaults to viewer’s seat color (`'w'` for spectators).

### Game‑over banner

- Render tailored, non‑leaking headline and explanation for every `UnifiedTerminationReason` (`checkmate`, `stalemate`, `insufficient_material`, `threefold_repetition`, `fifty_move_rule`, `timeout`, `resignation`, `draw_agreement`, `aborted`, `abandonment`). `aborted` visually distinct from a win/loss/draw.
- Include navigation back to `/` and optional Rematch / PGN export slots pending Open Questions.

### Presence & connection/resync states

- Clearly distinguish `reconnecting` (socket dropped), `resyncing` (fetching canonical Postgres snapshot), `unauthorized` (session expired or revoked access with safe sign‑in/lobby link), and `live`.
- Provide a manual “Retry Sync” button if repeated backoff attempts stall.
- Treat opponent `offline` Presence strictly as informational.

## SCSS Layout & Visual State Contract

Responsive layout geometry (mobile narrow stacked layout vs. tablet/desktop board + side‑rail HUD) and semantic tokens/states reused from `07`:

- `tabular-nums` clock styling, active‑clock emphasis, low‑time urgency cue (border/icon + color).
- Player bar & Presence status indicators (`online`, `offline`, `unknown`).
- Move‑list scrollable pane, current‑ply / reviewed‑ply highlight, pinned‑to‑live indicator.
- Captured‑piece tray sizing (`rem`) and `+N` material badge.
- Draw‑offer banner, game‑over card, connection/resync warning strip, confirm‑dialog backdrop/panel, compact action bar.
- Explicit check forbidding hardcoded `px` values and raw hex color codes in `.module.scss`.

## Acceptance Criteria

1. Clocks strictly display‑only (zero local flag adjudication, tabular numerals, untimed hidden, no 1 Hz `aria‑live` spam).
2. `submitMove` + Broadcast‑from‑DB race handles both arrival orders with zero double‑apply.
3. `STALE_TURN_VERSION` rolls back board and triggers canonical resync.
4. Ply review locks `ChessBoard` to `readonly` until returning live.
5. Captured pieces & material delta derive accurately (incl. promotion & *en passant*) and share `pieceRenderer` with zero Pokémon IDs/assets in Phase 1.
6. Spectators cannot see or trigger mutating controls.
7. Resign/Abort guards prevent accidental clicks.
8. Offline Presence never triggers forfeit UI.
9. Reconnect/resync disables moves until synced.
10. Every `UnifiedTerminationReason` renders clearly (`aborted` distinct from loss).
11. Board flip stays strictly local.
12. Accessible dialogs (focus trap, `Escape`, focus return) and keyboard navigation pass.
13. Responsive mobile/desktop layout has zero horizontal overflow.
14. SCSS grep confirms zero raw hex codes or hardcoded `px`.
15. Strict TS with zero `any`.
16. Zero `SUPABASE_SECRET_KEY` leaks in client bundles.
17. Tests pass; diff scoped strictly to `08-ui-game-hud-and-feedback`.

## Unit, Component, Integration & Accessibility Test Matrix

| Test Category | Required Scenarios |
|---|---|
| **formatClockDisplay** | hours/minutes/seconds, clamping at `0`, low‑time threshold, untimed, coarse screen‑reader strings |
| **computeCapturedAndMaterial** | standard captures, *en passant*, pawn promotion material swing, balanced `+0` vs. `+N` advantage, custom `pieceRenderer` + `null` fallback |
| **groupMovesIntoPairs** & `resolveDisplayedSnapshot` | opening/odd/even plies, live vs. historical `readonly` lock, incoming live move while reviewing history |
| **display clock drift‑free recomputation** from `serverNowMs` + hitting `00:00` triggers verifying/server `claimTimeout` rather than declaring local win |
| **BFF‑before‑Broadcast and Broadcast‑before‑BFF deduplication** |
| **`STALE_TURN_VERSION` rollback + forced resync** |
| **`CLOCK_FLAGGED` & `RATE_LIMITED` feedback** |
| **Resign confirm guard** (`Escape` cancels, focus returns) & Abort window gating |
| **Draw offer lifecycle** (offerer vs. receiver UI, auto‑cleared on move) |
| **Spectator mode** hiding all mutation controls |
| **Presence offline** leaving clocks/game untouched |
| **Reconnect/resync banner** disabling moves and manual Retry Sync |
| **Game‑over banner** for every `UnifiedTerminationReason` |
| **Board Flip** orientation toggle |
| **`aria‑live` spam check** (assert no per‑second announcements) |
| **responsive desktop/mobile viewport checks** |
| **SCSS zero‑hex/zero‑px grep** |
| **client‑bundle grep proving zero `SUPABASE_SECRET_KEY`** |

## Calibration & Open Questions

List crisp decision items requiring human sign‑off before marking `approved`:

1. **Low‑time clock precision:** Show tenths of a second (e.g., `0:09.4`) below `10s` or `20s`, or keep `MM:SS` everywhere (with `H:MM:SS` when ≥ 1 hour)?
2. **Timeout claim UX:** Automatically issue one server `claimTimeout` check when local display hits `00:00`, require a player‑clicked “Claim Time” button, or wait for the next move / sweep job?
3. **Resign / Abort confirmation pattern:** Accessible modal dialog vs. inline two‑step button (“Resign” → “Confirm?”)?
4. **Ply‑history review scope:** Ship interactive move‑scrubbing controls (`|<`, `<`, `>`, `>|` + clickable SAN plies) in Phase 1, or keep the Phase 1 move list read‑only and defer scrubbing?
5. **Post‑game actions:** Include “Rematch” CTA (requires `rematch_of_game_id` / action in `04`) and “Copy / Download PGN” in Phase 1, or restrict to “Return to Lobby” + “New Game”?
6. **Role‑badge toggle placement:** Place an in‑game “Show piece role badges” toggle inside the HUD options menu/strip in Phase 1 (passing `showRoleBadges` to `06` and ready for Phase 2 Pokémon readability), or expose it only in `11‑ui-piece-customization-page`?
7. **Clock tick interval & coarse announcements:** Refresh display via drift‑free `100ms`‑`250ms` timer (or `requestAnimationFrame` when sub‑10s), announcing only milestone warnings (e.g., `1:00`, `0:10`, expired) via `aria‑live`?
8. **Mobile HUD layout:** Compact horizontal bars + collapsible/tabbed drawer (Moves / Controls) below the board vs. vertical stacked cards?
9. **Ephemeral Broadcast pings:** Rely strictly on DB‑driven banners from `05‑infra-realtime-and‑sync`, or also show ephemeral UI pings (e.g., rematch requested toast)?
10. **Sound effects & haptics:** Defer move/capture/check/low‑time audio cues to a post‑Phase‑1 spec?
11. **Test tooling:** Confirm **Vitest + React Testing Library** (+ `axe-core` / `vitest‑axe`?) and **Playwright** two‑browser E2E tests (move sync, reconnect/resync, resign, draw, timeout, mobile/desktop viewports).
12. **Carry‑over from `01`–`07`:** Surface any still‑open decisions impacting the HUD (automatic vs. claimable threefold repetition / fifty‑move draws [determines whether a “Claim Draw” button exists], timeout vs. insufficient mating material wording, clock start rule & lag grace buffer, `profiles` display names, `GET /api/games/[gameId]` vs. Server Action resync transport, `pgn` storage/export, `rematch_of_game_id`, spectator Presence count, classic SVG piece license).

---