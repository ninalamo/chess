---
slug: 10-infra-piece-skin-storage
status: new
created: 2026-12-30
updated: 2026-12-30
---

# Piece Skin Storage Infrastructure

## Objective

Define the persistence layer (guest/pre-login `localStorage` + authenticated Supabase Postgres sync), strict server-side re-validation boundary, least-privilege RLS policies, and safe sprite catalog asset delivery contract (`public/` static hosting vs. allowlisted remote origin) powering Phase 2 piece customization (`/customize` and active-game rendering) with zero impact on chess rules, `games`/`moves`, FEN, PGN, or cached public responses.

### Constitutional Anchors
Articles I.1–I.5, II.1, IV.2, IV.3, IV.4, IV.5, V.1, V.2, V.3, V.4, VI.2, VI.3, VI.5.

---

## Persistence & Asset-Delivery Diagrams

### Mermaid Flowchart: Two Persistence Paths

```mermaid
flowchart TD
    subgraph GuestPath [Guest / pre-login: localStorage]
        direction TB
        GConf[client config<br/>in localStorage] -->|deserializeAndSanitizeSkinConfig()| GSanitized[sanitized config<br/>+ warnings]
        GSanitized -->|write via setItem| GStorage[localStorage<br/>chess:piece-skin-config:v1]
        style GuestPath fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
    end
    subgraph AuthPath [Authenticated: Server Actions + Supabase Postgres]
        direction TB
        AInput[Server Action<br/>savePieceSkinPreference(rawConfig)] -->|rate limit check| ARateLimit[rate limiter]
        ARateLimit -->|auth via @supabase/ssr| AValidate[validateSkinConfig()<br/>from 09-logic-piece-skin-config]
        AValidate -->|upsert row| ATable[user_piece_skin_preferences<br/>table with RLS]
        ATable -->|read-your-writes refresh| AUpdateTag[updateTag()]
        style AuthPath fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    end
    subgraph AssetPath [Sprite Catalog + Asset Delivery]
        direction TB
        Catalog[validated SpriteCatalog<br/>from 09-logic-piece-skin-config] -->|resolveSpriteAssetSrc(assetKey)| AssetURL[safe asset URL<br/>or null]
        AssetURL -->|static path:<br/>public/assets/piece-skins/<key>.<ext>| CDN[static serving<br/>(Vercel CDN)]
        AssetURL -->|remote origin:<br/>HTTPS allowlisted| NextImg[Next.js Image Optimization]
        AssetURL -->|fallback| ClassicSVG[classic SVG piece<br/>zero layout shift]
        style AssetPath fill:#bbdefb,stroke:#1565c0,stroke-width:2px
    end
```

### Mermaid SequenceDiagram: Guest Customize → Sign-in Reconciliation → Active Match

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client (/customize)
    participant LS as localStorage Adapter
    participant SA as Server Actions
    participant SAuth as @supabase/ssr Auth
    participant PG as Supabase Postgres
    participant MR as Match Rendering

    %% (a) Guest customizing on /customize before signing in or creating/joining a game
    U->>C: sets piece skins via UI
    C->>LS: setSkinConfig(config) localStorage
    LS-->>C: typed DomainResult ok

    %% (b) Subsequent sign-in reconciling local preference vs. server preference
    U->>SAuth: sign in with Supabase
    SAuth-->>U: authenticated session
    U->>SA: getPieceSkinPreference() Server Action
    SA->>PG: SELECT * FROM user_piece_skin_preferences WHERE user_id = auth.uid()
    PG-->>SA: own row (if exists)
    alt server row exists
        SA-->>U: server preference (wins by default)
    alt no server row
        SA-->>U: local preference merged (per policy in Open Questions)
    end

    %% (c) Active match reading personal preferences dynamically without leaking
    U->>MR: renders board with pieceRenderer
    MR->>SA: getPieceSkinPreference() dynamic read
    SA->>PG: SELECT with RLS (owner-only)
    PG-->>SA: config with RLS enforcement
    SA-->>MR: PieceVisualDescriptor (spriteId → resolveSpriteAssetSrc)
    MR-->>U: board rendering with custom sprites
    note right of MR: zero sprite data in FEN/PGN/Realtime; dynamic read; no 'use cache'
