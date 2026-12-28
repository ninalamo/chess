---
slug: pokemon-chess
plan-id: plan-03
status: approved
covers: [AC-2, AC-3, AC-5, AC-14]
supports: [AC-1, AC-4, AC-24, AC-25, AC-26]
depends-on: plan-02
created: 2026-12-28
updated: 2026-12-28
---

# Plan 03: PokeAPI-Seeded Pokemon Catalog, Piece-Group Assignments, and Display

## Scope & Boundaries
- **Delivers:** A Supabase-backed catalog of 151 Kanto Pokemon seeded once from PokeAPI into Supabase Storage; an app-startup catalog provider; a slot-first six-piece-group picker used by versus-AI setup and reusable by PvP; Pokemon piece rendering driven by each side's assignments with White/Black side chips; automatic disjoint AI assignment at game start; proof that display and assignments never change chess rules or outcomes.
- **Out of scope for this plan:** PvP rooms/lobby/auth/RLS (plan-04), PvP gameplay and abandonment (plan-05), core rules (plan-01), AI search (plan-02), clocks/undo/resign/draw offers (spec Non-Goals).
- **Stack / Agent note:** Next.js 16 App Router under `nextjs-developer`; Supabase cloud project is the deployed target for Vercel via `@supabase/supabase-js@2.121.0`; service-role key is server-only. No Docker/Supabase/Vercel CLIs are installed; migrations are applied in the Supabase SQL editor. User provisions the project, applies `0001_pokemon_catalog.sql`, and sets `.env.local`/Vercel env vars before integration checks.

## Calibrated Decisions
- **PokeAPI source (AC-2, AC-3, AC-14):** Seed calls `https://pokeapi.co/api/v2/pokemon/{id}` (verified 2026-12-28 for id 25: `name: "pikachu"` and `sprites.front_default`). `https://pokeapi.co/sprites` is the sprites documentation/browser page, not a machine endpoint. Use `sprites.front_default` only.
- **Roster (user-revised):** 151 Kanto Pokemon (IDs 1-151), each with one sprite usable for any piece group. No Pokemon player avatars and no separate fixed six piece entries: 151 `pokemon_catalog` rows and 151 Storage objects `pokemon/{id}.png`.
- **One-time lazy seed (confirmed):** `ensurePokemonSeeded()` is invoked by `GET /api/pokemon/catalog`; singleton `pokemon_seed_state` plus atomic `claim_pokemon_seed(lock_seconds)`, `finish_pokemon_seed()`, and `release_pokemon_seed(error)` restrict PokeAPI calls to the initial seed. Completed marker short-circuits before any PokeAPI call; concurrent callers get 503 + `Retry-After`; failed seeds release the lock and retry idempotently.
- **Storage / no runtime PokeAPI (confirmed):** Seed downloads each `front_default` PNG once and uploads it to public-read Supabase Storage bucket `pokemon`; Postgres stores `id`, `name`, `sprite_path`, `display_order`. Browsers load images only from Supabase Storage public URLs through `next/image` remote patterns derived from `NEXT_PUBLIC_SUPABASE_URL`.
- **Startup catalog provider (AC-2, AC-3, AC-14):** `PokemonCatalogProvider` in the root layout fetches `/api/pokemon/catalog` once per app load, caches the 151 entries in context, and exposes `{status, catalog, error, retry}`. StrictMode-safe; no PokeAPI calls from the browser.
- **Assignment contract (AC-2, AC-3, AC-5, AC-14; supports AC-25/AC-26):** `PieceGroup = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'`; complete `PieceAssignments` maps each group to a PokeAPI catalog ID; draft assignments are partial. Validation requires all six groups present, IDs present in the catalog, and six distinct IDs within one player's set. Opponent overlap rules are enforced by callers (PvP allows labeled duplicates; AI excludes human IDs).
- **Selection UX (AC-2, AC-14):** Slot-first: six labeled slots (Pawns, Knights, Bishops, Rooks, Queen, King); selecting a slot opens one searchable 151-Pokemon grid, and the player's already-used Pokemon are disabled. Classic is always default, hides the picker, needs no assignment, and switching back to Classic clears assignments. Choices are fixed once the versus-AI game starts.
- **No player avatars (AC-3):** There is no Pokemon avatar anywhere. In Pokemon display, player areas show generic White/Black side markers; every Pokemon image is a piece sprite. Classic display shows no Pokemon artwork.
- **AI assignment (AC-14, supports AC-3):** Assigned at `/game/ai` start, not previewed in setup. `assignAiPokemon(humanAssignments, catalog, rng?)` deterministically picks six distinct catalog IDs from the 145 not chosen by the human; shown on the board through the AI's piece sprites and not player-selectable.
- **Rule invariance (AC-5):** Display and assignment data flow only to setup and render components; `useAiGame` and `ChessGame` never receive display/assignment state.
- **PvP reuse (supports AC-4; plan-04):** `DisplaySelector`, `PieceAssignmentPicker`, `PieceAssignments`, and validation helpers are reused by PvP setup. Host-only display and server validation are enforced in plan-04.
- **Vercel function budget:** Catalog route is Node runtime, dynamic, `maxDuration = 300`, bounded concurrency 8; incomplete seeds expire their lock and resume idempotently. Only approved package added: `@supabase/supabase-js@2.121.0`. `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` are publishable non-secrets; `SUPABASE_SERVICE_ROLE_KEY` is server-only and never `NEXT_PUBLIC_*`.

