---
slug: pokemon-chess
plan-id: plan-05
status: approved
covers: [AC-8, AC-13, AC-24]
supports: [AC-2, AC-3, AC-5, AC-14, AC-17, AC-18, AC-19, AC-20, AC-21, AC-22, AC-23]
depends-on: plan-04
created: 2026-12-28
updated: 2026-12-28
---

# Plan 05: Online PvP Gameplay, Server-Authoritative Moves, Abandonment, and E2E

## Scope & Boundaries
- **Delivers:** The PvP game page for host and guest from the standard starting position, a server-authoritative move API reusing the plan-01 rules adapter, an atomic append-move RPC, Realtime state synchronization/refetch, Pokemon/classic board rendering with both sides' assignments and side chips, turn/check/checkmate/draw result lock, in-game leave/refresh/close abandonment with remaining-player notification and no rejoin, and full two-browser Playwright tests.
- **Out of scope for this plan:** Room creation, join codes, assignment validation, lobby page, and lobby leave (plan-04); catalog seeding and setup picker (plan-03); AI (plan-02); rules core (plan-01); clocks/undo/resign/draw offers and any reconnect/resume (spec Non-Goals). **Versus-AI mode and associated AI opponent behavior have been removed from this feature set.**
- **Stack / Agent note:** Next.js 16 App Router + Supabase cloud + Realtime under `nextjs-developer`. Migration `0003_pvp_gameplay.sql` is applied by the user in the Supabase SQL editor. Playwright Chromium is installed once during implementation; E2E needs `.env.local` and cloud migrations `0001`-`0003`.