```

---

## Scope & Non-Goals

### In Scope

- **Versioned `localStorage` storage adapter contract** (SSR-safe, quota/error resilient): `src/lib/skins/local-storage.ts` defines versioned key constant, guards against `window` access during SSR, provides clean default/hydrated state, reads via `deserializeAndSanitizeSkinConfig()` from `09`, writes via `validateSkinConfig()` + `serializeSkinConfig()`, safe error handling for private-browsing/quota, clear/reset helper, optional cross-tab `storage` event listener contract.
- **Conceptual SQL migration contract for authenticated preference storage** (`supabase/migrations/` — no migration file created yet): defines recommended separate table `user_piece_skin_preferences` with versioned schema, RLS, and CHECK constraints.
- **Table/column RLS policy matrix**: strict `auth.uid() = user_id` isolation for `SELECT`/`INSERT`/`UPDATE`/`DELETE`.
- **Server Action contracts** (`getPieceSkinPreference`, `savePieceSkinPreference`, `resetPieceSkinPreference`) using `updateTag()` where immediate read-your-writes refresh applies, non-leaking response envelopes (`{ ok, error }`).
- **Guest-to-account sync contract**: coordinates merge policy when a guest customizes then signs in (conflict policy pending Open Questions).
- **Typed `SpriteCatalog` manifest & asset-delivery rules** (`assetKey` → path/URL, CSP / `images.remotePatterns`, broken-image classic fallback).
- **Caching/hydration safety rules**: per-user skin preferences stay dynamic or client-resolved; never written into `'use cache'` responses shared across users.
- **Rate limiting & non-leaking errors**: rate-limit exhaustion returns typed `RATE_LIMITED`; validation rejects `__proto__`, `constructor`, `prototype`, oversized JSON, unknown sprite IDs, extra keys.
- **Integration/security test matrix**: comprehensive coverage of storage, RLS, Server Actions, caching, and schema checks.

### Out of Scope

- **Pure mapping/validation/fallback logic** (`09-logic-piece-skin-config`): the `validateSkinConfig()`, `sanitizeSkinConfig()`, `resolvePieceVisual()` functions and their unit tests remain exactly as defined in `09`; `10` imports and uses them without re-implementing.
- **`/customize` picker UI, search bar, or mini-board preview** (`11-ui-piece-customization-page`): UI components for piece selection are out of scope for this infrastructure spec.
- **Storing sprite/Pokémon IDs inside `chess.js`**: zero sprite ID coupling to chess state, FEN, PGN, `games`, or `moves` rows.
- **FEN, PGN, `games`, `moves` durable Realtime payloads**: piece-skin preferences never influence, accompany, or derive from move history, clock state, outcomes, or Broadcast-from-DB triggers.
- **Arbitrary user-uploaded image files or cloud storage buckets** (unless proposed as a future Phase 3 spec): only pre-validated catalog assetKeys from the reviewed manifest are supported.
- **Changing `proxy.ts` to query skin preferences**: `proxy.ts` remains strictly for session cookie refresh; skin preference queries go through Server Actions only.
- **Animated sprites/GIFs** (Phase 3+): Phase 2 supports static sprite assets only.
- **`data:` URIs, path traversal, or inline untrusted SVG injection**: explicitly rejected at the asset-delivery contract level.

---

## Architectural, Security & Caching Constraints

### Chess Integrity Isolation (Article II.1)

Piece-skin preferences live completely outside `games`, `moves`, `fen`, `pgn`, move RPCs (`04`), and durable Realtime payloads (`05`). Saving, corrupting, or deleting a skin preference MUST never affect match legality, clocks, outcomes, or move history. The `pieceRenderer` seam in `06`/`08` renders skins independently of authoritative game state.

### Server-Side Re-Validation (Article V.3)

Never trust client-validated configs. Every Server Action write MUST re-validate the raw payload via `validateSkinConfig()` from `09-logic-piece-skin-config` (strict mode: exact allowlisted sprite IDs, schema version, key set, byte cap, prototype-pollution rejection) before persisting to Postgres. The client may use `sanitizeSkinConfig()` for graceful fallback, but server-side validation is the authoritative gate.

### Owner-Only Least-Privilege RLS (Article V.2)

Every table/column storing skin preferences MUST enforce RLS denying `anon` and cross-user reads/writes. The `user_piece_skin_preferences` table uses `auth.uid() = user_id` for all operations. Optional read-only opponent-view projection is explicitly pending in Open Questions — must not touch `moves`, FEN, or PGN.

### Auth, Key Hygiene & `proxy.ts` (Articles IV.3, IV.5, V.1)

Use `@supabase/ssr` exclusively (never `@supabase/auth-helpers-*`). Keep `SUPABASE_SECRET_KEY` strictly server-only (`server-only` guard; never legacy `anon`/`service_role` keys). Do NOT query skin preferences inside `proxy.ts`.

### Caching Safety (Article IV.4)

Per-user skin preferences MUST stay dynamic or client-resolved; never write user skin configs into `'use cache'` (`cacheComponents: true`) responses shared across users. Server Action reads must not be cached across user sessions.

### Asset Delivery & XSS Safety (Articles V.3, VI.5)

Resolve sprites strictly from the reviewed typed manifest (`assetKey` → verified relative static path or approved HTTPS origin). Reject untrusted remote URLs, `data:` URIs, path traversal, and inline untrusted SVG injection. Any remote image origin MUST be explicitly declared in Next.js `images.remotePatterns` and CSP `img-src`. Classic SVG fallback is the default when asset loading fails.

### Migration Discipline (Article V.4)

Any Postgres table/column, `CHECK` constraint, and RLS policy ships in a separate versioned SQL migration under `supabase/migrations/` alongside this spec's implementation.

### Strict TypeScript & Dependency Restraint (Articles VI.3, VI.5)

`strict: true`, zero `any`, zero silenced lint/TS errors, zero new runtime packages unless justified in Open Questions. All new TypeScript must compile with zero errors.

---

## Storage & Database Schema Contract

### Guest / Browser `localStorage` Adapter (`src/lib/skins/local-storage.ts`)

- **Versioned key constant:** `chess:piece-skin-config:v1`
- **SSR guard:** Never touch `window.localStorage` during Server Component render or SSR; provide clean default / hydrated state contract. Server Components receive a default config via props; no `window` access.
- **Read:** Via `deserializeAndSanitizeSkinConfig()` from `09` (returns default + typed warnings on missing, corrupt, oversized, or removed sprite IDs — never throws).
- **Write:** Via `validateSkinConfig()` + `serializeSkinConfig()` from `09`; wrap `getItem`/`setItem`/`removeItem` in safe error handling for private-browsing restrictions, blocked storage, or `QuotaExceededError`, returning a typed `DomainResult` / storage status rather than crashing.
- **Clear/reset helper:** `resetPieceSkinStorage()` clears the versioned key and returns to default.
- **Cross-tab `storage` event listener contract:** deferred wiring UI reactivity to `11`; listener fires typed config changes across tabs.

### Authenticated Postgres Storage (conceptual SQL contract — no migration file yet)

- **Recommended table `user_piece_skin_preferences`:**

```sql
CREATE TABLE user_piece_skin_preferences (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    schema_version integer NOT NULL DEFAULT 1,
    piece_skin_config jsonb NOT NULL DEFAULT '{"schemaVersion":1,"slots":{"p":{"kind":"classic"},"n":{"kind":"classic"},"b":{"kind":"classic"},"r":{"kind":"classic"},"q":{"kind":"classic"},"k":{"kind":"classic"}}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
);
```

- **Explicit contrast:** Adding a `piece_skin_config` JSONB column on `profiles` is recorded under Open Questions — the dedicated table provides clean isolation even if `profiles` is deferred in `03`.
- **`CHECK` constraints:**
  - `schema_version >= 1`
  - `jsonb_typeof(piece_skin_config) = 'object'`
  - `octet_length(piece_skin_config::text) <= 2048` (aligned with `09`'s byte cap)
  - Non-null valid shape guards ensuring the config has all 6 standard role slots (`p`, `n`, `b`, `r`, `q`, `k`).
- **Optional `updated_at` trigger:** Parameterized/fixed `search_path` if implemented as a trigger function.

### No-Leak Guarantee

Confirm `games`, `moves`, `fen`, `pgn`, and `04` RPC signatures remain completely unchanged — zero sprite/Pokémon fields added.

---

## RLS Policy Matrix & BFF Persistence Contract

### RLS Policy Matrix for `user_piece_skin_preferences`

| Role | SELECT | INSERT | UPDATE | DELETE |
|------|--------|--------|--------|--------|
| `anon` | **DENIED** | **DENIED** | **DENIED** | **DENIED** |
| `authenticated` (owner) | `auth.uid() = user_id` ✓ | `auth.uid() = user_id` ✓ | `auth.uid() = user_id` ✓ | `auth.uid() = user_id` ✓ |
| `authenticated` (other user) | **DENIED** | **DENIED** | **DENIED** | **DENIED** |
| `server-only` (via `SUPABASE_SECRET_KEY` RPC) | Full read access with seat authorization | N/A | N/A | N/A |

**RLS Principle:** `GRANT`/`REVOKE` hygiene alongside RLS policies; fixed `search_path`; no untrusted SQL concatenation. All writes go through validated Server Actions (using `SUPABASE_SECRET_KEY` with `REVOKE INSERT/UPDATE` from `authenticated` — matches `04` strict pattern) OR enforce `auth.uid() = user_id` under RLS + DB `CHECK` constraints (both approaches ratified in Open Questions).

### Server Action Contract Table

| Action | Payload | Auth | Validation | Persistence | Response |
|--------|---------|------|------------|-------------|----------|
| `getPieceSkinPreference()` | — | `@supabase/ssr` cookie session | N/A (read-only) | N/A | `{ ok: true, data: PieceVisualDescriptor }` / `{ ok: false, error: { code, message } }` |
| `savePieceSkinPreference(rawConfig)` | raw JSON config string | `@supabase/ssr` → `verifyAuth()` → seat check | `validateSkinConfig()` strict: sprite IDs, schema version, key set, byte cap (`<=2048`), `__proto__`/`constructor`/`prototype` rejection → rate limit → upsert own row → `updateTag()` | `{ ok: true, data }` / `{ ok: false, error: { code, message } }` |
| `resetPieceSkinPreference()` | — | `@supabase/ssr` → `verifyAuth()` → seat check | N/A | deletes row or resets to classic default → `updateTag()` | `{ ok: true }` / `{ ok: false, error: { code, message } }` |
| `syncGuestPreferenceOnSignIn(localRawConfig)` | raw config from guest localStorage | `@supabase/ssr` → `verifyAuth()` → seat check | `validateSkinConfig()` → conflict policy per Open Questions → upsert or prompt user | `{ ok: true, data }` / `{ ok: false, error: { code, message } }` |

### Safe Error Codes (zero stack traces, SQL errors, or internal paths exposed)

- `VALIDATION_ERROR` — oversized payload, unknown sprite ID, extra key, `__proto__` key, wrong schema version
- `UNAUTHORIZED` — missing or invalid session, user not seated
- `OVERSIZED_PAYLOAD` — serialized JSON exceeds 2048 bytes
- `STORAGE_UNAVAILABLE` — `localStorage` blocked/private-browsing/QuotaExceededError
- `RATE_LIMITED` — rate-limit backing store aligned with `04-infra-move-and-match-bff`
- `INTERNAL_ERROR` — unexpected condition (non-leaking generic message only)

---

## Sprite Catalog Manifest & Asset Delivery Contract

### Static Manifest Module Layout

- **Module:** `src/lib/skins/catalog.ts`
- **Exports:** pre-validated `SpriteCatalog` built through `validateSpriteCatalog()` from `09-logic-piece-skin-config`
- **Pure resolver:** `resolveSpriteAssetSrc(assetKey): string | null` — maps allowlisted key to safe asset URL; zero runtime catalog validation

### Asset Path Constraints

- **Self-hosted baseline (preferred):** `public/assets/piece-skins/<safe-slug>.<ext>` (e.g., `public/assets/piece-skins/p.png`, `public/assets/piece-skins/n.svg`)
  - Immutable/long-lived cache headers via static serving
  - Predictable availability, zero external tracker/rate-limit dependency
  - Controlled via repo; no CORS or CDN sprawl
- **Remote origin rules (only if approved in Open Questions):**
  - Explicit Next.js `images.remotePatterns` allowlist (e.g., `https://cdn.example.com/piece-skins/**`)
  - CSP `img-src` directive matching the allowlist
  - Decision on `unoptimized` vs. Next Image Optimization quota on Vercel
  - Remote origin must return proper `Content-Type`; no redirect chains

