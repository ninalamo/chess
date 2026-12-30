---
slug: infra-realtime-and-sync
status: approved
created: 2025-12-30
updated: 2025-12-30
---

# Infra Realtime and Sync

## Objective
Define the Supabase Realtime channel topology, private-channel RLS authorization, Broadcast from Database fan-out triggers for committed state transitions, ephemeral client Broadcast signals, advisory Presence tracking, and deterministic Postgres reconnect/resync protocol—keeping persistent WebSockets entirely off Vercel Functions. All content is conceptual — no generated migration files or `src/` implementation yet.

## Architecture & Sequence Diagrams
```mermaid
flowchart TD
    subgraph Vercel ["Vercel / Next.js (Stateless BFF)"]
        direction TB
        RB[Route Handlers / Server Actions] -->|canonical reads| PG[Supabase Postgres]
        RB -->|session refresh| PT[proxy.ts]
    end
    subgraph Browser ["Browser (Direct WebSocket)"]
        direction TB
        BC[Browser Components] -->|private: true channel| RC[Realtime Client]
        RC -->|Subscribe| CT["game:&lt;gameId&gt;"]
        CT -->|Receive Broadcast| BC
        CT -->|Receive Presence| BC
    end
    subgraph Supabase [Supabase Platform]
        direction TB
        CT -->|WAL-backed Broadcast| BR[Broadcast from DB Trigger]
        PG -->|Changes / Replication| BR
    end
    style Vercel fill:#e3f2fd,stroke:#311b92,stroke-width:2px
    style Browser fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style Supabase fill:#e1f5fe,stroke:#0b5394,stroke-width:2px
```

```mermaid
sequenceDiagram
    participant Browser
    participant BFF as Vercel BFF
    participant Postgres
    participant Realtime as Supabase Realtime
    
    %% Initial mount
    Browser->>BFF: GET /api/games/[gameId] (snapshot + FEN + clock state)
    BFF->>Postgres: SELECT with seat auth
    Postgres-->>BFF: game state + FEN + clock data
    BFF-->>Browser: initial snapshot + buffer reset
    Browser->>Realtime: subscribe game:<gameId> (private: true)
    Realtime-->>Browser: ACK + initial move_committed events (if any)
    
    %% Move commit flow
    Browser->>BFF: POST /api/moves (UCI/SAN move)
    BFF->>Postgres: INSERT INTO moves + UPDATE games (atomic RPC)
    Postgres->>Postgres: AFTER INSERT trigger fires
    Postgres->>Realtime: Broadcast from DB (move_committed payload)
    Realtime->>Browser: move_committed event (private channel)
    Browser->>Browser: buffer event, reconcile with local moveNumber
    
    %% WebSocket drop / tab resume
    alt WebSocket drop
        Browser->>Browser: channel TIMED_OUT / CHANNEL_ERROR
        Browser->>BFF: GET /api/games/[gameId] (resync snapshot)
        BFF->>Postgres: SELECT with seat auth
        Postgres-->>BFF: canonical state
        BFF-->>Browser: resync + buffer clear
        Browser->>Realtime: resubscribe game:<gameId> (private: true)
    end
    
    %% Out-of-order / gap recovery
    Browser->>Browser: incoming move_committed with moveNumber > local.moveNumber + 1
    Browser->>Browser: transition to resyncing, fetch Postgres snapshot
    Browser->>BFF: GET /api/games/[gameId]
    BFF->>Postgres: SELECT
    Postgres-->>BFF: canonical state
    BFF-->>Browser: resynced state
```

## Scope & Non-Goals

**In Scope**
- Channel naming & topic topology
- `realtime.messages` RLS authorization matrix
- Conceptual Broadcast-from-Database trigger contracts (no migration files yet)
- Versioned/lean event payload schemas & size caps
- Ephemeral client Broadcast allowlist
- Advisory Presence contract
- Headless client sync/resync state machine (ordering, buffering, deduplication, gap detection, backoff, visibility/online resume)
- Display clock-offset anchor notes
- Integration/security test matrix

**Out of Scope**
- Hosting long-lived WebSockets or SSE fan-out on Vercel Functions
- Binding large concurrent audiences to raw Postgres Changes replication streams
- Authoritative mutations via client Broadcast or Presence
- Move legality or clock adjudication (`01`, `02`, `04`)
- Visual connection banners/toasts/clock timers (`08-ui-game-hud-and-feedback`)
- Lobby UI (`07-ui-lobby-and-routing`)
- Pokémon/sprite skin synchronization (`10-infra-piece-skin-storage`)

## Architectural & Security Constraints

