---
slug: 08-ui-game-hud-and-feedback
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15, AC-16, AC-17]
supports: []
depends-on: [07-ui-lobby-and-routing]
created: 2027-01-01
updated: 2027-01-01
version: 0.1.0
---

# Plan 01: UI Game HUD and Feedback (Phase 1)

## Scope & Boundaries

- **Delivers:** All components, pure helpers, and wiring required for the in-game HUD orchestrator mounting into `/games/[gameId]` composition slots of `07-ui-lobby-and-routing`, connecting `06-ui-board-and-controls`, `05-infra-realtime-and-sync`'s headless sync controller, and `04-infra-move-and-match-bff`'s Server Actions. Covers display-only ticking clocks, player strips with advisory Presence badges, SAN move list with optional ply review, captured pieces and material delta, turn/check/game-over banners, match action controls, and reconnect/resync indicators—while threading a single shared `pieceRenderer` seam through the board, promotion picker, and captured-piece trays for Phase 2.

- **Out of scope for this plan:** Authoritative clock math or client‑side flag adjudication (`02`), Direct Supabase database writes from client components (`03`), Hosting WebSockets in Vercel Functions (`05`), Chessboard drag/drop/highlight internals (`06`), Lobby/auth/create/join routes (`07`), Pokémon sprite catalogs, skin persistence, or `/customize` UI (`09`–`11`), Audio/SFX.

- **Stack / Agent note:** Next.js 16 App Router (TypeScript), Tailwind CSS v4, @supabase/ssr, Vitest + React Testing Library for tests. Strict TypeScript (`strict: true`), zero `any`, zero silenced lint/TS rules.

- **Depends on:** `07-ui-lobby-and-routing` (plan-01 approved) providing the `/games/[gameId]` shell, `GameShellPage`, and App Router composition slots.

## Calibrated Decisions (resolved per spec)

1. **Low-time clock precision:** Show tenths (`0:09.4`) below `10s`; `MM:SS` otherwise (`H:MM:SS` when ≥ 1 hour).
2. **Timeout claim UX:** Auto-issue one server `claimTimeout` check when local display hits `00:00` (verifying state only; no local win declaration).
3. **Resign / Abort confirmation pattern:** Accessible confirmation dialog (`Escape` cancels, focus returns to trigger).
4. **Ply-history review scope:** Interactive scrubbing (`|<`, `<`, `>`, `>|` + clickable SAN plies) in Wave 1.
5. **Post-game actions:** `Return to Lobby` + `New Game` (`Rematch` & `PGN export` deferred until `04`).
6. **Role-badge toggle placement:** Inside the HUD options menu (passes `showRoleBadges` to `06` and stays consistent with `11`).
7. **Clock tick interval & coarse announcements:** Drift‑free `100ms`–`250ms` display tick; `aria-live` only at milestones (`1:00`, `0:10`, expired).
8. **Mobile HUD layout:** Compact horizontal player bars + tabbed/collapsible drawer (`Moves` / `Controls`) below the board.
9. **Ephemeral Broadcast pings:** DB‑driven banners from `05` only (no ephemeral toasts in Wave 1).
10. **Sound effects & haptics:** Deferred to a post‑Wave‑1 spec.
11. **Test tooling:** Vitest + React Testing Library (+ `vitest-axe`); Playwright E2E deferred until Wave 3 infra wiring.
12. **Carry‑over from `01`–`07`:** Stub behind typed mock HUD adapters for Wave 1; finalize real contracts when Waves 2–3 land.

**No pending open questions.**

## Architecture & Flow Visualizations

### flowchart: Game‑Room Client Composition