### Image Format & Security Posture

- **Allowed formats:** raster `.png` / `.webp` with fixed square dimensions and crisp pixel/icon scaling, OR sanitized static `.svg` served exclusively via `<img>` (never `dangerouslySetInnerHTML`)
- **Rejected formats/protocols:** `data:` URIs, `javascript:` URLs, `http://` (non-HTTPS), path traversal (`..`), inline HTML/SVG markup not from the reviewed catalog
- **Broken-asset resilience:** If a sprite image fails to load at runtime, the UI falls back cleanly to the classic SVG piece without layout shift or blank squares ( `onError` handler sets `src` to classic fallback path )

### Attribution / Licensing Metadata Field Note

Flag third-party Pokémon asset copyright/trademark tracking cleanly under Open Questions (see below). This repo is a private/personal prototype; public Vercel deployment requires confirmation of licensed artwork posture.

---

## Acceptance Criteria

1. **Clean migration replay** from empty database with RLS enabled on preference table; all CHECK constraints enforced.
2. **`anon` and cross-user reads/writes denied** — RLS blocks all operations where `auth.uid() ≠ user_id`.
3. **Owner can read/reset strictly their own preference** via Server Actions with valid session.
4. **Server Actions reject** unknown sprite IDs, extra keys, wrong `schemaVersion`, oversized JSON, and `__proto__` payloads via `validateSkinConfig()`.
5. **`localStorage` adapter is SSR-safe**, sanitizes corrupt/deprecated entries cleanly, and catches storage quota/disabled errors without crashing (returns typed `DomainResult`).
6. **Guest-to-account sync handles conflicts** per the approved policy (recorded in Open Questions).
7. **Zero per-user skin config leaks into `'use cache'` responses** — caching audit confirms dynamic reads for all user-specific queries.
8. **Zero sprite/Pokémon fields added to `games`, `moves`, FEN, PGN, or durable Realtime payloads** — schema check confirms zero coupling.
9. **`resolveSpriteAssetSrc()` maps strictly allowlisted catalog keys** with zero unsafe URL schemes or path traversal.
10. **Zero `SUPABASE_SECRET_KEY` or legacy keys in client bundles** — verified by build grep; zero hits in client-distributed JS.
11. **Strict TypeScript compilation** with zero `any`, zero suppressions, zero forbidden imports.
12. **Diff scoped strictly to `10-infra-piece-skin-storage`** — no unrelated file changes.