- **Runtime Split (Article III.1):** Vercel handles stateless BFF requests only; browser clients connect directly to Supabase Realtime using `@supabase/ssr` auth context and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_*`). Zero legacy `anon` / `service_role` keys and zero `SUPABASE_SECRET_KEY` exposure client-side.
- **Broadcast from Database Preference (Article III.2):** Use WAL-backed **Broadcast from Database** triggers *(currently Public Beta)* to fan out committed game transitions rather than raw Postgres Changes streams. Flag the Public Beta compatibility posture explicitly in **Calibration & Open Questions**.
- **Private Channels by Default (Article III.3 & V.2):** Game-room topics MUST use `config: { private: true }` gated by RLS policies on `realtime.messages`. Spectators may subscribe strictly when game visibility allows read access per `03-infra-auth-and-schema`; outsiders are denied on private/invite-only games.
- **Anti-Spoofing Rules:** Deny client-originated Broadcast sends for durable event names (`move_committed`, `seat_joined`, `game_status_changed`, `draw_offer_changed`). Only explicitly allowlisted ephemeral event names may be sent by authorized clients.
- **Lean Payload Discipline (Article III.3):** Broadcast minimal delta/snapshot identifiers and compact state (no full PGN strings, full move-history arrays, auth cookies, emails, invite token hashes, or sprite IDs). Enforce a strict target budget (e.g., ≤ 4 KB per game event) well below Supabase Realtime's 256 KB maximum message size.
- **Advisory Presence & Ephemeral Signals (Article III.2):** Client Broadcast is strictly for transient non-durable UI pings (never alters persisted outcomes). Presence disconnects never trigger forfeit, timeout, or abandonment—only server-persisted timestamps adjudicate timeouts (`02` / `04`).
- **Reconnect Resync First (Article III.4):** After initial mount/subscribe, reconnect, `CHANNEL_ERROR` / `TIMED_OUT`, sequence gap, or tab resume, clients MUST resynchronize canonical state from Postgres before trusting new live events.
- **Phase 2 Isolation Seam:** Durable Realtime triggers, topics, and event payloads contain zero Pokémon IDs, sprite URLs, or visual theme data.

## Realtime Channel & Topic Topology

| Channel | Topic | Config | RLS Authorization | Notes |
|---|---|---|---|---|
| `game:<gameId>` | `game:<gameId>` | `private: true` | Seated White/Black players: full read + event receive; Spectators: read access per `03-infra-auth-and-schema` visibility; Outsiders: denied; Postgres DB trigger: broadcast emission | Strict UUID parsing/validation inside RLS expressions; malformed topics (`game:not-a-uuid`) fail closed without SQL cast exceptions |
| `lobby:public` | `lobby:public` | (optional) | Gated by Open Questions: manual refresh/polling in Phase 1, or Broadcast from DB for live open-game list | Mark clearly as pending Open Questions vs. manual refresh/polling in Phase 1 |
| Unsubscribe | `game:<gameId>` leave | N/A | Clean channel removal on route leave / component unmount | Presence state preserved per-player |

## Event Payload & Broadcast-from-Database Trigger Contracts

```ts
// Versioned payload types (shared between server and client for type safety)
export type PayloadSchemaVersion = 1

export interface PayloadBase {
  readonly schemaVersion: PayloadSchemaVersion
  readonly eventId: string      // UUID v4; idempotency dedup key
  readonly gameId: string       // UUID v4; strict validation in RLS
  readonly occurredAtMs: number // server UTC epoch ms at trigger fire
}

export interface MoveCommittedPayload extends PayloadBase {
  readonly event: 'move_committed'
  readonly lastMove: {
    readonly uci: string        // e.g., "e2e4"
    readonly san: string        // e.g., "e4" or "e4=Q" / "e4#"
    readonly from: string       // Square file+rank
    readonly to: string
    readonly promotion: 'q' | 'r' | 'b' | 'n' | null
    readonly captured: 'p' | null
  }
  readonly fen: string          // canonical FEN after the move
  readonly activeColor: 'w' | 'b'
  readonly inCheck: boolean
  readonly kingInCheckSquare: string | null   // e.g., "e8" or null
  readonly clockSnapshot: {
    readonly whiteRemainingMs: number
    readonly blackRemainingMs: number
    readonly turnStartedAtMs: number | null
  }
  readonly outcome: 'ongoing' | 'white_win' | 'black_win' | 'draw' | 'aborted'
  readonly terminationReason: 'checkmate' | 'stalemate' | 'insufficient_material' | 'threefold_repetition' | 'fifty_move_rule' | 'timeout' | 'resignation' | 'draw_agreement' | 'abandonment' | null
  readonly drawOfferedBy: 'w' | 'b' | null
}

