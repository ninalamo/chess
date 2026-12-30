---
slug: infra-auth-and-schema
status: approved
created: 2025-12-30
updated: 2025-12-30
---

# Infra Auth and Schema

## Objective
Define the foundational Postgres schema, relational invariants, least-privilege Row Level Security (RLS) boundary, `@supabase/ssr` session architecture, API key hygiene, and lightweight Next.js 16 `proxy.ts` contract that `04-infra-move-and-match-bff` and `05-infra-realtime-and-sync` build upon. All content is conceptual — no generated migration files or `src/` implementation yet.

## Architecture & Entity Relationship Diagrams
```mermaid
erDiagram
    games {
        uuid id PK
        uuid white_player_id FK
        uuid black_player_id FK
        uuid created_by FK
        varchar visibility "public | private | invite_only"
        text invite_token_hash "SHA-256, nullable, never plaintext secret"
        text fen
        text initial_fen
        text pgn
        integer move_number
        integer turn_version
        varchar status "ongoing | white_win | black_win | draw | aborted"
        varchar outcome "ongoing | white_win | black_win | draw | aborted"
        varchar termination_reason
        integer time_control_mode
        integer base_ms
        integer increment_ms
        integer white_remaining_ms
        integer black_remaining_ms
        timestamp turn_started_at
        timestamp started_at
        timestamp last_activity_at
        timestamp ended_at
    }
    moves {
        bigserial id PK
        uuid game_id FK
        integer ply "UNIQUE (game_id, ply)"
        uuid idempotency_key "UNIQUE (game_id, idempotency_key)"
        uuid player_id FK
        varchar color "w | b"
        varchar from_square
        varchar to_square
        varchar promotion "q | r | b | n, nullable"
        varchar uci
        varchar san
        varchar piece "p | n | b | r | q | k"
        varchar captured "nullable"
        text fen_after
        integer clock_remaining_ms_after "nullable for untimed"
        timestamp created_at
    }
    profiles {
        uuid id PK "auth.users reference"
        text display_name "optional, derived from auth metadata"
    }

    games ||--o{ moves : "contains"
    games ||--o{ profiles : "created by"
```

```mermaid
flowchart TD
    subgraph Browser [Browser]
        direction TB
        BC[Browser Components] -->|cookie-based auth| SC[Server Components]
        SC -->|session refresh| PT[proxy.ts]
        PT -->|auth + seat auth| SH[Server Handlers]
    end
    subgraph Server [Server Authority]
        direction TB
        SH -->|RPC / transaction| PG[Supabase Postgres]
        PG -->|RLS-enforced reads| SH
    end
    style Browser fill:#e3f2fd,stroke:#311b92,stroke-width:2px
    style Server fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
```

## Scope & Non-Goals

**In Scope**
- Conceptual table schemas, column types, `CHECK`/`UNIQUE`/`FK` constraints, indexes
- Versioned SQL migration layout (`supabase/migrations/`)
- Table-by-table RLS policy matrix for `anon` and `authenticated`
- `@supabase/ssr` client factory boundaries
- Key naming & server-only isolation (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY`)
- `proxy.ts` session-refresh responsibilities
- `.env.example` variable names (no values)
- Transaction-mode shared pooler note for any direct Postgres client
- Integration/RLS test matrix

**Out of Scope**
- Atomic move RPC logic (`04-infra-move-and-match-bff`)
- Match lifecycle Server Actions/Route Handlers (`04-infra-move-and-match-bff`)
- Rate-limiting implementation (`04-infra-move-and-match-bff`)
- Realtime private-channel RLS policies (`05-infra-realtime-and-sync`)
- Broadcast-from-DB triggers (`05-infra-realtime-and-sync`)
- Presence (`05-infra-realtime-and-sync`)
- Auth/lobby UI pages (`07-ui-lobby-and-routing`)
- Pokémon piece-skin preference storage or sprite manifests (`10-infra-piece-skin-storage`)
- Any `moves`, `fen`, or `pgn` fields containing sprite/Pokémon theme data

## Architectural & Security Constraints

- **Key Hygiene:** Exclusively use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_*`) in client-accessible contexts and `SUPABASE_SECRET_KEY` (`sb_secret_*`) strictly in server-only runtimes. Prohibit introducing legacy `anon` or `service_role` keys ahead of their early-2027 deprecation.
- **Auth Package & Verification:** Use `@supabase/ssr` cookie-based sessions across Server Components, Server Actions, Route Handlers, `proxy.ts`, and Client Components (never `@supabase/auth-helpers-*`). Enforce verified server-side user checks close to data access rather than trusting raw cookie session payloads.
- **`proxy.ts` Restraint:** Use Next.js 16 `proxy.ts` (never `middleware.ts`) strictly for lightweight routing and session cookie refresh—zero move validation, zero application DB queries, and zero granular seat authorization inside `proxy.ts`.
- **Caching Safety:** Authenticated views, active games, and user-specific queries stay dynamic by default; never leak session-scoped data into `'use cache'` (`cacheComponents: true`) entries.
- **Database Connectivity:** If any short-lived Vercel Function opens a direct Postgres connection instead of using the Supabase Data API, it MUST connect via Supabase's shared pooler in transaction mode.
- **Migration Discipline:** All tables, constraints, indexes, grants, and RLS policies live in versioned SQL migrations under `supabase/migrations/`—never untracked dashboard edits.
- **Phase 2 Isolation Seam:** `games`, `moves`, `fen`, and `pgn` MUST NOT contain Pokémon IDs, sprite references, or visual theme data; Phase 2 preference storage will live in a separate migration (`10-infra-piece-skin-storage`).