---

## Integration, Persistence, Security & Asset Test Matrix

| Test Category | Description |
|---|---|
| **`localStorage` read/write/reset round-trip** | Set config via adapter, read back, verify typed DomainResult; repeat with reset; verify cross-tab event fires |
| **SSR execution safety** | Server Component render: no `window` crash; hydrated state contract with default config |
| **Corrupt JSON / unsupported `schemaVersion` / removed sprite ID** | Sanitized gracefully with warning; never throws; falls back to classic per slot |
| **`QuotaExceededError` / disabled `localStorage`** | Returns typed non-throwing error; storage status DomainResult; UI degrades gracefully |
| **Authenticated owner `SELECT`/`INSERT`/`UPDATE`/`DELETE`** | Succeeds via RLS; verified by test queries with service-role key (never in client bundle) |
| **`anon` and second authenticated user blocked** | Attempt reading/updating/deleting another user's row; verified denied; error non-leaking |
| **DB `CHECK` constraints reject** non-object JSONB, invalid `schema_version`, oversized payload | Insert/update attempts fail; verified by direct SQL test |
| **Server Action rejects unauthenticated call** | No valid session → `{ ok: false, error: { code: UNAUTHORIZED, message } }` |
| **Server Action rejects unknown `spriteId`** | `validateSkinConfig()` returns `DomainResult<Error>`; `{ ok: false }` response |
| **Server Action rejects extra unexpected key** | e.g., `__proto__`, `constructor` → validation error; non-leaking response |
| **Server Action rejects `__proto__` key** | Prototype-pollution payload blocked at strict validation |
| **Server Action rejects oversized payload** | `octet_length > 2048` → `OVERSIZED_PAYLOAD` error code |
| **Server Action read (`getPieceSkinPreference`) degrades gracefully** | Previously stored `spriteId` removed from catalog → `sanitizeSkinConfig()` fallback with warning |
| **Rate-limit exhaustion returns `RATE_LIMITED`** | Backed by same strategy as `04-infra-move-and-match-bff` |
| **Guest-to-account sync matrix** | 1) empty server + custom guest → merge per policy; 2) custom server + default guest → prompt per policy; 3) custom server + custom guest → conflict resolution per policy |
| **Caching audit** | Zero user skin config entries found in `'use cache'` responses across multiple user sessions |
| **Static manifest validation** | Rejects duplicate IDs and unsafe paths (protocol schemes, `..`, query strings, fragments) |
| **`games`/`moves`/FEN/PGN/Broadcast schema check** | Zero sprite/Pokémon fields in any schema or broadcast payload |
| **Client-bundle grep** | Zero `SUPABASE_SECRET_KEY` leakage; zero legacy `anon`/`service_role` key imports |

