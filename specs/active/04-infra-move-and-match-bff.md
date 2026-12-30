---
slug: 04-infra-move-and-match-bff
status: draft
created: 2026-12-30
updated: 2026-12-30
---

# Server-Authoritative BFF Move/Match Lifecycle

## Objective
Define the server-authoritative Next.js 16 BFF mutation/query layer and atomic Postgres RPC contract for the complete match lifecycle (create, join, move, cancel/abort, resign, draw offers, timeout claims, and scheduled abandonment cleanup), reusing `01-logic-chess-core` and `02-logic-clocks-and-outcome` as the sole rules and clock engines.

## Sequence & Boundary Diagrams

### sequenceDiagram: Atomic Move Submission
```mermaid
sequenceDiagram
    participant C as Client
    participant SA as Server Action / Route Handler
    participant VA as @supabase/ssr Auth
    participant RPC as Postgres RPC (apply_chess_move)
    participant G as games Table
    participant M as moves Table
    participant CC as chess.js Engine
    participant CL as 02-logic-clocks-and-outcome

    C->>SA: submitMove(gameId, {from, to, promotion?}, expectedMoveNumber, idempotencyKey)
    SA->>VA: getServerSession() / verifyAuth()
    VA-->>SA: user (id, role)
    alt not seated / unauthenticated
        SA-->>C: {ok: false, error: {code: UNAUTHORIZED, message: "Not seated"}}
    else seated
        SA->>RPC: begin transaction
        RPC->>G: SELECT ... FOR UPDATE lock
        RPC->>M: check idempotency_key replay
        note right of RPC: if duplicate key → return cached result\n  without double-mutation
        RPC->>CC: validate move via 01-logic-chess-core\n  (threefold_repetition uses priorFens from M)
        RPC->>CL: adjudicateFlagFall / advanceClockOnMove
        RPC->>M: INSERT move (fen_after, clock_remaining_ms_after, uci, san, ply, color, promotion)
        RPC->>G: UPDATE games set fen=..., move_number=move_number+1,\n  active_color=..., clock columns, outcome,\n  termination_reason, ended_at, last_activity_at,\n  pgn=..., draw_offered_* cleared\n  WHERE move_number = expected_move_number\n  AND outcome = 'ongoing'
        note right of G: version conflict → return {ok: false,\n  error: {code: STALE_TURN_VERSION, currentMoveNumber}}
        RPC->>CL: clear any pending draw offer via 02-logic-clocks-and-outcome
        RPC-->>SA: canonical result {fen, moveNumber, clockState, status}
        SA-->>C: {ok: true, data: {...}}
        SA->>updateTag(): invalidate game/lobby cache tags
    end
```

### flowchart: Next.js 16 BFF Entry Points
```mermaid
flowchart TD
    subgraph Browser [Browser]
        direction TB
        BC[Browser Components] -->|HTTP POST| RH[Route Handlers: route.ts]
        BC -->|Server Action| SA[Server Actions]
        SA -->|updateTag()| C[Cache Invalidation]
    end
    subgraph Server [Server Authority]
        direction TB
        RH -->|auth + seat auth| SH[Server Handlers]
        SH -->|RPC / query| PG[Supabase Postgres]
        SA -->|validated input| SH
        SH -->|RPC / transaction| PG
    end
    style Browser fill:#e3f2fd,stroke:#311b92,stroke-width:2px
    style Server fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    proxy:::excluded -->|session refresh only| SH
    class proxy excluded
```

`proxy.ts` is excluded from move logic, DB queries, and seat authorization. It handles only Next.js session cookie refresh.

## Scope & Non-Goals

### In scope
- Server Action and Route Handler inventory & contracts, strict boundary input validation, seat/role authorization, atomic move submission pipeline, Postgres RPC definitions & transactional locking rules (conceptual SQL contracts—no migration files yet), idempotency replay handling, optimistic concurrency conflict responses, `updateTag()` / dynamic rendering rules, rate limiting & abuse controls, non-leaking error envelopes, and integration/concurrency test matrix.

### Out of scope
- Realtime private-channel RLS policies, Broadcast-from-DB triggers, ephemeral Broadcast, Presence (`05-infra-realtime-and-sync`), interactive chessboard or lobby UI components (`06`–`08`), hosting persistent WebSockets on Vercel Functions, and Pokémon piece-skin payloads or storage (`10-infra-piece-skin-storage`).

## Architectural & Security Constraints