## Calibrated Decisions
- **Server-authoritative moves (AC-8, supports AC-17..AC-23; AC-24):** `POST /api/rooms/[code]/move` authenticates the caller, loads the room/players, verifies participant + `playing` status + seat/turn (host White on even move counts, guest Black on odd), replays `rooms.moves` through plan-01 `ChessGame.fromMoves`, and applies the move through `ChessGame.move`. All rules (legality, self-check, turn, promotion, game-over, repetition) stay in the plan-01 adapter; neither SQL nor UI reimplements chess. Errors return 409/422 codes and never mutate the room.
- **Atomic append (AC-8, AC-24; supports AC-17..AC-23):** Migration `0003` adds service-role-only `append_room_move(p_room_id, p_user_id, p_move, p_expected_count, p_next_status, p_result)` which row-locks the room, rechecks `playing`, participant seat/turn parity, and `p_expected_count = jsonb_array_length(moves)`, appends the move, and sets `finished`/`result`/`ended_at` when checkmate or draw is reached. Conflicts return `stale_state`/`not_your_turn`/`game_over` with no mutation, preventing duplicate or lost moves under double-submit/concurrency. Result values are `'w' | 'b' | 'draw' | null`.
- **Game start and orientation (AC-8):** Lobby Start from plan-04 sets status `playing`; both clients navigate to `/pvp/[code]/game` on the status change. The game page accepts only participants; `waiting`/`ready` redirect to the lobby; missing/ended/closed/abandoned rooms render terminal states or return home, never a resume path. With `moves = []` the position is the standard starting position, host is White and moves first, guest is Black; each viewer sees their own side at the bottom.
- **State sync (AC-8, AC-13, AC-24):** Reuse plan-04 `usePvpRoom(code, { scope: 'game' })`: initial `GET /api/rooms/[code]` snapshot, Postgres Changes on the room/player rows trigger authoritative refetch, heartbeat every 5s, and game-scope Presence channel with pagehide keepalive leave. Client replays `room.moves` with the shared rules adapter for rendering only; no optimistic permanent move state — if the move API returns a conflict the client refetches and shows the authoritative board. Lobby-scope presence ignores `playing`, so the start navigation does not abandon the game.
- **Rendering (supports AC-2, AC-3, AC-5, AC-14):** Reuse plan-03 `ChessBoard`/`PokemonPiece`/`PlayerStrip` and catalog context with both sides' `PieceAssignments` from room state. Pokemon display shows each piece's assigned sprite plus White/Black side chip (even when both players chose the same Pokemon) and generic White/Black player markers, never Pokemon avatars. Classic display shows classic glyphs and no Pokemon artwork. Display/assignments never enter rules logic.
- **Abandonment (AC-13):** Leaving, refreshing, or closing the page during `playing` uses the plan-04 mechanisms: pagehide keepalive self-leave, Presence fallback (`leaveRoom` with `target:'opponent'` for a previously seen opponent leaving), and >20s heartbeat expiry; `leave_room` transitions `playing → abandoned`. The remaining client receives the Realtime change/refetch, shows an abandonment notice, locks the board, cannot move, and the code cannot rejoin/resume. A refresh cannot resume because a new page/anon session is not an active room participant and abandoned/closed rooms reject state/join.
- **Result lock (AC-24):** Checkmate sets `finished` + winner result (`w`/`b`), draws set `finished` + `draw`; both players see the result, board input is disabled, and the move API rejects every later attempt. Abandoned/closed rooms also reject moves and keep the final board unchanged.
- **E2E (AC-8, AC-13, AC-24):** Playwright uses two isolated browser contexts against the real app + cloud Supabase, reusing plan-04 helpers, to start from the lobby, play a complete game to checkmate (Fool's mate), verify result lock/code invalidation, and verify in-game abandonment for guest close and host refresh.
- **Vercel:** All game state is in Postgres; API routes are stateless; Realtime pushes changes; no SSE or in-memory state.

## Grounded Context & Reuse
- **Inspected files:** `constitution.md`, `specs/active/pokemon-chess/spec.md`, `specs/active/pokemon-chess/plan-01-foundation-rules.md`, `specs/active/pokemon-chess/plan-02-ai-classic-game.md`, `specs/active/pokemon-chess/plan-03-pokemon-display.md`, `specs/active/pokemon-chess/plan-04-online-pvp-lobby.md`; no app code exists on disk yet (verified).
- **Reused helpers/patterns:** Planned (UNVERIFIED on disk until prior plans run): plan-01 `ChessGame`/`GameSnapshot`/move error codes; plan-02 `GameStatus.tsx`; plan-03 `ChessBoard.tsx`, `PokemonPiece.tsx`, `PlayerStrip.tsx`, `PokemonCatalogProvider`, `PieceAssignments`; plan-04 `use-pvp-room.ts` (`scope:'game'`), `room-api-client.ts`, `require-user.ts`, `src/server/pvp/rooms.ts`, `rooms`/`room_players` + RPCs, `e2e/helpers/pvp.ts`. `rooms.moves` and `rooms.result` exist from plan-04.
- **Assumptions (if any):** Migrations `0001`-`0003` applied, env vars set, Supabase Anonymous Sign-Ins + Realtime enabled, Playwright Chromium installed. All listed new/modified app paths and commands (`test:unit`, `test:integration`, `test:e2e`) are UNVERIFIED until plans 01-04 and this plan execute.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C["constitution.md (verified)"] -. governs .-> S["specs/active/pokemon-chess/spec.md (verified)"]
  S -. "no implementation" .-> E["No app, manifest, tests, or code (verified)"]
```
Only docs and plans exist on disk; plan-01..04 artifacts are planned, not yet verified.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  GAMEPAGE["src/app/pvp/[code]/game/page.tsx [NEW T-04]"] --> PVPGAME["src/components/pvp/PvpGame.tsx [NEW T-04]"]
  PVPGAME --> GAMEHOOK["src/lib/pvp/use-pvp-game.ts [NEW T-03]"]
  PVPGAME --> BOARD["ChessBoard + PokemonPiece + PlayerStrip [UNCHANGED plan-03]"]
  PVPGAME --> STATUS["GameStatus.tsx [UNCHANGED plan-02]"]
  GAMEHOOK --> ROOMHOOK["use-pvp-room.ts scope game [UNCHANGED plan-04]"]
  GAMEHOOK --> RAPI["room-api-client.ts submitMove [MOD T-03]"]
  GAMEHOOK --> RULES["src/lib/chess/chess-game.ts [UNCHANGED plan-01]"]
  RAPI --> MOVEROUTE["src/app/api/rooms/[code]/move/route.ts [NEW T-02]"]
  MOVEROUTE --> AUTHN["require-user.ts [UNCHANGED plan-04]"]
  MOVEROUTE --> MOVESVC["src/server/pvp/moves.ts [NEW T-02]"]
  MOVESVC --> RULES
  MOVESVC --> RPC["append_room_move RPC + result rule [NEW T-01]"]
  RPC --> DB["Supabase rooms + moves JSONB [MOD plan-04 + T-01]"]
  ROOMHOOK --> DB
  E2E["e2e/pvp-game.spec.ts [NEW T-05]"] -. drives .-> GAMEPAGE
```
Moves flow client → API route → server move service → plan-01 rules → atomic RPC → Postgres; both clients learn results via Realtime refetch through the shared room hook. Rules stay in plan-01; rendering reuses plan-03; room model/RPCs extend plan-04.

### Data Flow — Current
```mermaid
flowchart TD
  N["No existing flow (new capability; verified docs only)"] --> X["No runtime behavior"]
```
No existing flow (new capability).

### Data Flow — Proposed
```mermaid
flowchart TD
  A["Lobby Start (plan-04): status playing -> both navigate game page [T-04]"] --> B["usePvpRoom scope game: state + Realtime + presence/heartbeat [T-03]"]
  B --> C["usePvpGame replays room.moves via ChessGame: standard start, host White first, guest Black [T-03 / AC-8]"]
  C --> D["Viewer sees own side at bottom; assigned Pokemon sprites + White/Black chips; generic markers [UNCHANGED plan-03]"]
  D --> E["Current player selects a move -> submitMove POST /api/rooms/[code]/move [T-02/T-03]"]
  E --> F["requireUser + moves service checks participant, status, seat/turn, legality via replay [T-02]"]
  F -->|illegal, out-of-turn, promotion missing, ended| E1["409/422 -> refetch authoritative state; board unchanged (AC-17, AC-18, AC-24)"]
  F -->|valid ongoing| G["append_room_move locks row, checks expected count, appends move [T-01]"]
  F -->|valid checkmate or draw| H["append_room_move sets finished + result + ended_at [T-01]"]
  G --> I["Postgres Changes -> both clients refetch; turn passes [T-03]"]
  H --> J["Both see result; board locked; later moves rejected (AC-19, AC-20, AC-24)"]
  I --> D
  D --> K["pagehide keepalive / game presence leave / stale heartbeat -> leave RPC -> abandoned [plan-04 + T-05]"]
  K --> L["Remaining player notified; board locked; no rejoin (AC-13)"]
```
Server-authoritative move validation plus atomic append prevents illegal/duplicate moves; both clients converge through authoritative refetch; abandonment uses the plan-04 leave mechanisms in game scope.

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
Plan-05 depends on plan-04 and reuses the rules adapter from plan-01 and display rendering from plan-03.

## Blast Radius & Risks
- **Files touched:** 3 existing files modified (`src/server/pvp/rooms.ts`, `src/lib/pvp/room-api-client.ts`, `e2e/helpers/pvp.ts`); 11 new files (migration `0003`, move service/route, gameplay hook, game page, `PvpGame` component, unit/integration tests, E2E spec). `use-pvp-room.ts` is reused unchanged with `scope:'game'`.
- **Call sites / contracts impacted:** Move API `{move}` request / `{error}` responses, `usePvpGame` return shape, `rooms.moves`/`status`/`result` semantics, and RPC `append_room_move` are the PvP gameplay contract. Public REST/UI contracts from plan-04 remain compatible.
- **Risks / approvals needed:**
  - **Explicitly approved in calibration:** migration `0003_pvp_gameplay.sql` adds the service-role-only `append_room_move` RPC and result constraint; result values `w|b|draw|null`. No new npm packages.
  - Double-submit/concurrent move races are closed by the row-locked RPC with expected move count; tests cover stale count, wrong seat/turn, ended rooms, and multiple callers.
  - Realtime RLS and presence behavior rely on plan-04's policies/hook and cloud project settings; E2E proves the real two-browser path. If Presence is delayed, heartbeat expiry (20s) still abandons.
  - Pagehide keepalive works on normal refresh/close; hard crashes rely on Presence/heartbeat expiry. No reconnect, resume, or saved games are added.
  - E2E depends on cloud Supabase envs, applied migrations `0001`-`0003`, and Chromium; it creates only transient test rooms and may take longer due to two browser contexts and abandonment timings.

## Dependencies
- **Depends on:** `plan-04` — must finish before this plan starts; cloud migrations `0001`-`0003`, env vars, and Playwright Chromium are required for integration/E2E.

## Tasks (Implementation Slices)

### T-01: Gameplay migration - atomic append_room_move RPC and result constraint
- **Status:** done
- **Covers:** AC-8, AC-24
- **Files:** `supabase/migrations/0003_pvp_gameplay.sql` (new), `src/server/pvp/__tests__/gameplay-migration.integration.test.ts` (new)
- **Change:** Migration adds/validates the `rooms.result` constraint (`w|b|draw|null`) and service-role-only JSONB-returning function `append_room_move(p_room_id uuid, p_user_id uuid, p_move jsonb, p_expected_count int, p_next_status text, p_result text default null)`. Under `SELECT ... FOR UPDATE` it verifies room `playing`, caller is a participant, seat matches turn parity (`jsonb_array_length(moves) % 2 = 0` host/White, else guest/Black), expected count matches current length, and `p_next_status` is `playing` or `finished` (with result required for `finished`); it appends the move and updates status/result/ended_at atomically, returning the room state or typed error (`stale_state`, `not_your_turn`, `game_over`, `not_participant`). Failures leave the room untouched. Integration test creates/joins/starts rooms via plan-04 RPCs, verifies host-first/guest-second appends, stale-count and wrong-seat and nonparticipant and finished rejections, and result/status mapping; deletes only its own test rooms.
- **Verify:** `npm run test:integration -- src/server/pvp/__tests__/gameplay-migration.integration.test.ts` -> passes against the cloud project after migration `0003` is applied.

### T-02: Server move service and move API route
- **Status:** done
- **Covers:** AC-8, AC-24
- **Files:** `src/server/pvp/rooms.ts` (modify: export room-load/state helpers needed by moves), `src/server/pvp/moves.ts` (new), `src/app/api/rooms/[code]/move/route.ts` (new), `src/server/pvp/__tests__/moves.test.ts` (new)
- **Change:** Failing tests first with fake DB/RPC and the real plan-01 rules adapter. `submitRoomMove(userId, code, rawMove)` validates the payload shape, loads the room/players (applying lazy expiry), checks participant, `playing` status, caller seat vs move-count parity, then builds `ChessGame.fromMoves(room.moves)` and applies `game.move(seatColor, move)` so all legality/self-check/turn/promotion/game-over rules come from plan-01. Rules errors map to typed 409/422 responses without mutation. From the resulting snapshot it computes `nextStatus` (`finished` on checkmate/draw, else `playing`) and `result` (`w`/`b`/`draw`), then calls `append_room_move` with the expected move count; RPC conflicts map to `stale_state`/`not_your_turn`/`game_over` 409 and the route returns `{error: code}`. The Next 16 route awaits `params: Promise<{code}>`, authenticates via plan-04 `requireUser`, and returns the updated state (or error). Tests cover host White first / guest Black, promotion moves, illegal/self-check/out-of-turn rejection (AC-17, AC-18), checkmate/draw result mapping (AC-19, AC-20), stale double-submit, nonparticipant, waiting/abandoned/finished rejection (AC-24).
- **Verify:** `npm run test:unit -- src/server/pvp/__tests__/moves.test.ts` -> all tests pass.

### T-03: Client gameplay hook and move API wrapper
- **Status:** done
- **Covers:** AC-8
- **Files:** `src/lib/pvp/room-api-client.ts` (modify: add `submitMove`), `src/lib/pvp/use-pvp-game.ts` (new), `src/lib/pvp/__tests__/use-pvp-game.test.ts` (new)
- **Change:** Failing tests first with fake room hook/API and the real plan-01 rules adapter. `usePvpGame(code)` calls `usePvpRoom(code, { scope: 'game' })`, derives `viewerColor` from `state.you.role` (host = w, guest = b), and replays `state.room.moves` through `ChessGame.fromMoves` to expose `snapshot` (standard starting position for empty moves, turn/check/status/result), plus `display`, both sides' `pieceAssignments`, role, room status, `abandoned`/`closed`, error, `submitting`, `submitMove(input)`, and `refresh`. `submitMove` only calls the API when status is `playing`, it is the viewer's turn, and no submission is in flight; it never mutates the local snapshot pessimistically. On success it refetches/uses returned authoritative state; on 409/422 it exposes the error code, refetches, and leaves the snapshot authoritative (unchanged on rejection). Tests cover host White first/guest Black at empty moves, replay after moves, promotion forwarding, wrong-turn/no-submit, error+refetch unchanged, and finished/abandoned/closed locked state.
- **Verify:** `npm run test:unit -- src/lib/pvp/__tests__/use-pvp-game.test.ts` -> all tests pass.

### T-04: PvP game page and game UI with result/abandonment lock
- **Status:** done
- **Covers:** AC-8, AC-13, AC-24
- **Files:** `src/app/pvp/[code]/game/page.tsx` (new), `src/components/pvp/PvpGame.tsx` (new), `src/components/pvp/__tests__/PvpGame.test.tsx` (new)
- **Change:** Failing RTL tests first with mocked `usePvpGame`/router. Next 16 page awaits `params: Promise<{code}>` and renders `<PvpGame code={code}/>`. `PvpGame` loads room state; it reads the catalog context only when the room display is Pokemon so classic never blocks on catalog loading. Loading/error states; nonparticipant/unknown room shows error + home link; `waiting`/`ready` redirects to `/pvp/[code]` lobby; `playing` renders the board and status; `finished` shows the checkmate/draw result to both; `abandoned` shows an opponent-left/game-abandoned notice and no reconnection; `closed` shows a closed-room notice. While playing, `ChessBoard` receives display, both sides' `pieceAssignments`, catalog (Pokemon only), `viewerColor` (host = White at bottom; guest = Black at bottom), and `onMove=submitMove`; `GameStatus` shows turn/check; `PlayerStrip` shows generic White/Black markers with no Pokemon avatars. Pokemon display shows assigned sprites + White/Black chips even if both sides chose the same Pokemon; classic shows glyphs with no Pokemon artwork. When status is `finished`/`abandoned`/`closed`, board selection/moves are disabled and any attempted move is not submitted (AC-24); during `playing` a server rejection shows the error while the board stays authoritative. Tests cover orientation, board lock, result/abandoned/closed notices, error states, and no move submission when locked.
- **Verify:** `npm run test:unit -- src/components/pvp/__tests__/PvpGame.test.tsx` -> all tests pass.

### T-05: Two-browser Playwright game E2E - start, moves, checkmate lock, abandonment
- **Status:** done
- **Covers:** AC-8, AC-13, AC-24
- **Files:** `e2e/helpers/pvp.ts` (modify: add start/join-lobby/move helpers), `e2e/pvp-game.spec.ts` (new)
- **Change:** Failing E2E first against the running app + cloud Supabase. Use two isolated browser contexts and plan-04 helpers to create/join a Pokemon room with the same six assignments on both sides, verify lobby Start from host, and assert both land on `/pvp/[code]/game` with host White and guest Black orientations, 32 assigned Pokemon sprites, White/Black side chips on every piece, generic side markers, and no Pokemon player avatars. Play Fool's mate through the UI (host f2-f3, guest e7-e5, host g2-g4, guest d8-h4): both contexts show checkmate/Black wins, the board locks, further clicks make no move, a direct further move request is rejected, and a third context cannot join with the finished code. Second test: create/join/start a room, make one move, close the guest page with `page.close({ runBeforeUnload: true })` so `pagehide` fires (if headless close skips `pagehide`, the Presence/heartbeat-expiry fallback must still abandon within the wait budget); host sees the abandoned notice, locked board, no further move, code rejected (AC-13). Third short case: host refreshes during a game (`page.reload()` fires `pagehide`) and guest sees the symmetric abandonment/lock/code invalidation. Runs against the cloud project with migrations `0001`-`0003` applied and Chromium installed once (`npx playwright install chromium`); creates only transient test rooms.
- **Verify:** `npm run test:e2e -- e2e/pvp-game.spec.ts` -> all two-browser gameplay and abandonment tests pass against the cloud Supabase project.

## Open Decisions