```mermaid
flowchart TD
    subgraph App ["Next.js 16 App Router"]
        direction TB
        SH["/games/[gameId] Shell"] -->|Server Component| GO["Game-Room Orchestrator (use client)"]
        GO -->|binds| SY["game-sync.ts (05)"]
        GO -->|calls| SA["BFF Server Actions (04)"]
        SY -->|server timestamps| CT["computeRemainingClock() (02)"]
        SY -->|move stream| ML["Move List (SAN)"]
        SY -->|captured material| MC["Captured Pieces Tray"]
        GO -->|pieceRenderer| CB["ChessBoard (06)"]
        GO -->|pieceRenderer| PP["Promotion Picker"]
        GO -->|pieceRenderer| CTy["Captured Pieces Tray"]
        CB -->|updates| GO
        PP -->|updates| GO
        CTy -->|updates| GO
        GO -->|controls| MA["Match Actions (Resign, Abort, Draw, Flip, Rematch)"]
        GO -->|banners| BA["Turn/Check/Game-Over Banners"]
        GO -->|status| CR["Connection/Resync Indicators"]
    end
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
    note right of viewing_history_ply: ChessBoard rendered readonly, "Viewing move X — Return to live" banner
    viewing_history_ply --> live_my_turn: "Return to live" clicked or new live move arrives
    live_my_turn --> reconnecting: WebSocket / sync state drops
    note right of reconnecting: Move submissions disabled; banner shows "Reconnecting…"
    reconnecting --> resyncing: canonical snapshot fetched from Postgres
    note right of resyncing: Board and HUD re‑hydrated from authoritative state
    resyncing --> live_my_turn: sync complete, moves re‑applied
    live_my_turn --> terminal: unified termination reason received
    note right of terminal: Game‑over banner shown, move submissions disabled
    terminal --> [*]
```

## Grounded Context & Reuse

- **Inspected files:**  
  - `chess-next-scaffold/src/app/games/[gameId]/page.tsx` (GameShellPage composition slots)  
  - `chess-next-scaffold/src/components/chess-board/` (existing Board, PromotionPicker, PieceRenderer, ClassicPieceRenderer types)  
  - `chess-next-scaffold/src/styles` (SCSS variables/mixins from `07`)  
  - `chess-next-scaffold/package.json` (vitest, eslint configs)

- **Reused helpers/patterns:**  
  - `@supabase/ssr` for session auth and server context  
  - Next.js App Router routing conventions (`app/games/[gameId]/page.tsx`)  
  - Tailwind CSS `globals.css` for base styles  
  - SCSS variables/mixins from `07` (`_variables.scss`, `_mixins.scss`)  
  - Existing `PieceRenderer` type and `ClassicPieceRenderer` from `06`  
  - `computeRemainingClock` from `02-logic-clocks-and-outcome`  
  - `submitMove` BFF Server Action from `04-infra-move-and-match-bff`

- **Assumptions (if any):** None – all decisions are documented in the spec and resolved.

## Plan Tasks (Implementation Slices)

### T-01: Create game-hud directory & types file

- **Status:** draft  
- **Covers:** AC‑1, AC‑2, AC‑5, AC‑10, AC‑11, AC‑15  
- **Files:** `src/components/game-hud/types.ts` (new)  
- **Change:** Define all TypeScript interfaces from the spec contract (`ViewerRole`, `GameRoomClientProps`, `DisplayClockProps`, `PlayerBarProps`, `MoveListPair`, `MoveListProps`, `CapturedPiecesProps`, `GameControlsProps`, `DrawOfferBannerProps`, `GameOverBannerProps`, `ConnectionBannerProps`). Export pure helper signatures (`formatClockDisplay`, `groupMovesIntoPairs`, `computeCapturedAndMaterial`, `resolveDisplayedSnapshot`, `createMoveIdempotencyTracker`) as framework‑agnostic TypeScript with zero `any`, no React imports.  
- **Verify:** `npm run lint` → no lint errors (zero raw hex, zero hardcoded `px`). `npm run test:component` → type‑check only ( Vitest type tests ).

### T-02: Create pure helper module