### Zero Client Authority
Re-run `01-logic-chess-core` and `02-logic-clocks-and-outcome` strictly on the server against persisted Postgres state; never trust client-submitted FEN, PGN, legality flags, turn numbers, outcomes, or clock values.

### Threefold Repetition History
Because FEN alone lacks position history, the server move pipeline MUST supply prior position FENs from persisted `moves` (or replay history) when evaluating `threefold_repetition` via `01-logic-chess-core`.

### Vercel vs. Supabase Runtime Split
Keep all BFF handlers short-lived and stateless on Vercel (well under duration limits; zero persistent WebSocket fan-out).

### Next.js 16 BFF Split
Use **Server Actions** for app-internal UI mutations (calling `updateTag()` where immediate read-your-writes refresh is required) and **`route.ts` Route Handlers** for external callers, webhooks, cron/abandonment cleanup, or explicit HTTP cache/status contracts.

### Caching Safety
Keep active game reads, move mutations, lobby join checks, and player-authorized responses dynamic by default; never write user- or game-state-scoped responses into `'use cache'` (`cacheComponents: true`) entries.

### `proxy.ts` Restraint
Zero move validation, zero application DB queries, and zero granular seat authorization inside `proxy.ts`.

### Auth, Keys & RPC Hardening
Verify callers via `@supabase/ssr` server auth close to data access. Keep `SUPABASE_SECRET_KEY` strictly server-only (`server-only` guard; never `service_role` / `anon` legacy keys). Any `SECURITY DEFINER` Postgres RPC MUST specify a fixed `search_path`, use parameterized SQL only (no dynamic concatenation), and have explicit `REVOKE`/`GRANT` execution rules so untrusted clients cannot invoke privileged writes directly.

### Dependency Restraint
Prefer zero-dependency pure validators or platform primitives; if proposing a runtime schema library (e.g., `zod`), list it explicitly under **Calibration & Open Questions** for spec/plan approval before installation (Constitution Article VI.5).

### Phase 2 Isolation Seam
Move requests, lifecycle payloads, RPC parameters, and API responses MUST contain zero Pokémon IDs, sprite references, or visual theme data.

## BFF Surface & Endpoint Contracts

| Operation | Entry Point | Auth/Seat | Validated Input | Domain Calls (01/02) | Postgres RPC / Query | Cache Invalidation | Rate-Limit Bucket |
|---|---|---|---|---|---|---|---|
| `createGame` | Server Action / Route Handler | verified seat after create | time control, visibility, preferred color: white/black/random, optional invite setup | `validateTimeControl`, `createInitialClockState` | `create_game` | `updateTag('games', gameId)` | moves/game/creation |
| `joinGame` | Route Handler | seat claim race | game ID or invite token | `validateTimeControl` (if creating) | `join_game` | `updateTag('lobby')` | joins/game/user |
| `cancelWaitingGame` | Route Handler | creator only while no opponent | game ID | none | `cancel_or_abort_game` | `updateTag('lobby')` | — |
| `submitMove` | Server Action / Route Handler | seated player (white or black) | game ID, `{ from, to, promotion? }`, `expectedMoveNumber`, `idempotencyKey` | `01-logic-chess-core` legality/clock, `02-logic-clocks-and-outcome` flag/adjudication | `apply_chess_move` | `updateTag('game', gameId)` | moves per game/user |
| `abortGame` | Route Handler | seated player only | game ID | `canAbortGame()` from `02` | `cancel_or_abort_game` | `updateTag('game', gameId)` | — |
| `resignGame` | Route Handler | seated player only while ongoing | game ID | none | `resign_game` | `updateTag('game', gameId)` | — |
| `offerDraw` / `acceptDraw` / `declineDraw` | Route Handler | seated players only | game ID, action | `applyDrawOfferAction()` from `02` | `update_draw_offer` | `updateTag('game', gameId)` | draw offers per game |
| `claimTimeout` | Route Handler | seated player or eligible caller | game ID | `adjudicateFlagFall()` from `02` | `claim_timeout` | `updateTag('game', gameId)` | timeout claims |
| `GET /api/games/[gameId]` | Route Handler (optional) | public read / seated read | game ID | none (reads Postgres directly) | SELECT games, moves | dynamic by default | — |
| `GET /api/games/[gameId]/pgn` | Route Handler (optional) | authenticated seated | game ID | none | SELECT pgn from games | dynamic by default | — |
| `POST /api/cron/sweep-abandoned` | Route Handler | cron secret | none | `evaluateAbandonment()` from `02` | `sweep_abandoned_games` | `updateTag('lobby')` | cron frequency |