---

## Calibration & Open Questions

List crisp decision items requiring human sign-off before marking `approved`. Each must be resolved (either chosen or documented as acceptable trade-off) before `status` can flip from `new` to `approved`.

1. **Database placement:** Dedicated `user_piece_skin_preferences` table (clean isolation, works even if `profiles` is deferred in `03`) vs. `piece_skin_config` JSONB column on `profiles`?

2. **Guest-to-account sync / conflict rule:** When a guest customizes pieces in `localStorage` and later signs in to an account that *already* has saved preferences, should the server preference win, the newer timestamp win, or prompt the user to choose (`Keep Account` vs. `Use Local`)?

3. **Asset hosting strategy:** Self-hosted static files under `public/assets/piece-skins/` (zero external downtime/CORS/CSP sprawl) vs. approved remote CDN/API origin (and if remote, exact domain allowlist + Vercel Image Optimization quota posture)?

4. **Licensing & public deployment posture:** Pokémon names and sprites are copyrighted/trademarked third-party assets—confirm whether this repo is strictly a private/personal prototype or whether public Vercel deployment requires original/licensed creature sprites before launch.

5. **Sprite file format & animation:** Static crisp `.png` / `.webp` (and/or `<img>`-isolated `.svg`) only in Phase 2, vs. animated sprites/GIFs (plus `prefers-reduced-motion` static fallback)?