## Database Schema Conceptual Contract

```sql
-- games table
CREATE TABLE games (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    white_player_id UUID REFERENCES auth.users(id),
    black_player_id UUID REFERENCES auth.users(id),
    created_by UUID REFERENCES auth.users(id),
    visibility VARCHAR(20) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'invite_only')),
    invite_token_hash VARCHAR(64) UNIQUE, -- SHA-256, nullable in practice, never plaintext secret
    fen TEXT NOT NULL DEFAULT '',
    initial_fen TEXT NOT NULL DEFAULT '',
    pgn TEXT, -- optional: running PGN or derived-vs-stored trade-off
    move_number INTEGER NOT NULL DEFAULT 0,
    turn_version INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'ongoing' CHECK (status IN ('ongoing', 'white_win', 'black_win', 'draw', 'aborted')),
    outcome VARCHAR(20) NOT NULL DEFAULT 'ongoing' CHECK (outcome IN ('ongoing', 'white_win', 'black_win', 'draw', 'aborted')),
    termination_reason VARCHAR(30), -- matches 02-logic-clocks-and-outcome NonBoardTerminationReason / UnifiedTerminationReason
    time_control_mode VARCHAR(20) NOT NULL DEFAULT 'timed' CHECK (time_control_mode IN ('timed', 'untimed')),
    base_ms INTEGER NOT NULL DEFAULT 300000, -- 5 minutes in ms; NULL for untimed
    increment_ms INTEGER NOT NULL DEFAULT 0, -- 0 for untimed; non-negative for timed
    white_remaining_ms INTEGER NOT NULL DEFAULT 300000,
    black_remaining_ms INTEGER NOT NULL DEFAULT 300000,
    turn_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    CONSTRAINT valid_move_number CHECK (move_number >= 0),
    CONSTRAINT valid_turn_version CHECK (turn_version >= 0),
    CONSTRAINT valid_base_ms CHECK (base_ms IS NULL OR base_ms >= 0),
    CONSTRAINT valid_increment_ms CHECK (increment_ms >= 0),
    CONSTRAINT valid_white_clock CHECK (white_remaining_ms >= 0),
    CONSTRAINT valid_black_clock CHECK (black_remaining_ms >= 0),
    CONSTRAINT white_black_diff CHECK (white_player_id IS NULL OR black_player_id IS NULL OR white_player_id <> black_player_id)
);

-- moves table
CREATE TABLE moves (
    id BIGSERIAL PRIMARY KEY,
    game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    ply INTEGER NOT NULL CHECK (ply >= 1),
    idempotency_key UUID UNIQUE,
    player_id UUID NOT NULL REFERENCES auth.users(id),
    color VARCHAR(1) NOT NULL CHECK (color IN ('w', 'b')),
    from_square VARCHAR(2) NOT NULL CHECK (from_square ~ '^[a-h][1-8]$'),
    to_square VARCHAR(2) NOT NULL CHECK (to_square ~ '^[a-h][1-8]$'),
    promotion VARCHAR(1), -- 'q' | 'r' | 'b' | 'n', nullable; required only for pawn promotion
    uci VARCHAR(5) NOT NULL,
    san VARCHAR(10) NOT NULL,
    piece VARCHAR(1) NOT NULL CHECK (piece IN ('p', 'n', 'b', 'r', 'q', 'k')),
    captured VARCHAR(1), -- 'p' | NULL
    fen_after TEXT NOT NULL,
    clock_remaining_ms_after INTEGER, -- nullable for untimed games
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT valid_ply_unique UNIQUE (game_id, ply),
    CONSTRAINT valid_idempotency_key UNIQUE (game_id, idempotency_key)
);
```

## Row Level Security (RLS) Policy Matrix

| Table | Role | SELECT | INSERT | UPDATE | DELETE |
|-------|------|--------|--------|--------|--------|
| `games` | `anon` | Read public games only (visibility = 'public', no invite_token_hash, no seated player data) | **DENIED** | **DENIED** | **DENIED** |
| `games` | `authenticated` | Seated White/Black players see own game; spectators see public games only; no private/invite data; no invite_token_hash | **DENIED** | **DENIED** | **DENIED** |
| `games` | `server-only` (via RPC) | Full read access with seat authorization | N/A | N/A | N/A |
| `moves` | `anon` | **DENIED** | **DENIED** | **DENIED** | **DENIED** |
| `moves` | `authenticated` | **DENIED** | **DENIED** | **DENIED** | **DENIED** |
| `moves` | `server-only` (via RPC) | Full insert access with game-id + ply + idempotency_key validation | N/A | N/A | N/A |
| `profiles` | `anon` | **DENIED** | **DENIED** | **DENIED** | **DENIED** |
| `profiles` | `authenticated` | Read own display_name only | **DENIED** | **DENIED** | **DENIED** |
| `profiles` | `server-only` | Full read/write as needed | N/A | N/A | N/A |