### Unified Typed BFF Response Envelope
- **Success:** `{ ok: true, data: <lean canonical result> }`
- **Error:** `{ ok: false, error: { code, message, conflictSnapshot? } }`

### Safe, Non-Leaking Error Codes
`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `STALE_TURN_VERSION`, `MOVE_CONFLICT`, `GAME_ALREADY_OVER`, `CLOCK_FLAGGED`, `INVALID_MOVE`, `ABORT_NOT_ALLOWED`, `DRAW_OFFER_INVALID`, `RATE_LIMITED`, `INTERNAL_ERROR`

## Atomic Move Pipeline & Postgres RPC Contracts

### submitMove Ordered Steps
1. **Enforce payload size & schema validation** — reject oversized or malformed inputs before any DB operation.
2. **Enforce rate limit** — check per-game and per-user buckets; return `RATE_LIMITED` with `Retry-After` when exhausted.
3. **Verify authenticated caller and active seat membership** — confirm `white_player_id` or `black_player_id` matches authenticated user; return `UNAUTHORIZED` / `FORBIDDEN` if seat mismatch.
4. **Load current canonical `games` row and ordered `moves` position history (`priorFens`)** — check idempotency replay before rejecting on stale turn version; read `priorFens` from last 3 moves for threefold repetition evaluation.
5. **Evaluate board state, clock elapsed time, and flag-fall via `02-logic-clocks-and-outcome`** — if already flagged at server `nowMs`, adjudicate timeout **before** adding increment and persist terminal state cleanly—never resurrect a flagged clock.
6. **Validate & apply move via `01-logic-chess-core`** — including `MISSING_PROMOTION`, `WRONG_TURN`, `GAME_ALREADY_OVER`, and `threefold_repetition` / `fifty_move_rule` checks using persisted `priorFens`.
7. **Advance active clock & clear any pending draw offer via `02-logic-clocks-and-outcome`**.
8. **Execute transactional Postgres RPC (`apply_chess_move`)**:
   - Lock `games` row (`SELECT ... FOR UPDATE`)
   - Check `idempotency_key` replay first (return canonical result without double-mutation)
   - Verify `move_number = expected_move_number` and `outcome = 'ongoing'`
   - Verify server timestamp consistency against deadline (re-adjudicate if `nowMs` in handler exceeds RPC commit timestamp by configurable margin)
   - Insert into `moves` (fen_after, uci, san, ply, color, promotion, clock_remaining_ms_after)
   - Update `games` (`fen`, `active_color`, `move_number = move_number + 1`, clock columns, `outcome`, `termination_reason`, `ended_at`, `draw_offered_*` cleared, `last_activity_at`, `updated_at`, and `pgn` if stored per `03`)
   - Return canonical result
9. **Trigger `updateTag()` for affected game/lobby cache tags** (if any tagged reads exist) and return lean canonical result.

### Conceptual RPC Contracts
| RPC Name | Signature (conceptual) | Locking Guard | Invariants | Failure Codes |
|---|---|---|---|---|
| `create_game` | `(time_control, visibility, created_by, preferred_color?) -> game` | `SELECT ... FOR UPDATE on games` | `white_player_id IS NULL OR black_player_id IS NULL` | `VALIDATION_ERROR`, `RATE_LIMITED` |
| `join_game` | `(game_id, idempotency_key, player_id) -> game` | `SELECT ... FOR UPDATE on games` | exactly one seat filled; `status = 'ongoing'` | `FORBIDDEN` (full), `STALE_TURN_VERSION` |
| `cancel_or_abort_game` | `(game_id, actor_id) -> game` | `SELECT ... FOR UPDATE on games` | `canAbortGame()` from `02` satisfied; no opponent joined for `cancelWaitingGame` | `FORBIDDEN`, `ABORT_NOT_ALLOWED` |
| `resign_game` | `(game_id, resigning_color) -> game` | `SELECT ... FOR UPDATE on games` | `isOver = false` | `GAME_ALREADY_OVER` |
| `update_draw_offer` | `(game_id, offer_state, action) -> game` | `SELECT ... FOR UPDATE on games` | max one pending offer; auto-clears on move or `clear_on_move` | `INVALID_DRAW_OFFER`, `CANNOT_ACCEPT_OWN_DRAW_OFFER`, `NO_PENDING_DRAW_OFFER` |
| `claim_timeout` | `(game_id, player_id) -> game` | `SELECT ... FOR UPDATE on games` | `adjudicateFlagFall()` from `02`; flag not already resolved | `CLOCK_FLAGGED`, `ALREADY_CLAIMED` |
| `sweep_abandoned_games` | `(threshold_ms, cron_secret) -> { closed, active }` | `pg_cron` or Vercel Cron auth | `evaluateAbandonment()` from `02`; timed only; `>=` vs `<` boundary | `RATE_LIMITED` (bad secret), `INTERNAL_ERROR` |

### Race Window & Timestamp Consistency
Explicitly note the race window between reading `nowMs` in the Next.js handler and committing in Postgres. The RPC guards against stale-timestamp acceptance by:
- Verifying `move_number = expected_move_number` as the primary concurrency guard (stale turn = conflict)
- Re-adjudicating clock flags against server commit timestamp, not handler-passed `nowMs`
- Using `move_number` check as the authoritative conflict detector (FEN-based threefold requires priorFens from moves table, which is transactionally consistent)

### Compatibility with `05-infra-realtime-and-sync`
Committed updates on `games`/`moves` must produce deterministic single-row/atomic transitions so future Broadcast-from-DB triggers fire cleanly without duplicate or half-applied events. Each `apply_chess_move` transition is a single `games` row update with `move_number` increment and `last_activity_at` update—no partial state.

## Rate Limiting, Abuse Controls & Error Handling

### Logical Rate-Limit Tiers
- **Moves per game/user** — sliding window (e.g., 20 moves per 30s per game, 100 moves per 5 min per user)
- **Game creation** — per-user per-hour limit
- **Invite joins** — per-invite-token per-hour limit
- **Draw offers** — per-game per-hour limit
- **Timeout claims** — per-game per-cooldown limit
- **Cron endpoint** — authentication via timing-safe secret comparison (`CRON_SECRET`); missing/invalid secret → `FORBIDDEN`

### Strict Payload Size Caps
- Move input: max 64 bytes (game ID UUID + `{from,to,promotion?}` + expectedMoveNumber + idempotencyKey)
- Game ID: UUID v4 format only (36 chars)
- Invite token: SHA-256 hash length (64 chars hex), validated against `invite_token_hash` in `games` table
- SAN/UCI: chess.js constrained formats

### Non-Leaking Error Guarantees
- No stack traces, SQL errors, RLS internals, invite token hashes, or opponent private identifiers leak in client responses or logs.
- Error messages are user-safe, code-only, and localized to the defined error code set.
- `conflictSnapshot` (when included) contains only `{fen, moveNumber, clockState, status}` — no player IDs, no auth cookies, no secrets.

### Structured Server-Side Audit Logging (safe fields)
- `safeGameId` (uuid, hashed or truncated if needed)
- `errorCode` (from defined set)
- `latencyMs` (handler-to-RPC duration)
- `requesterSeat` (white/black/spectator/outsider — no player IDs in logs)
- `timestamp` (ISO8601, no auth cookies or secrets)

## Acceptance Criteria
1. Every mutation rejects unauthenticated/wrong-seat/oversized/malformed inputs with non-leaking errors.
2. Concurrent moves with identical `expected_move_number` result in exactly one accepted move and one conflict without corrupting `games` or `moves`.
3. Duplicate `idempotency_key` retries never double-insert or double-advance clocks; second retry returns canonical result from replay.
4. Move arriving after flag-fall records timeout rather than accepting the move; increment is never added to a flagged clock.
5. Threefold repetition is evaluated against persisted history (`priorFens` from `moves` table).
6. Two simultaneous `joinGame` requests claim the open seat at most once (idempotency key or row-level lock).
7. Cron endpoint rejects missing/invalid secrets with `FORBIDDEN` and non-leaking response.
8. `SECURITY DEFINER` RPCs lock `search_path` and deny unauthorized direct execution; zero `SUPABASE_SECRET_KEY` leaks to client bundles.
9. Zero WebSocket hosting in Next.js routes; strict TypeScript compilation (`strict: true`); diff scoped strictly to `04-infra-move-and-match-bff`.
10. All mutations are idempotent with respect to `idempotency_key`; game state after duplicate retry is indistinguishable from single execution.

## Integration & Security Test Matrix

| Test Category | Description |
|---|---|
| **Unauthenticated/outsider/spectator mutation rejections** | Verify all mutation endpoints reject without auth/with wrong seat |
| **White moving on Black's turn** | Returns `WRONG_TURN`; clock not advanced |
| **Concurrent double-move race** (same `expected_move_number`, distinct `idempotency_key`) | Exactly one accepted; one `MOVE_CONFLICT`; no state corruption |
| **Duplicate retry** (same `expected_move_number`, same `idempotency_key`) | Idempotent replay; canonical result; no double advance |
| **Concurrent `joinGame` race** for single open seat | At most one successful seat claim; other returns `FORBIDDEN` |
| **Move submitted after flag-fall** | Timeout adjudicated before increment; clock not resurrected |
| **Legal move triggering checkmate / stalemate / threefold repetition** (via persisted `priorFens`) / fifty-move rule | Correct `UnifiedTermination`; `BoardStatus` invariant |
| **Abort inside vs. outside window** | Inside: succeeds per `canAbortGame()`; outside: `ABORT_NOT_ALLOWED` |
| **Resignation & post-game mutation rejection** | Post-game moves/draws/aborts rejected; game state preserved |
| **Draw-offer lifecycle** (self-accept rejected, cleared on move, accept ends game cleanly) | Correct state transitions per `applyDrawOfferAction()` |
| **Abandonment sweep Route Handler** (missing/bad secret denied, expired games closed, active games untouched) | Correct filtering; `RATE_LIMITED` / `FORBIDDEN` on bad secret |
| **Rate-limit exhaustion returning `RATE_LIMITED`** | Correct status code; `Retry-After` header |
| **Invalid schema / extra unexpected fields / oversized payloads** | Rejected at boundary; `VALIDATION_ERROR` |
| **Client-bundle grep proving `SUPABASE_SECRET_KEY` never ships client-side** | Build-time verification; zero hits in dist output |

## Calibration & Open Questions
List crisp decision items requiring human sign-off before marking `approved`:

1. **Input validation library:** Add `zod` (requires spec/plan justification per Article VI.5) or write lightweight zero-dependency TypeScript boundary validators?
2. **RPC execution boundary:** Call privileged Postgres RPCs exclusively from server code using `SUPABASE_SECRET_KEY` (with `REVOKE EXECUTE` from `anon`/`authenticated`), OR grant `EXECUTE` to `authenticated` on `SECURITY DEFINER` RPCs that check `auth.uid()` internally?
3. **Authoritative move timestamp:** Use Postgres `clock_timestamp()` inside the RPC (with a drift check / re-adjudication against Next.js pre-check) vs. trusting Next.js `nowMs` passed into the RPC?
4. **Idempotency key convention:** Client-generated UUIDv4 per user action (persisted across retries of the same move) vs. deterministic tuple?
5. **Conflict response payload:** Return only `{ code: 'STALE_TURN_VERSION', currentMoveNumber }` (prompting caller to refetch) or include the compact canonical snapshot (`fen`, `moveNumber`, `clockState`, `status`) to save a round trip?
6. **Rate-limit backing store:** Managed Redis/Upstash (requires new dependency/service approval), Postgres-backed counter/window table, or Vercel Firewall / WAF rules (noting serverless in-memory limits are not durable across instances)?
7. **Abandonment sweep scheduling:** Vercel Cron Jobs calling `POST /api/cron/sweep-abandoned` (with `CRON_SECRET` — noting plan frequency limits) vs. Supabase `pg_cron` calling the RPC directly inside Postgres?
8. **Read/resync endpoint:** Expose `GET /api/games/[gameId]` Route Handler as the canonical JSON snapshot endpoint (shared with `05-infra-realtime-and-sync`), or keep initial/reconnect reads strictly in Server Components / Server Actions?
9. **PGN export & rematches:** Include `GET /api/games/[gameId]/pgn` and rematch-creation action (linking `rematch_of_game_id`?) in Phase 1 or defer?
10. **Carry-over from `01`–`03`:** Surface any still-open decisions from Specs `01`, `02`, and `03` that block RPC or action signatures (e.g., anonymous guests vs. registered accounts, stored vs. computed `pgn`, automatic vs. claimable repetition/50-move draws, timeout vs. insufficient mating material, clock start rule & lag grace buffer, invite token format).

---

**File location:** `specs/active/04-infra-move-and-match-bff.md`  
**Status:** `draft` — awaiting user review and sign-off on Calibration & Open Questions  
**Next step:** User explicitly approves spec with empty `Open Questions` → invoke `plan` skill → moves spec to `approved` → plan skill writes `plan-*.md` → moves spec to `planned`.