- **Status:** draft  
- **Covers:** AC‑1, AC‑2, AC‑7, AC‑10, AC‑15  
- **Files:** `src/components/game-hud/helpers.ts` (new)  
- **Change:** Implement pure TypeScript helpers:  
  - `formatClockDisplay(remainingMs, options?)` → `{ label, isLowTime, coarseAriaLabel }` with tenths below 10s, `MM:SS`/`H:MM:SS` above, low‑time threshold, coarse screen‑reader strings, no 1‑Hz `aria-live` spam.  
  - `groupMovesIntoPairs(moves: Move[])` → `MoveListPair[]` grouping moves by move number (odd/even handling, null for games < that ply).  
  - `computeCapturedAndMaterial(moves: Move[], boardSnapshot?)` → `{ whiteCaptured, blackCaptured, materialAdvantage }` handling promotions and en passant deterministically from canonical state/move history, with custom `pieceRenderer` + `null` fallback.  
  - `resolveDisplayedSnapshot(canonicalSnapshot, moves, reviewedPly)` → `BoardSnapshot` for ply‑review readonly lock.  
  - `createMoveIdempotencyTracker()` → `{ key, recordAttempt, consume }` for idempotency key lifecycle per move intent.  
- **Verify:** `npm run lint` → passes. Vitest type tests for all 5 helpers pass.

### T-03: Create game-hud orchestrator component (GameRoomClient)

- **Status:** draft  
- **Covers:** AC‑1, AC‑3, AC‑4, AC‑6, AC‑9, AC‑12, AC‑14, AC‑16  
- **Files:** `src/components/game-hud/GameRoomClient.tsx` (new)  
- **Change:** Next.js client component mounting into `/games/[gameId]` composition slot. Responsibilities:  
  - Bind `game-sync.ts` headless sync controller state ( `live`, `reconnecting`, `resyncing`, `unauthorized` ).  
  - Thread `pieceRenderer` and `showRoleBadges` props uniformly to `ChessBoard`, `PromotionPicker`, and `CapturedPiecesTray`.  
  - Compute display clocks via `computeRemainingClock()` anchored to server UTC timestamps + optional `serverNowMs` skew offset — never accumulate from `setInterval`.  
  - Handle three arrival orderings for move submissions: (a) BFF before Broadcast‑from‑DB dedupe via idempotencyKey, (b) Broadcast‑from‑DB before BFF response dedupe silently, (c) `STALE_TURN_VERSION`/`MOVE_CONFLICT`/`CLOCK_FLAGGED`/`INVALID_MOVE`/`RATE_LIMITED` → surface rejectionNotice to `06` and trigger forced canonical resync.  
  - Manage idempotency key lifecycle: generate UUID per move intent, reuse on retry, clear/rotate on server accept or definitive rejection/conflict.  
  - Wire up connection/resync banner state, disabling move submissions during `reconnecting`/`resyncing`/`unauthorized`, enabling manual “Retry Sync” button when backoff stalls.  
  - Pass `viewerRole`, `pendingDrawOffer`, `orderedMoves`, clock props, player bars, move list, captured pieces, game controls, banners through composition.  
- **Verify:** `npm run build` → compiles successfully. Lint passes (zero `any`, zero raw hex/px in types).

### T-04: Create DisplayClock component

- **Status:** draft  
- **Covers:** AC‑1, AC‑2, AC‑7, AC‑9, AC‑10, AC‑13  
- **Files:** `src/components/game-hud/DisplayClock.module.scss` (new), `src/components/game-hud/DisplayClock.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units only, `font-variant-numeric: tabular-nums` on clock container, no hardcoded `px` or raw hex, tokens from `07` variables.  
  - Component: Accept `DisplayClockProps`, recompute remaining ms continuously from anchored server timestamp (drift‑free across background tabs), display `H:MM:SS`/`MM:SS`/tenths below 10s, low‑time urgency border/icon cue (non‑color‑only), `prefers‑reduced‑motion` support (smooth vs. tick), accessible `aria-live` only at milestones (`1:00`, `0:10`, expired), coarse clock warnings only.  
- **Verify:** `npm run lint` → passes. Visual regression: tabular numerals prevent layout jitter.

### T-05: Create PlayerBar component

- **Status:** draft  
- **Covers:** AC‑1, AC‑3, AC‑6, AC‑8, AC‑9, AC‑12  
- **Files:** `src/components/game-hud/PlayerBar.module.scss` (new), `src/components/game-hud/PlayerBar.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, shared tokens from `07`, Presence badge indicators (`online`, `offline`, `unknown`) with accessible labels, non‑color‑only cues.  
  - Component: Accept `PlayerBarProps`, render self/opponent player bar with displayName, presenceStatus badge, captured pieces list, materialAdvantage `+N` badge, clock `DisplayClockProps`, `isTurn`, `isInCheck` indicators. Board flip stays strictly local (orientation toggle, no server state change). Spectator mode hides mutation controls.  