## Grounded Context & Reuse
- **Inspected files:** `constitution.md`, `specs/active/pokemon-chess/spec.md`, `specs/active/pokemon-chess/plan-01-foundation-rules.md`, `specs/active/pokemon-chess/plan-02-ai-classic-game.md`; app code does not exist on disk yet (verified empty workspace besides docs and plans).
- **Reused helpers/patterns:** Planned plan-01 `ChessGame`/`GameSnapshot` and Vitest harness; planned plan-02 `GameSetup.tsx`, `ai-setup.ts`, `ChessBoard.tsx`, `PromotionPicker.tsx`, `AiGame.tsx`, `use-ai-game.ts`. These paths are `UNVERIFIED` on disk until plans 01-02 are implemented.
- **Assumptions (if any):** External PokeAPI shape verified for one sample ID; full 151-ID seed is `UNVERIFIED` until T-02 integration runs. Cloud Supabase project, applied migration, and env vars are user-provisioned prerequisites.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C["constitution.md (verified)"] -. governs .-> S["specs/active/pokemon-chess/spec.md (verified)"]
  S -. "no implementation" .-> E["No app, manifest, tests, or code (verified)"]
```
Only docs and draft plans exist on disk; plan-01/02 artifacts are planned, not yet verified.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  LAYOUT["src/app/layout.tsx [MOD T-03]"] --> PROV["PokemonCatalogProvider.tsx [NEW T-03]"]
  PROV --> API["src/app/api/pokemon/catalog/route.ts [NEW T-03]"]
  API --> SEED["src/server/pokemon/{roster,seed,catalog}.ts [NEW T-02]"]
  SEED --> SUP["src/lib/supabase/server.ts [NEW T-01]"]
  SUP --> DB["Supabase catalog + seed_state + Storage bucket [NEW T-01]"]
  SEED --> POKE["PokeAPI v2 [EXTERNAL T-02, first seed only]"]
  SETUP["GameSetup.tsx [MOD T-05]"] --> PROV
  SETUP --> PICK["DisplaySelector + PieceAssignmentPicker [NEW T-05]"]
  PICK --> ASSIGN["src/lib/pokemon/assignments.ts [NEW T-04]"]
  AIGAME["AiGame.tsx [MOD T-07]"] --> PROV
  AIGAME --> BOARD["ChessBoard + PokemonPiece + PlayerStrip [MOD/NEW T-06]"]
  BOARD --> ASSIGN
  AIGAME --> HOOK["use-ai-game.ts [UNCHANGED plan-02]"]
  HOOK --> RULES["chess-game.ts [UNCHANGED plan-01]"]
```
The provider is the only catalog reader for UI; the server seed module is the only PokeAPI caller. Display/assignments stop at setup and render components; rules and AI hooks stay untouched.

### Data Flow — Current
```mermaid
flowchart TD
  N["No existing flow (new capability; verified docs only)"] --> X["No runtime behavior"]
```
No existing flow (new capability).