**RLS Policy Principles:**
- RLS enabled on every exposed table (deny by default).
- Direct client `INSERT`, `UPDATE`, and `DELETE` on `games` and `moves` MUST be denied for both `anon` and `authenticated` — all authoritative state mutations execute strictly through server-validated RPC/transaction paths in `04-infra-move-and-match-bff`.
- `SELECT` rules clearly distinguish: seated White/Black players, spectators on public/allowed games, and unauthorized outsiders blocked from private/invite-only games and invite token hashes.
- Explicit `GRANT`/`REVOKE` hygiene alongside RLS policies (and `SECURITY DEFINER` safety expectations deferred to `04-infra-move-and-match-bff`, including fixed `search_path` and no untrusted SQL concatenation).

## Auth, `@supabase/ssr`, `proxy.ts` & Environment Contract

- **Module boundaries:**
  - `src/lib/supabase/browser.ts` — client-side supabase instance using `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `src/lib/supabase/server.ts` — server-side supabase instance using `SUPABASE_SECRET_KEY`, `server-only` import guard
  - `src/lib/supabase/proxy.ts` — Next.js 16 `proxy.ts` for session refresh only
  - Strict `server-only` import on any helper that reads `SUPABASE_SECRET_KEY`
- **`proxy.ts` matcher rules:** Skip static assets/images/favicon; exact responsibility is refresh auth cookies only; return redirect or pass-through cleanly without losing updated cookies.
- **`.env.example` keys only:**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY` (placeholder; server-only, never committed)
  - Optional pooler env var note if direct Postgres is ever approved
- **Non-leaking error handling:** When auth or seat lookups fail, return typed errors that never expose internal session payloads or stack traces to clients.

## Acceptance Criteria

- **AC-1:** Clean migration replay from empty database with all tables, constraints, indexes, and RLS policies applied.
- **AC-2:** RLS enabled on every exposed table with verified deny-by-default write behavior (client `INSERT`/`UPDATE`/`DELETE` on `games` and `moves` returns zero affected rows for both `anon` and `authenticated`).
- **AC-3:** Zero legacy `anon`/`service_role` keys or `@supabase/auth-helpers-*` imports in any source file.
- **AC-4:** `proxy.ts` free of DB query calls and move logic (verified by grep).
- **AC-5:** `SUPABASE_SECRET_KEY` strictly unreachable from client bundle outputs (verified by build grepping `SUPABASE_SECRET_KEY`; zero hits in client-distributed JS).
- **AC-6:** `.env.example` contains variable names with placeholder values only; no actual secrets.
- **AC-7:** Strict TypeScript compilation across all spec-defined modules with zero `any`, zero suppressions, zero forbidden imports.
- **AC-8:** Diff scoped exclusively to `03-infra-auth-and-schema` (no SQL migration files generated yet, no `src/` implementation, no `.env*` edits).

## Integration & Security Test Matrix

| Test Category | Description |
|---|---|
| **Unauthenticated `anon` read** | Attempt SELECT on `games` visibility = 'public' vs. 'private' vs. 'invite_only'; verify no seated player data exposed; verify invite_token_hash never returned |
| **Authenticated seat read** | Authenticated White/Black player SELECT on own game; verify full state accessible; verify spectator access restricted |
| **Spectator read-only** | Spectator SELECT on public games only; private/invite-only games blocked; invite_token_hash never returned by `anon` queries |
| **Third-party outsider** | Blocked from private games and invite hashes via `anon` and `authenticated` SELECT |
| **Direct client INSERT/UPDATE/DELETE** | Attempted on `games` and `moves`; verified denied for both `anon` and `authenticated`; error responses non-leaking |
| **UNIQUE constraints** | `UNIQUE (game_id, ply)` and `UNIQUE (game_id, idempotency_key)` rejections on insert attempts |
| **CHECK constraint rejections** | `ongoing` with non-null `ended_at`; negative clock values; invalid `piece`/`color`/`promotion` values; duplicate seats if disallowed |
| **Foreign-key integrity** | Referential integrity on `game_id` FK, `player_id` FK, `white_player_id`/`black_player_id` references to `auth.users` |
| **`proxy.ts` cookie refresh** | Verified no DB query calls; cookie refresh works via Next.js middleware pattern |
| **Build/grep check** | `SUPABASE_SECRET_KEY` never appears in client bundle outputs |

## Calibration & Open Questions (Requires Human Sign-Off Before `approved`)

## Open Questions

---