export interface GameStatusChangedPayload extends PayloadBase {
  readonly event: 'game_status_changed'
  readonly reason: 'abort' | 'resign' | 'timeout' | 'abandonment'
  readonly outcome: 'white_win' | 'black_win' | 'draw' | 'aborted'
  readonly terminatedAtMs: number
}

export interface DrawOfferChangedPayload extends PayloadBase {
  readonly event: 'draw_offer_changed'
  readonly offerBy: 'w' | 'b'
  readonly offerState: 'pending' | 'accepted' | 'declined' | 'cleared'
  readonly offeredAtPly: number
  readonly occurredAtMs: number
}

// Advisory Presence player state (minimal, safe display data only)
export interface PresencePlayerState {
  readonly playerId: string   // auth.users.id (never email, never invite_token_hash)
  readonly seat: 'w' | 'b' | null
  readonly joinedAtMs: number
}
```

### Postgres Trigger Contract (Conceptual)

- **Trigger:** `AFTER INSERT OR UPDATE` on `games`, or split `moves` + `games`—trade off single consolidated event vs. split triggers carried to **Calibration & Open Questions**
- **Atomic single-row emission:** One Broadcast row per committed transition matching `04-infra-move-and-match-bff` writes
- **Fixed `search_path`:** Parameterized arguments for any `SECURITY DEFINER` trigger helper
- **Non-leaking projection:** Explicit allowlist of columns—never `SELECT row_to_json(NEW)` dumping `invite_token_hash` or internal columns
- **Payload size:** Well under 256 KB (target ≤ 4 KB)

## `realtime.messages` RLS Authorization Matrix

| Topic Pattern | Extension | Role | SELECT (Receive) | INSERT (Send) |
|---|---|---|---|---|
| `game:<gameId>` (valid UUID) | `broadcast` | `anon` | **DENIED** | **DENIED** |
| `game:<gameId>` (valid UUID) | `broadcast` | `authenticated` (outsider) | **DENIED** | **DENIED** |
| `game:<gameId>` (valid UUID) | `broadcast` | `authenticated` (spectator) | **DENIED** | **DENIED** |
| `game:<gameId>` (valid UUID) | `broadcast` | `authenticated` (seated White) | **ALLOWED** (read events) | **DENIED** |
| `game:<gameId>` (valid UUID) | `broadcast` | `authenticated` (seated Black) | **ALLOWED** (read events) | **DENIED** |
| `game:<gameId>` (valid UUID) | `broadcast` | Postgres DB trigger | **ALLOWED** (emit only via Broadcast) | **ALLOWED** (parameterized) |
| `game:<gameId>` (invalid UUID) | any | any | **DENIED** (fail closed, no SQL cast exception) | **DENIED** |
| `lobby:public` | `broadcast` | `anon` | (Open Questions: manual refresh vs. Broadcast) | **DENIED** |
| `lobby:public` | `broadcast` | `authenticated` | (Open Questions) | **DENIED** |

**RLS Principle:** Deny by default. Safe topic UUID extraction via `split_part(topic, ':', 2)` with `try_cast(... AS uuid)` or strict `topic ~ '^game:[0-9a-f-]{36}$'` to prevent SQL injection from malformed topics.

## Headless Client Sync, Ordering & Reconnect State Machine

```ts
// State machine contract (UI-agnostic, e.g., src/lib/realtime/game-sync.ts)

type SyncState 
  = 'initializing' 
  | 'syncing_snapshot' 
  | 'live' 
  | 'reconnecting' 
  | 'resyncing' 
  | 'unauthorized' 
  | 'closed' 
  | 'terminal'

interface SyncController {
  state: SyncState
  localMoveNumber: number     // last moveNumber we've confirmed from Postgres
  bufferedEvents: MoveCommittedPayload[]
  seenEventIds: Set<string>   // idempotent dedup
  
  // Lifecycle
  init(): void                          // connecting, subscribe, fetch snapshot
  onConnect(): void                      // subscribe ACK, transition to syncing_snapshot
  onDisconnect(): void                  // transition to reconnecting
  onMessage(payload: MoveCommittedPayload): void  // buffer + reconcile
  onGapDetected(): void                // transition to resyncing
  onResyncComplete(state: any): void   // apply Postgres snapshot, transition to live
  onError(error: Error): void          // exponential backoff, transition states
  
  // Core reconciliation logic
  reconcile(payload: MoveCommittedPayload): void {
    if (payload.eventId ∈ this.seenEventIds) return  // idempotent dedup
    if (payload.moveNumber <= this.localMoveNumber) return // stale, drop
    if (payload.moveNumber > this.localMoveNumber + 1) {
      this.onGapDetected()  // out-of-order / missing move → resync
      return
    }
    // payload.moveNumber === localMoveNumber + 1
    this.bufferedEvents.push(payload)
    this.applyBuffered()
  }
  