### Data Flow — Proposed
```mermaid
flowchart TD
  A["App load -> PokemonCatalogProvider [T-03]"] --> B["GET /api/pokemon/catalog"]
  B --> C["ensurePokemonSeeded() [T-02]"]
  C -->|completed marker| F["Read pokemon_catalog -> 151 Pokemon + Storage URLs [T-02]"]
  C -->|lock claimed| D["PokeAPI v2 /pokemon/{id} x151 -> download front_default PNGs [T-02]"]
  D --> E["Upload pokemon/{id}.png + upsert 151 rows + mark completed [T-01/T-02]"]
  E --> F
  C -->|busy| G["503 + Retry-After -> provider retries [T-03]"]
  C -->|failure| H["Release lock, 502 -> provider error/retry [T-02/T-03]"]
  F --> I["Setup: Classic default or Pokemon + six distinct assignments [T-05]"]
  I --> J["One-shot ai-setup {difficulty, display, assignments} -> /game/ai [T-05]"]
  J --> K["AiGame: human six + deterministic AI six from unused IDs [T-07]"]
  K --> L["Each piece = assigned Pokemon sprite + White/Black chip; generic side markers [T-06/T-07]"]
  L --> M["Moves -> useAiGame -> ChessGame (no display/assignment input) [AC-5]"]
```
First catalog request seeds once; later requests read only Supabase and browsers load images only from Storage. Display choice reaches rendering only.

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
Plan-03 extends plan-02's setup/board, establishes Supabase server/catalog foundations for plans 04-05, and must finish before PvP.

## Blast Radius & Risks
- **Files touched:** 10 existing files modified (`package.json`, `package-lock.json`, `next.config.ts`, `src/app/layout.tsx`, `ai-setup.ts`, `GameSetup.tsx`, `GameSetup.test.tsx`, `ChessBoard.tsx`, `AiGame.tsx`, `AiGame.test.tsx`); ~24 new files (migration, server/catalog modules, route, provider, assignment helper, 4 UI components, `.env.example`, integration config, tests).
- **Call sites / contracts impacted:** `PokemonCatalog`, `PieceGroup`, `PieceAssignments`, `validatePieceAssignments`, `assignAiPokemon`, `DisplaySelector`, and `PieceAssignmentPicker` are consumed by plans 04-05. Supabase server helper/env names and migration `0001` are reused by plan-04.
- **Risks / approvals needed:**
  - **Explicitly approved in calibration:** `@supabase/supabase-js@2.121.0`, `0001_pokemon_catalog.sql`, Storage bucket `pokemon`, and the 151-Pokemon roster.
  - First seed makes 151 PokeAPI requests and 151 small uploads; allow up to 300s, bounded concurrency, lock expiry, and idempotent upserts. If Vercel duration is capped, seeding resumes across requests with loading shown.
  - PokeAPI availability and sprite usage are external; seed stores copies in Supabase Storage so runtime does not depend on PokeAPI.
  - User must provision the Supabase project, apply migration `0001`, and set env vars before integration commands pass. Missing env vars fail fast with a clear non-secret error.
  - SVG/art quality concern is gone: PokeAPI `front_default` PNG sprites are deterministic and served from Storage.

## Dependencies
- **Depends on:** `plan-02` — must finish before this plan starts; cloud Supabase project + applied `0001_pokemon_catalog.sql` + env vars required from T-01 onward.

## Tasks (Implementation Slices)

### T-01: Supabase catalog migration, Storage bucket, and integration harness
- **Status:** in-progress
- **Covers:** AC-2, AC-3, AC-14
- **Files:** `package.json`, `package-lock.json` (modify: add `@supabase/supabase-js@2.121.0`, script `test:integration`), `.env.example` (new: URL, anon key, server-only service key), `vitest.integration.config.ts` (new), `src/lib/supabase/server.ts` (new), `supabase/migrations/0001_pokemon_catalog.sql` (new), `src/server/pokemon/__tests__/catalog-migration.integration.test.ts` (new)
- **Change:** Add a Node-env Vitest integration config loading `.env.local` with script `test:integration` (`vitest run --config vitest.integration.config.ts`), and a lazy service-role Supabase server helper (fails fast if env missing; never logs keys). Migration creates `pokemon_catalog` (id = PokeAPI id, name, sprite_path, display_order, constraints), singleton `pokemon_seed_state`, atomic SQL functions `claim_pokemon_seed(lock_seconds)`, `finish_pokemon_seed()`, `release_pokemon_seed(error)` executable only by `service_role`, RLS (catalog public select; seed state has no public policy), and public-read Storage bucket `pokemon`. Integration test asserts tables/functions/bucket exist and claim/completed/busy/release transitions work, snapshotting and restoring the singleton seed row.
- **Verify:** `npm run test:integration -- src/server/pokemon/__tests__/catalog-migration.integration.test.ts` -> passes against the cloud project after migration `0001` is applied and `.env.local` is set.