6. **Catalog roster scope:** Fixed curated starter roster (e.g., 15–30 iconic sprites / Gen 1 151) vs. larger manifest, and confirm whether manifest JSON ships bundled in TS or fetched statically from `public/`?

7. **Skin visibility scope across opponents:** Strictly **personal view** (you see your configured skins on both sides—zero game-room sync needed) vs. **per-player side** (opponent sees your chosen sprites on your pieces—would require a separate non-authoritative read-only preference projection without touching `moves`, FEN, or PGN)?

8. **SSR / initial paint flash prevention:** For authenticated users, hydrate initial config from Server Component props (zero flash); for guests using `localStorage`, accept brief classic-to-custom swap on mount vs. cookie-mirrored read?

9. **Direct RLS writes vs. Server Action–only writes:** Enforce all DB writes strictly through validated Server Actions (using `SUPABASE_SECRET_KEY` with `REVOKE INSERT/UPDATE` from `authenticated`—matches `04` strict pattern) OR allow `authenticated` owner writes directly under RLS + DB `CHECK` constraints?

10. **Rate-limit backing store (aligned with `04`):** Reuse the rate-limiting strategy chosen in `04-infra-move-and-match-bff` for `savePieceSkinPreference` / `resetPieceSkinPreference`?

11. **Local DB/RLS test tooling & carry-over from `01`–`09`:** Confirm local Supabase CLI + Vitest / pgTAP test setup, and surface any unresolved items from `09-logic-piece-skin-config` (`whiteSlots`/`blackSlots` split vs. single shared role slot, duplicate Pokémon across roles, `showRoleBadges` default, exact byte cap, optional catalog filter fields, schema migration vs. reset on bump) and `03` (`profiles` table, anonymous guest sign-in accounts).

---

## Revision History

| Date | Version | Change |
|------|---------|--------|
| 2026-12-30 | 0.1.0 | Initial draft specification for piece skin storage infrastructure |