- **Verify:** `npm run lint` → passes. Accessibility: focus rings, high‑contrast badges, `aria-label` on badges.

### T-06: Create MoveList component

- **Status:** draft  
- **Covers:** AC‑1, AC‑4, AC‑6, AC‑9, AC‑10, AC‑13  
- **Files:** `src/components/game-hud/MoveList.module.scss` (new), `src/components/game-hud/MoveList.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, scrollable pane, current‑ply highlight, pinned‑to‑live indicator, no hardcoded `px` or raw hex.  
  - Component: Accept `MoveListProps`, render SAN move list with pair grouping from `groupMovesIntoPairs`, auto‑scroll to latest move only when user is already pinned to the live tail, historical ply selection puts `ChessBoard` in `readonly` mode with “Viewing move X — Return to live” banner, incoming live move during review updates badge/counter without force‑closing review.  
- **Verify:** `npm run lint` → passes. Vitest tests for pair grouping, ply review lock, auto‑scroll condition.

### T-07: Create CapturedPiecesTray component

- **Status:** draft  
- **Covers:** AC‑1, AC‑5, AC‑9, AC‑10, AC‑15  
- **Files:** `src/components/game-hud/CapturedPiecesTray.module.scss` (new), `src/components/game-hud/CapturedPiecesTray.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, tray sizing, `+N` material badge, no hardcoded `px` or raw hex.  
  - Component: Accept `CapturedPiecesProps`, render captured pieces via shared `pieceRenderer` with fallback to classic SVG, render `materialAdvantage` `+N` badge, pass `showRoleBadges` prop uniformly, zero Pokémon names/IDs/assets in Phase 1.  
- **Verify:** `npm run lint` → passes. Piece rendering test: fallback to SVG when custom renderer returns `null`.

### T-08: Create GameControls component

- **Status:** draft  
- **Covers:** AC‑1, AC‑6, AC‑7, AC‑10, AC‑12  
- **Files:** `src/components/game-hud/GameControls.module.scss` (new), `src/components/game-hud/GameControls.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, compact action bar, no hardcoded `px` or raw hex.  
  - Component: Accept `GameControlsProps`, render Resign (guarded confirmation dialog with focus trap, `Escape` cancels, focus returns to trigger), Abort (gated by `canAbortGame()` from `02`, hidden for spectators), Draw Offer/Accept/Decline (banner UI, auto‑clear on move played or offer declined), Board Flip (pure local UI pref without affecting seats), optional Rematch (disabled while terminal/resyncing), PGN Export (disabled while terminal).  
- **Verify:** `npm run lint` → passes. Confirmation dialog accessibility: focus trap, `Escape` cancel, focus restore.

### T-09: Create DrawOfferBanner component

- **Status:** draft  
- **Covers:** AC‑1, AC‑6, AC‑7, AC‑10, AC‑12  
- **Files:** `src/components/game-hud/DrawOfferBanner.module.scss` (new), `src/components/game-hud/DrawOfferBanner.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, banner styling, no hardcoded `px` or raw hex.  
  - Component: Accept `DrawOfferBannerProps`, show pending offer banner with Accept/Decline strictly to the *opponent* (offerer sees “Draw offer sent” pending state), auto‑clear immediately when a move is played or offer is declined/ended, reject self‑accept safely. Focus trap, `Escape` cancels, focus restored on close.  