### T-02: One-time PokeAPI seed and Supabase catalog service
- **Status:** pending
- **Covers:** AC-2, AC-3, AC-14
- **Files:** `src/lib/pokemon/types.ts` (new), `src/server/pokemon/roster.ts` (new), `src/server/pokemon/seed.ts` (new), `src/server/pokemon/catalog.ts` (new), `src/server/pokemon/__tests__/seed.test.ts` (new), `src/server/pokemon/__tests__/seed.integration.test.ts` (new)
- **Change:** Failing unit tests first with injected fake fetch/storage/DB. `types.ts` defines `PIECE_GROUPS`, `PieceGroup`, `PokemonEntry {id,name,spriteUrl}`, `PokemonCatalog {pokemon}`, `PieceAssignments`, `PieceAssignmentDraft`. `roster.ts` lists Kanto IDs 1-151. `seed.ts` implements `ensurePokemonSeeded()`: claim lock; if not completed, fetch `https://pokeapi.co/api/v2/pokemon/{id}` for 151 IDs with concurrency 8, require `name` and `sprites.front_default`, download each PNG once, upload to `pokemon/{id}.png` (`upsert:true`), upsert 151 catalog rows, mark completed; release lock on failure with sanitized error. Completed marker returns before any PokeAPI call; busy throws `SeedInProgressError`; retries are idempotent. `catalog.ts` reads only Postgres and returns 151 entries with Storage public URLs.
- **Verify:** `npm run test:integration -- src/server/pokemon/__tests__/seed.integration.test.ts` -> 151 catalog rows + 151 existing Storage objects; a second `ensurePokemonSeeded()` call makes zero PokeAPI requests (spy counter).

### T-03: Catalog API route, startup provider, and image host config
- **Status:** pending
- **Covers:** AC-2, AC-3, AC-14
- **Files:** `src/app/api/pokemon/catalog/route.ts` (new), `src/components/providers/PokemonCatalogProvider.tsx` (new), `src/app/layout.tsx` (modify), `next.config.ts` (modify), `src/app/api/pokemon/__tests__/catalog-route.test.ts` (new), `src/components/providers/__tests__/PokemonCatalogProvider.test.tsx` (new)
- **Change:** `GET /api/pokemon/catalog` (Node runtime, `force-dynamic`, `maxDuration = 300`) runs the seed/catalog service and returns `{ pokemon: PokemonEntry[] }`; `SeedInProgressError` maps to 503 + `Retry-After: 2`; failures map to 502 generic non-secret message. Mount `PokemonCatalogProvider` in root layout: fetch once on startup (StrictMode-safe), bounded retry on 503, expose `{status, catalog, error, retry}`, never call PokeAPI. Extend `next.config.ts` `images.remotePatterns` for the Supabase Storage host and path `/storage/v1/object/public/pokemon/**`.
- **Verify:** `npm run test:unit -- src/components/providers/__tests__/PokemonCatalogProvider.test.tsx` -> catalog fetched once on mount, 503 retry works, loading/ready/error/retry states exposed.

### T-04: Piece-assignment validation and disjoint AI assignment helpers
- **Status:** pending
- **Covers:** AC-2, AC-3, AC-14, AC-25, AC-26
- **Files:** `src/lib/pokemon/assignments.ts` (new), `src/lib/pokemon/__tests__/assignments.test.ts` (new)
- **Change:** Failing pure unit tests first. Implement `validatePieceAssignments(value, catalogIds)` requiring exactly the six piece-group keys, every ID present in the catalog, and six distinct IDs within the player's own set (cross-player overlap is not checked here). Implement `assignAiPokemon(humanAssignments, catalog, rng?)` requiring valid human assignments and deterministically selecting six distinct catalog IDs excluding all human IDs (fixed-seed default RNG, injectable for tests). Implement `sameAssignments`/lookup helpers if needed by render code. No UI, network, or rules imports.
- **Verify:** `npm run test:unit -- src/lib/pokemon/__tests__/assignments.test.ts` -> all tests pass (complete six, missing group, unknown ID, duplicate own ID, AI disjoint/distinct/deterministic).