  applyBuffered(): void {
    // Sort by moveNumber, apply contiguous N+1... until gap
    // Update localMoveNumber, emit events to UI
    // If gap remains after contiguous chain, stay in resyncing
  }
  
  resyncFromPostgres(): Promise<void> {
    // Fetch canonical state from Postgres (Route Handler or Server Action)
    // Reset localMoveNumber, clear buffer, transition to live
  }
}

// States:
// - `initializing` → `syncing_snapshot` → `live` → `reconnecting` → `resyncing` → `unauthorized` / `closed` / `terminal`

// Buffer-then-reconcile: Buffer Realtime events arriving while a canonical Postgres snapshot request (`moveNumber = N`) is in flight; once resolved, drop events with `moveNumber <= N`, apply contiguous `N + 1...`, and trigger another resync if a gap remains.

// Idempotent deduplication: Ignore already-applied `eventId` / `moveNumber` (handles race between the submitting player's BFF response and the Broadcast-from-DB arrival).

// Gap & out-of-order recovery: If `incoming.moveNumber > local.moveNumber + 1` (or state version mismatch), immediately transition to `resyncing` and fetch canonical state from Postgres.

// Reconnect backoff & lifecycle hooks: Exponential backoff with jitter on socket failures, bounded ceiling, `visibilitychange` / `online` freshness checks, and clean channel removal on unmount.

// Clock anchor handling: How UTC server clock fields (`turnStartedAtMs`, `whiteRemainingMs`, `blackRemainingMs`, optional `serverNowMs`) feed display-only ticking clocks in `08-ui-game-hud-and-feedback` without trusting client clocks for termination.
```

## Acceptance Criteria

- **AC-1:** Zero WebSocket/SSE fan-out hosted in Vercel Functions; all game channels enforced `private: true` with `realtime.messages` RLS.
- **AC-2:** Unauthorized outsiders denied subscription on private `game:<gameId>` channels (attempted subscription returns clean access-denied, no SQL error leak).
- **AC-3:** Forged durable Broadcast sends from clients denied by RLS (only Postgres DB trigger may emit).
- **AC-4:** Malformed topics (`game:invalid`) rejected cleanly without SQL cast errors or DB leaks (fail closed).
- **AC-5:** Broadcast-from-Database payloads exclude secret/internal/sprite fields and stay well under 256 KB target cap.
- **AC-6:** Buffer-then-reconcile, deduplication, sequence-gap recovery, and reconnect resync pass deterministic tests (no lost events, no double-applies).
- **AC-7:** Presence disconnects never mutate game outcomes or clocks (advisory only; server timestamps adjudicate).
- **AC-8:** Zero `SUPABASE_SECRET_KEY` or legacy keys in client bundle outputs (verified by build grep).
- **AC-9:** Strict TypeScript compilation across all spec-defined modules with zero `any`, zero suppressions, zero forbidden imports.
- **AC-10:** Diff scoped exclusively to `05-infra-realtime-and-sync` (no `src/` implementation, no `.env*` edits, no migration files yet).

## Integration, Sync & Security Test Matrix

| Test Category | Description |
|---|---|
| **Seated White/Black subscribe** | Verify committed moves received via private `game:<gameId>` channel; receive `move_committed` with compact payload |
| **Spectator read-only access** | Public games: allowed; private/invite-only: denied per `03-infra-auth-and-schema` RLS |
| **Unauthenticated outsider** | Blocked from subscribing to private `game:<gameId>`; access-denied response clean |
| **Client forging durable events** | `move_committed` / `game_status_changed` send attempts rejected by RLS |
| **Malformed topic** | `game:invalid` rejected cleanly without SQL cast exception or DB error leak |
| **Submitting player dedup** | Receives BFF response before or after Broadcast-from-DB; dedupes cleanly with zero double-apply |
| **Dropped message / gap** | Sequence gap (`N` → `N+2`) triggers automatic Postgres resync; no lost move |
| **Event mid-snapshot fetch** | Event arriving during snapshot fetch buffered and applied without loss after resync |
| **WebSocket disconnect/reconnect** | Tab visibility return triggers `resyncing` → canonical FEN/clocks/status resynced |
| **Presence drop** | Game ongoing, clocks untouched; Presence disconnect never triggers forfeit/timeout |
| **Payload byte-size** | Strictly under target cap (e.g., ≤ 4 KB) and under 256 KB ceiling; projection excludes `invite_token_hash`, emails, sprite fields |
| **Client-bundle grep** | Zero `SUPABASE_SECRET_KEY` leakage in client-distributed outputs |

## Calibration & Open Questions (Requires Human Sign-Off Before `approved`)

## Open Questions

---