- **Verify:** `npm run lint` → passes. Auto‑clear test: on move played, banner disappears.

### T-10: Create GameOverBanner component

- **Status:** draft  
- **Covers:** AC‑1, AC‑8, AC‑10, AC‑13, AC‑17  
- **Files:** `src/components/game-hud/GameOverBanner.module.scss` (new), `src/components/game-hud/GameOverBanner.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, game-over card styling, no hardcoded `px` or raw hex.  
  - Component: Accept `GameOverBannerProps`, render tailored headline and explanation for every `UnifiedTerminationReason` (`checkmate`, `stalemate`, `insufficient_material`, `threefold_repetition`, `fifty_move_rule`, `timeout`, `resignation`, `draw_agreement`, `aborted`, `abandonment`). `aborted` visually distinct from win/loss/draw. Include `Return to Lobby` + `New Game` (`Rematch` & `PGN export` deferred until `04`). Navigation back to `/`.  
- **Verify:** `npm run lint` → passes. Each termination reason renders distinct headline.

### T-11: Create ConnectionBanner component

- **Status:** draft  
- **Covers:** AC‑1, AC‑3, AC‑9, AC‑12, AC‑14  
- **Files:** `src/components/game-hud/ConnectionBanner.module.scss` (new), `src/components/game-hud/ConnectionBanner.tsx` (new)  
- **Change:**  
  - SCSS: `rem` units, warning strip styling, no hardcoded `px` or raw hex.  
  - Component: Accept `ConnectionBannerProps`, distinguish `live` (green), `reconnecting` (orange “Reconnecting…”), `resyncing` (orange “Resyncing… from Postgres”), `unauthorized` (red “Session expired – sign in to lobby”), manual “Retry Sync” button if repeated backoff attempts stall. Disable move submissions during non‑`live` states.  
- **Verify:** `npm run lint` → passes. State distinctions verified.

### T-12: Add unit & integration tests

- **Status:** draft  
- **Covers:** AC‑13, AC‑15, AC‑16  
- **Files:** `src/components/game-hud/__tests__/` (new test suite)  
- **Change:** Vitest + React Testing Library tests for all helpers and components per the test matrix in the spec:  
  - `formatClockDisplay` → hours/minutes/seconds, clamping at 0, low‑time threshold, untimed, coarse screen‑reader strings.  
  - `computeCapturedAndMaterial` → standard captures, en passant, pawn promotion material swing, balanced `+0` vs. `+N` advantage, custom `pieceRenderer` + `null` fallback.  
  - `groupMovesIntoPairs` & `resolveDisplayedSnapshot` → opening/odd/even plies, live vs. historical readonly lock, incoming live move while reviewing history.  
  - Display clock drift‑free recomputation from `serverNowMs` + hitting `00:00` triggers verifying/server `claimTimeout` rather than declaring local win.  
  - BFF‑before‑Broadcast and Broadcast‑before‑BFF deduplication scenarios.  
  - `STALE_TURN_VERSION` rollback + forced resync.  
  - `CLOCK_FLAGGED` & `RATE_LIMITED` feedback.  
  - Resign confirm guard (`Escape` cancels, focus returns) & Abort window gating.  
  - Draw offer lifecycle (offerer vs. receiver UI, auto‑cleared on move).  
  - Spectator mode hiding all mutation controls.  
  - Presence offline leaving clocks/game untouched.  
  - Reconnect/resync banner disabling moves and manual Retry Sync.  
  - Game‑over banner for every `UnifiedTerminationReason`.  
  - Board Flip orientation toggle.  
  - `aria-live` spam check (assert no per‑second announcements).  
  - Responsive desktop/mobile viewport checks.  
  - SCSS zero‑hex/zero‑px grep.  
  - Client‑bundle grep proving zero `SUPABASE_SECRET_KEY`.  
- **Verify:** `npm run test` → all tests pass. `npm run lint` → no errors. `npm run build` → compiles successfully.

## Blast Radius & Risks

- **Files touched:** ~15 new component directories with `.tsx`, `.module.scss`, and test files; 1 new types file; 1 new helpers file; modifications to `src/components/game-hud/` index/barrel exports.
- **Call sites / contracts impacted:** All routing paths into `/games/[gameId]`, all HUD composition slots in `GameShellPage`, `06-ui-board-and-controls` Board/PromotionPicker/CapturedPiecesTray integrations, `04-infra-move-and-match-bff` Server Action `submitMove` call sites, `05-infra-realtime-and-sync` sync state consumers.
- **Risks / approvals needed:**  
  - Ensure `pieceRenderer` prop threading does not break existing `06` Board/PromotionPicker renders (typed mock adapters for Wave 1).  
  - Verify `computeRemainingClock` drift‑free recomputation does not diverge from server authority across background tabs.  
  - Confirm idempotency key lifecycle handles all three arrival orderings without double‑apply or leaked state.

## Dependencies

- **Depends on:** `07-ui-lobby-and-routing` (plan-01 approved) providing the `/games/[gameId]` shell, `GameShellPage`, and App Router composition slots.  
- **Depends on:** `06-ui-board-and-controls` (plan-01 approved) providing `ChessBoard`, `PromotionPicker`, `PieceRenderer` types, `ClassicPieceRenderer` for fallback.  
- **Depends on:** `02-logic-clocks-and-outcome` providing `computeRemainingClock()`.  
- **Depends on:** `04-infra-move-and-match-bff` providing `submitMove` Server Action signature and `STALE_TURN_VERSION` / `MOVE_CONFLICT` / `CLOCK_FLAGGED` / `INVALID_MOVE` / `RATE_LIMITED` rejection types.  
- **Depends on:** `05-infra-realtime-and-sync` providing `game-sync.ts` state type (`live` | `reconnecting` | `resyncing` | `unauthorized`).

## Acceptance Criteria (same as spec, verified via this plan)

1. Clocks strictly display‑only (zero local flag adjudication, tabular numerals, untimed hidden, no 1 Hz `aria‑live` spam). ✓ T‑04
2. `submitMove` + Broadcast‑from‑DB race handles both arrival orders with zero double‑apply. ✓ T‑03
3. `STALE_TURN_VERSION` rolls back board and triggers canonical resync. ✓ T‑03
4. Ply review locks `ChessBoard` to `readonly` until returning live. ✓ T‑06
5. Captured pieces & material delta derive accurately (incl. promotion & en passant) and share `pieceRenderer` with zero Pokémon IDs/assets in Phase 1. ✓ T‑07
6. Spectators cannot see or trigger mutating controls. ✓ T‑05, T‑08, T‑11
7. Resign/Abort guards prevent accidental clicks. ✓ T‑08
8. Offline Presence never triggers forfeit UI. ✓ T‑05, T‑11
9. Reconnect/resync disables moves until synced. ✓ T‑03, T‑11
10. Every `UnifiedTerminationReason` renders clearly (`aborted` distinct from loss). ✓ T‑10
11. Board flip stays strictly local. ✓ T‑08
12. Accessible dialogs (focus trap, `Escape`, focus return) and keyboard navigation pass. ✓ T‑08, T‑09
13. Responsive mobile/desktop layout has zero horizontal overflow. ✓ T‑04 through T‑11 (all SCSS `rem`‑based)
14. SCSS grep confirms zero raw hex codes or hardcoded `px`. ✓ All T‑xx SCSS files
15. Strict TS with zero `any`. ✓ All type files
16. Zero `SUPABASE_SECRET_KEY` leaks in client bundles. ✓ T‑12 client‑bundle grep
17. Tests pass; diff scoped strictly to `08-ui-game-hud-and-feedback`. ✓ T‑12

## Calibration & Open Questions

All 12 calibration questions have been resolved and are documented in the spec — **no pending open questions** for this plan invocation. All decisions were approved as part of the `08-ui-game-hud-and-feedback` spec approval.

---