### T-05: Versus-AI setup with display selector and slot-first assignment picker
- **Status:** pending
- **Covers:** AC-2
- **Files:** `src/components/setup/DisplaySelector.tsx` (new), `src/components/setup/PieceAssignmentPicker.tsx` (new), `src/lib/game/ai-setup.ts` (modify), `src/components/setup/GameSetup.tsx` (modify), `src/components/setup/__tests__/GameSetup.test.tsx` (modify), `src/components/setup/__tests__/PokemonCustomization.test.tsx` (new)
- **Change:** Failing RTL tests first. Extend one-shot `AiSetup` to `{ difficulty, display: 'classic' | 'pokemon', assignments: PieceAssignments | null }`; missing `display` defaults to classic. `DisplaySelector` defaults to Classic; Classic hides the picker, stores `assignments: null`, needs no Pokemon, and never blocks on catalog loading. Pokemon shows six labeled slots (Pawns, Knights, Bishops, Rooks, Queen, King); selecting a slot opens one searchable, keyboard-accessible 151-Pokemon grid from the catalog context, chosen sprites fill slots, and the current player's already-used IDs are disabled. Start/Create is disabled while any group is missing or duplicated and any direct invalid submission is rejected with a visible validation error, remaining on setup (supports AC-25); switching back to Classic clears assignments. When Pokemon display is chosen, handle catalog loading/error/retry. Starting versus-AI still needs no join code and keeps difficulty. Reopening setup never reserves previous Pokemon (supports AC-26). No AI assignment preview in setup.
- **Verify:** `npm run test:unit -- src/components/setup/__tests__/PokemonCustomization.test.tsx` -> all tests pass.

### T-06: Pokemon piece rendering, side chips, and generic side markers
- **Status:** pending
- **Covers:** AC-3
- **Files:** `src/components/chess/PokemonPiece.tsx` (new), `src/components/game/PlayerStrip.tsx` (new), `src/components/chess/ChessBoard.tsx` (modify), `src/components/chess/__tests__/PokemonDisplay.test.tsx` (new)
- **Change:** Failing RTL tests first. Extend `ChessBoard` props compatibly with `display: 'classic' | 'pokemon'` (default classic), `pieceAssignments?: { w: PieceAssignments; b: PieceAssignments }`, and `catalog?: PokemonCatalog`. Classic rendering is unchanged and shows no Pokemon artwork. Pokemon mode renders every occupied square via `PokemonPiece`: it resolves the piece's side assignment for the piece's group (`p/n/b/r/q/k`), shows that Pokemon's Storage sprite, and always renders an explicit White/Black side chip (`data-side` plus visible/tint/badge and side-specific accessible label). All pawns of a side share one sprite, both knights/bishops/rooks share their group's sprite, queen and king use their own assignments. `PlayerStrip` shows generic White/Black side markers only — never Pokemon avatars or player Pokemon images — in both displays, with no Pokemon artwork in classic. Tests assert 32 piece images, per-side six distinct sprites, uniform group mapping, side chips on every piece, both generic side markers, and distinguishability when both sides use the same Pokemon.
- **Verify:** `npm run test:unit -- src/components/chess/__tests__/PokemonDisplay.test.tsx` -> all tests pass.

### T-07: AI game Pokemon flow, disjoint AI assignment, and rule invariance
- **Status:** pending
- **Covers:** AC-5, AC-14
- **Files:** `src/components/game/AiGame.tsx` (modify), `src/components/game/__tests__/AiGame.test.tsx` (modify), `src/components/game/__tests__/AiGameTheme.test.tsx` (new)
- **Change:** Failing tests first. `AiGame` reads the extended one-shot setup and, when Pokemon display is selected, validates the human's six assignments via `validatePieceAssignments` (invalid stored setup starts no game and returns to setup with an error). Pokemon display resolves the human's six assignments against the catalog context and, once at game start, computes the AI's six via `assignAiPokemon` (memoized/stable, never regenerated on re-render, never player-selectable, no setup preview). Render themed `ChessBoard`, `GameStatus`, and `PlayerStrip`; classic renders glyphs, no Pokemon images, and never waits on the catalog. When Pokemon display is selected, handle catalog loading/error before game start. No display/assignment controls exist during play. Prove AC-5 by running the same move sequence with an identical injected AI provider in classic and Pokemon games and asserting identical snapshots, turns, and final result; no display/assignment field is passed to `useAiGame`/`ChessGame`. Verify AI assignments are six distinct catalog IDs disjoint from the human's six, a themed finished game shows the result with a locked board, and a new setup after finishing accepts the same Pokemon again.
- **Verify:** `npm run test:unit -- src/components/game/__tests__/AiGameTheme.test.tsx` -> all tests pass.

## Open Decisions
