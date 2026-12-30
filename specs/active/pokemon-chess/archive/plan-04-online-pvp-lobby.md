---
slug: pokemon-chess
plan-id: plan-04
status: approved
covers: [AC-1, AC-4, AC-6, AC-7, AC-9, AC-10, AC-11, AC-12, AC-25, AC-26]
supports: [AC-2, AC-3, AC-5, AC-14, AC-24]
depends-on: plan-03
created: 2026-12-28
updated: 2026-12-30
---

# Plan 04: Online PvP Rooms, Join Codes, Lobby, and Assignment Validation

## Scope & Boundaries
- **Delivers:** The Supabase PvP foundation (tables, RLS, Realtime publication, atomic room RPCs), anonymous browser sessions, server API routes for room creation/join/inspect/start/state/leave/heartbeat, the home PvP setup flow with host display + six-Pokemon assignment and guest display-aware join, and the realtime lobby with start gating and lobby leave/close behavior.
- **Out of scope for this plan:** In-game moves, realtime game board, PvP abandonment during active play, result lock, and PvP gameplay E2E (plan-05); catalog seeding/display picker implementation (plan-03); core rules (plan-01); AI (plan-02).
- **Stack / Agent note:** Next.js 16 App Router + Supabase cloud (`@supabase/supabase-js@2.121.0`, already added in plan-03) under `nextjs-developer`. No Docker/Supabase/Vercel CLIs; migration `0002_pvp_rooms.sql` is applied by the user in the Supabase SQL editor. Anonymous Sign-Ins and Realtime must be enabled in the Supabase project.

## Calibrated Decisions
- **Vercel-safe PvP store (AC-6..AC-12):** All room/player state lives in Supabase Postgres; change notification uses Supabase Realtime Postgres Changes; clients refetch the authoritative API snapshot on change. No in-memory rooms, SSE, or Vercel function state.
- **Anonymous Auth + RLS + Postgres Changes (confirmed):** Each browser signs in anonymously. RLS limits `rooms`/`room_players` SELECT to participants through a SECURITY DEFINER helper; writes occur only via server API routes using the server-only service-role key after verifying the caller's Bearer JWT. Realtime Postgres Changes uses the same participant RLS policies. Browser env exposes only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- **Assignment storage (user-selected):** `room_players.piece_assignments` is JSONB keyed `p/n/b/r/q/k` → PokeAPI catalog ID. Server validates all six keys, valid catalog IDs, and six distinct IDs within that player's set; cross-player duplicates are allowed. Classic rooms store `null` for both players and guests are not asked for assignments (`AC-4`, `AC-7`, `AC-25`).
- **Room model (AC-6, AC-8, AC-12):** `rooms`: id, unique 6-char join code (unambiguous uppercase alphabet; input trimmed/uppercased), `display` classic|pokemon, `status` waiting|ready|playing|finished|closed|abandoned, `moves` JSONB array default `[]`, optional `result`, `created_at`, `updated_at`, `ended_at`. `room_players`: room_id, user_id (auth.users), role host|guest, piece_assignments JSONB null, joined_at, last_seen_at. Host is White; guest is Black. `waiting` = no guest, `ready` = both in lobby, `playing` = started, `finished`/`closed`/`abandoned` terminal.
- **Atomic room transitions (AC-9, AC-10, AC-11):** Migration `0002` provides service-role-only SQL functions `create_room`, `join_room`, `start_room`, `leave_room`, `heartbeat_room_player`, and `expire_stale_room` using row locks. `join_room` locks the room and admits at most one guest; `start_room` requires host + `ready`; `leave_room` transitions waiting/ready → closed and playing → abandoned (game transition consumed by plan-05).
- **Display and assignment rules (AC-1, AC-4, AC-7, AC-25, AC-26):** Host picks classic (default) or Pokemon + six distinct assignments when creating a room; choices are immutable after creation. Guest enters a code, sees only the host's display choice, picks six distinct assignments only when Pokemon display is active (host's Pokemon may be reused because pieces carry White/Black side chips), and cannot change display or host assignments. Assignments are validated per room and never reserved across rooms/sessions.
- **Picker/selector controlled fix (T-05 amendment; AC-1, AC-4, AC-25):** Verified on disk 2026-12-30: plan-03 `DisplaySelector` renders no Classic/Pokemon switch control and `PieceAssignmentPicker` never calls `setAssignments` (grid picks only mutate an internal pawn slot), so T-05 cannot reuse them as-is. T-05 therefore also modifies both files (now listed) with backward-compatible props: selector becomes an accessible Classic/Pokemon toggle (Classic clears assignments); picker becomes slot-first controlled — draft seeded from the `assignments` prop (null = all slots empty, no default IDs), picking a grid Pokémon sets the active slot and calls `setAssignments` with the complete six-group object (null while incomplete), IDs used by other slots disabled, all catalog IDs selectable so guests may reuse host IDs. Forms read the catalog via `usePokemonCatalog()` (read-only import, unchanged file): Classic never blocks on catalog status; Pokemon renders the picker only when `ready`, otherwise loading text or error + retry. Tests follow the existing `src/components/setup/_tests__/` convention.
- **Home and lobby UX (AC-6, AC-7, AC-9):** Home setup gains mode choice (versus-AI vs online PvP). Host create → `POST /api/rooms` → navigate `/pvp/[code]` lobby showing the code. Guest enter code → inspect joinable room → assignments if needed → `POST /api/rooms/join` → same lobby. Host Start is disabled while status is `waiting`; when `ready`, host calls start; when status becomes `playing`, both clients client-side navigate to `/pvp/[code]/game` (page created in plan-05).
- **Leave detection on Vercel (user-selected: beacon + presence + expiry; AC-12):** On `pagehide`, the active room hook sends a keepalive `fetch` (POST leave, Authorization header; `fetch` keepalive rather than `sendBeacon` so the JWT can be sent) for self; self-leave applies the status-appropriate transition (waiting/ready → closed, playing → abandoned). Supabase Realtime Presence on channel `${scope}:${roomId}` is the fallback: when the other participant was seen and then leaves, the remaining client calls leave with `target: 'opponent'` and its active `scope`; the server RPC validates the target is the other participant, is idempotent, and phase-guards opponent-target leave so it only acts when the current room status matches scope (lobby: waiting/ready; game: playing). This makes a stale lobby presence-leave during the start/navigation transition a no-op instead of abandoning the new game. Heartbeat every 5s updates `last_seen_at`; reads/heartbeat lazily expire a participant stale for >20s (lobby → closed, playing → abandoned). Presence-leave triggers `leaveRoom({target:'opponent', scope})` only for the matching scope/status and never on initial sync when the opponent was not yet observed (game scope reused by plan-05).
- **Blocking-prerender prevention — `/pvp/[code]` (T-06; build error 2026-12-30):** Current `page.tsx` is `"use client"` and calls `useParams()` at line 9 above its `<Suspense>` (line 29), so Next 16 prerender blocks (`blocking-prerender-client-hook`, route `/pvp/[code]`). `next.config.ts:5` sets `cacheComponents: true`, which rejects `export const dynamic`, and `export const instant` is Server-Component-only — neither escape hatch is available. Prevention is structural: `page.tsx` is a Server Component (no `"use client"`) whose async default awaits `params: Promise<{code:string}>` and renders `<Suspense fallback={loading}><PvpLobby code={code}/></Suspense>`; `PvpLobby` is the Client Component, receives `code` as a prop, and calls `usePvpRoom` unconditionally at its top level. No `useParams` anywhere under `src/app/pvp/**`, no `dynamic`/`instant` segment config. Plan-05's `/pvp/[code]/game` page must follow the same pattern.
- **Tooling:** `test:unit` for service/routes/components, `test:integration` against cloud Supabase, `test:e2e` (Playwright Chromium, two browser contexts) requires migration `0002`, env vars, and `npx playwright install chromium` once during implementation.

## Grounded Context & Reuse
- **Inspected files:** `constitution.md`, `specs/active/pokemon-chess/spec.md`, plan-01..03 files; verified on disk 2026-12-30: `src/components/setup/GameSetup.tsx`, `DisplaySelector.tsx`, `PieceAssignmentPicker.tsx`, `ModeSelector.tsx`, `PvpCreateForm.tsx`, `PvpJoinForm.tsx` (stubs: `window.location`, no API calls), `src/components/setup/_tests__/GameSetup.test.tsx`, `_tests__/PokemonCustomization.test.tsx`, `src/components/providers/PokemonCatalogProvider.tsx` (`usePokemonCatalog`), `src/lib/pokemon/assignments.ts` (`validatePieceAssignments(value, catalogIds: ReadonlySet<number>)` at line 28), `src/lib/pokemon/types.ts`, `src/lib/pvp/room-api-client.ts` (`createRoom`/`inspectJoinCode`/`joinRoom`/`PvpApiError`), `src/server/pvp/rooms.ts` + room routes (T-03/T-04 done 2026-12-30, 72/72 lifecycle tests pass), `next.config.ts` (`cacheComponents: true` line 5), current `src/app/pvp/[code]/page.tsx` (`"use client"`, `useParams()` line 9 above `<Suspense>` line 29 — the blocking-prerender bug T-06 must prevent).
- **Reused helpers/patterns:** `room-api-client` (T-02) for all PvP calls — never fetch/`window.location` in forms; `usePokemonCatalog()` for catalog status/data; `validatePieceAssignments` for client-side six/distinct/catalog validation mirroring the server; `DisplaySelector`/`PieceAssignmentPicker` after the T-05 controlled fix above (props backward-compatible so plan-03 `PokemonCustomization` tests and the versus-AI `GameSetup` flow keep working); `useRouter()` from `next/navigation` to `/pvp/<state.room.code>` on success (preserves the in-memory anonymous session). Existing `rooms.moves` is prepared for plan-05, not used for play here.
- **Assumptions (if any):** Supabase Anonymous Sign-Ins and Realtime enabled; migration `0001` + `0002` applied; `.env.local` and Vercel env vars set. All app paths and commands listed in tasks (`test:unit`, `test:integration`, `test:e2e`) are new/modified as marked and are UNVERIFIED until plans 01-03 and this plan execute.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  HOME["GameSetup.tsx (vs-AI onStart works; PvP branch stub)"] --> DISP["DisplaySelector (no switch control)"]
  HOME --> PICK["PieceAssignmentPicker (never calls setAssignments)"]
  HOME --> FORMS["PvpCreateForm/PvpJoinForm (window.location stubs)"]
  RAPI["room-api-client create/inspect/join (T-02 done)"] -. "unwired from forms" .-> FORMS
  RAPI --> ROUTES["api/rooms/** + join/[code] (T-03/T-04 done)"]
  ROUTES --> SVC["server/pvp/rooms.ts + RPCs"]
  CAT["PokemonCatalogProvider usePokemonCatalog"] --> PICK
```
Verified 2026-12-30: server + API client are done and tested; the setup UI is the stub — forms never call the API, selector cannot switch display, picker state never reaches parents.

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  HOME["GameSetup.tsx [MOD T-05]"] --> PVPFORM["ModeSelector + PvpCreateForm + PvpJoinForm [NEW T-05]"]
  PVPFORM --> PICK["DisplaySelector + PieceAssignmentPicker [MOD T-05 controlled fix]"]
  PVPFORM --> RAPI["src/lib/pvp/room-api-client.ts [NEW T-02]"]
  RAPI --> AUTH["src/lib/supabase/browser.ts anonymous session [NEW T-02]"]
  RAPI --> ROUTES["src/app/api/rooms/** + /api/join/[code] [NEW T-03/T-04]"]
  ROUTES --> AUTHN["src/server/auth/require-user.ts [NEW T-02]"]
  ROUTES --> SVC["src/server/pvp/rooms.ts [NEW T-03/T-04]"]
  SVC --> SC["src/lib/supabase/server.ts [UNCHANGED plan-03]"]
  SC --> DB["Supabase rooms + room_players + RPCs + RLS + Realtime [NEW T-01]"]
  LOBBY["src/app/pvp/[code]/page.tsx (Server, async params) + PvpLobby.tsx (Client) [NEW T-06]"] --> RAPI
  LOBBY --> HOOK["src/lib/pvp/use-pvp-room.ts realtime/heartbeat/leave/presence [NEW T-06]"]
  HOOK --> AUTH
  HOOK --> DB
  E2E["playwright.config.ts + e2e/pvp-lobby.spec.ts [NEW T-07]"] -. drives .-> HOME
  E2E -. drives .-> LOBBY
```
Writes flow only through API routes with the service-role client; browsers use the anon client for auth, Realtime presence, and Postgres Changes subscriptions (RLS-scoped). Plan-05 adds the game page/route that consumes the same room service and hooks.

### Data Flow — Current
```mermaid
flowchart TD
  A["Create/Join button click"] --> B["window.location (/pvp/create missing | /pvp/[code] stub lobby)"]
  B --> E["Broken: no room created/joined; picker picks never reach parent (AC-6/AC-7/AC-25 fail)"]
  R["room-api-client + routes (done)"] -. "not called by forms" .-> E
```
Current: setup submit -> full-page navigation, no API call, no validation errors, anonymous session lost.

### Data Flow — Proposed
```mermaid
flowchart TD
  A["Home PvP setup: display + own six assignments [T-05]"] --> B["Anonymous session + POST /api/rooms [T-02/T-03]"]
  B --> C["requireUser + validate display/assignments against catalog [T-02/T-03]"]
  C -->|invalid or incomplete| E1["Error; remain on setup (AC-25)"]
  C -->|valid| D["RPC create_room -> waiting + host player JSONB assignments [T-01/T-03]"]
  D --> F["Host lobby /pvp/[code]: code shown; Start disabled (AC-6, AC-9) [T-06]"]
  G["Guest enters code [T-05]"] --> H["GET /api/join/[code] -> joinable display only [T-03]"]
  H -->|invalid, closed, started, or used| E2["Join error; stay on join form (AC-10, AC-11)"]
  H -->|waiting classic| J["POST /api/rooms/join with no assignments [T-03]"]
  H -->|waiting pokemon| I["Guest picks six own distinct Pokemon (host IDs allowed) -> POST join [T-05/T-03]"]
  I --> J
  J --> K["RPC join_room -> status ready + guest row [T-01/T-03]"]
  K --> L["Postgres Changes -> both lobbies refetch; host Start enabled [T-06]"]
  L --> M["RPC start_room -> playing -> client navigation to /pvp/[code]/game (plan-05)"]
  F --> N["pagehide keepalive / presence leave / heartbeat expiry -> leave RPC -> closed + Realtime notify (AC-12) [T-01/T-06/T-07]"]
  L --> N
```
Codes are validated before joining; guest display/assignment requirements come from the host's room; all lobby transitions are atomic SQL functions and propagate through Realtime refetch.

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
Plan-04 depends on plan-03's catalog, display controls, and Supabase server helper; plan-05 consumes this room model, API client, and room hook.

## Blast Radius & Risks
- **Files touched:** existing files modified across the plan (`package.json`, `GameSetup.tsx`, `src/components/setup/_tests__/GameSetup.test.tsx`, plus T-05 amendment: `DisplaySelector.tsx`, `PieceAssignmentPicker.tsx`); ~28 new files (migration, auth/browser/server helpers, room service, 7 route files, client API wrapper, 3 setup components, 2 lobby files, hook, unit/integration tests, Playwright config + E2E + helper). Plan-05 extends the API client/hook and adds the game route.
- **Call sites / contracts impacted:** `rooms`/`room_players` schema + RPCs, room error codes, room state JSON shape, `room-api-client`, and `use-pvp-room` are reused by plan-05. `PieceAssignments` and validation come from plan-03.
- **Risks / approvals needed:**
  - **Explicitly approved in calibration:** migration `0002_pvp_rooms.sql` (new tables, RLS policies/functions, Realtime publication, room RPCs), JSONB `piece_assignments`, and `Anonymous Auth + RLS + Postgres Changes`.
  - User must enable Anonymous Sign-Ins and Realtime in Supabase, apply migration `0002`, and set env vars in `.env.local` and Vercel. Service-role key stays server-only.
  - Presence/keepalive behavior is browser-dependent; pagehide keepalive is primary, Presence fallback covers dropped tabs, and 20s heartbeat expiry is the final safety net. Lobby-scope presence handling ignores `playing` so the start navigation does not abandon the game; game-scope presence handling (plan-05) acts only on `playing`.
  - Realtime RLS correctness depends on the SECURITY DEFINER participant helper and policies; integration test with multiple anonymous users verifies isolation.
  - Playwright needs Chromium (`npx playwright install chromium` once during implementation) and a running app with cloud Supabase env; E2E uses two isolated browser contexts.

## Dependencies
- **Depends on:** `plan-03` — must finish before this plan starts; Supabase project with migrations `0001` + `0002`, Anonymous Sign-Ins enabled, Realtime enabled, and env vars are required from T-01/T-07 onward.

## Tasks (Implementation Slices)

### T-01: PvP rooms migration, RLS, Realtime publication, and atomic RPCs
- **Status:** done
- **Covers:** AC-6, AC-9, AC-10, AC-11, AC-12
- **Files:** `supabase/migrations/0002_pvp_rooms.sql` (new), `src/server/pvp/__tests__/pvp-migration.integration.test.ts` (new)
- **Change:** Migration creates `rooms` (id, unique code, display, status, moves JSONB default `[]`, result, `created_at`, `updated_at`, `ended_at`) and `room_players` (room_id, user_id FK auth.users, role host|guest unique per room, piece_assignments JSONB, joined_at, last_seen_at, unique room/user), enables RLS with participant-only SELECT via SECURITY DEFINER `is_room_participant(room_id)` (fixed `search_path`) and no anon/authenticated write policies, grants/creates service-role-only RPCs `create_room`, `join_room` (row-locked, one guest max, waiting→ready), `start_room` (host only, ready→playing), `leave_room` (waiting/ready→closed, playing→abandoned, sets `ended_at`, target validation, scope phase guard so opponent-target leave in the wrong phase is a no-op, idempotent terminal), `heartbeat_room_player`, and `expire_stale_room` (>20s stale: lobby→closed, playing→abandoned, sets `ended_at`), adds tables to `supabase_realtime` publication. Integration test uses real anonymous users via anon key + service role: verifies participant RLS visibility vs outsider, second-guest rejection, start gating, leave transitions, stale lobby opponent-leave during `playing` is a no-op, and expiry; creates/deletes only its own test rooms.
- **Verify:** `npm run test:integration -- src/server/pvp/__tests__/pvp-migration.integration.test.ts` -> passes against the cloud project after migration `0002` is applied.

### T-02: Anonymous browser session, authenticated API client, and server request auth
- **Status:** done
- **Covers:** AC-6, AC-7, AC-25
- **Files:** `src/lib/supabase/browser.ts` (new), `src/lib/pvp/room-api-client.ts` (new), `src/server/auth/require-user.ts` (new), `src/lib/pvp/__tests__/pvp-transport.test.ts` (new)
- **Change:** Failing tests first with fake fetch/auth. `browser.ts` lazily creates one browser Supabase client (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, in-memory session `persistSession: false`) and `ensureAnonymousSession()` signs in anonymously once and returns the session. `room-api-client.ts` exposes typed calls `createRoom`, `inspectJoinCode`, `joinRoom`, `getRoomState`, `startRoom`, `leaveRoom({target, scope?})`, `heartbeat` that ensure a session, send `Authorization: Bearer <access_token>`, parse JSON errors, and never include secrets in URLs. `require-user.ts` validates the Bearer token server-side with the anon client's `auth.getUser(token)` and returns a typed 401 on missing/invalid tokens; never logs tokens. Tests cover single anon sign-in, headers, error mapping, and 401 handling.
- **Verify:** `npm run test:unit -- src/lib/pvp/__tests__/pvp-transport.test.ts` -> all tests pass.

### T-03: Room create/join-inspect/join service and API routes
- **Status:** done
- **Covers:** AC-1, AC-4, AC-6, AC-7, AC-10, AC-11, AC-25, AC-26
- **Files:** `src/server/pvp/rooms.ts` (new), `src/app/api/rooms/route.ts` (new), `src/app/api/join/[code]/route.ts` (new), `src/app/api/rooms/join/route.ts` (new), `src/server/pvp/__tests__/rooms-create-join.test.ts` (new)
- **Change:** Failing service/route tests first with injected fake DB/RPC and catalog IDs. `rooms.ts` adds `normalizeJoinCode`, `createRoom`, `inspectJoinableRoom`, `joinRoom`, `getRoomState`. Create: classic is default and rejects non-null assignments; Pokemon validates six distinct complete assignments with plan-03 `validatePieceAssignments` against `pokemon_catalog` IDs (503 if catalog unavailable); generates a unique 6-char code with retry; RPC `create_room`; returns `{room, players, you}`. Inspect: trims/uppercases code, lazily expires stale host, returns only `{display}` when room is waiting without guest; invalid/empty/unknown/closed/playing/finished/abandoned/own-room returns typed errors without mutation. Join: revalidates code/assignments against current room (classic must omit assignments; Pokemon requires guest's six distinct; host IDs allowed); RPC `join_room` atomically rejects used/closed/started/ended rooms and a second guest; returns state. Route handlers use `requireUser`, await Next 16 params on dynamic routes such as `/api/join/[code]`, and map typed errors to 400/403/404/409/503 with `{error: code}` only. Tests cover all AC-10/AC-11 error classes, host/guest assignment validation (AC-25), classic no assignments asked/stored (AC-1, AC-4, AC-7), and reusing the same Pokemon across new rooms (AC-26).
- **Verify:** `npm run test:unit -- src/server/pvp/__tests__/rooms-create-join.test.ts` -> all tests pass.

### T-04: Room state, start, leave, and heartbeat routes
- **Status:** done
- **Covers:** AC-9, AC-12
- **Files:** `src/server/pvp/rooms.ts` (modify), `src/app/api/rooms/[code]/route.ts` (new), `src/app/api/rooms/[code]/start/route.ts` (new), `src/app/api/rooms/[code]/leave/route.ts` (new), `src/app/api/rooms/[code]/heartbeat/route.ts` (new), `src/server/pvp/__tests__/rooms-lifecycle.test.ts` (new)
- **Change:** Failing tests first. `getRoomState` returns authoritative `{room, players, you}` after lazy expiry; nonparticipants get 403. `startRoom` rejects non-host and any status other than `ready` (AC-9), calls RPC `start_room`, returns `playing` state. `leaveRoom(actorId, code, target, scope?)` resolves `self` (status-appropriate waiting/ready→closed, playing→abandoned) or the other participant for `opponent`, rejects nonparticipants/unauthorized targets, and for opponent-target leave requires `scope` to match the current phase (lobby: waiting/ready; game: playing), returning the current state unchanged when stale so a start-transition lobby unmount cannot abandon the game; it calls idempotent RPC `leave_room` and returns terminal/current state. `heartbeat` updates caller's `last_seen_at` and lazily expires a stale participant; stale waiting/ready room closes so its code becomes invalid. Next 16 dynamic handlers await `params: Promise<{code: string}>`. Tests cover host start gating (AC-9), guest start forbidden, lobby leave closes (AC-12 server semantics), self-leave, phase-guarded opponent-target leave (including stale lobby leave after `playing` is a no-op), stale expiry, and 401/403/409 mappings.
- **Verify:** `npm run test:unit -- src/server/pvp/__tests__/rooms-lifecycle.test.ts` -> all tests pass.

### T-05: Home PvP setup - mode choice, host create, guest join by code
- **Status:** done
- **Covers:** AC-1, AC-4, AC-6, AC-7, AC-25
- **Files:** `src/components/setup/ModeSelector.tsx` (new), `src/components/setup/PvpCreateForm.tsx` (new), `src/components/setup/PvpJoinForm.tsx` (new), `src/components/setup/GameSetup.tsx` (modify), `src/components/setup/DisplaySelector.tsx` (modify), `src/components/setup/PieceAssignmentPicker.tsx` (modify), `src/components/setup/_tests__/GameSetup.test.tsx` (modify), `src/components/setup/_tests__/PvpSetup.test.tsx` (new)
- **Change:** Failing RTL tests first with mocked `room-api-client`, mocked `next/navigation` router, and mocked `usePokemonCatalog` (status/catalog/error/retry). (1) Fix `DisplaySelector` into an accessible Classic/Pokemon toggle with unchanged props (Classic clears assignments via existing handler; keep the exact "Classic Chess"/"Pokemon" labels plan-03 tests assert). (2) Fix `PieceAssignmentPicker` into a controlled slot-first picker with unchanged props: draft seeded from `assignments` (null = every slot empty, no default 1-6 IDs), selecting a slot then a catalog Pokémon updates that slot, calls `setAssignments(completeSix)` only when all six groups are filled (otherwise null), disables IDs used by other slots in the grid, renders missing/duplicate validation visibly (role=alert), and keeps its legacy Start-button enablement semantics for the versus-AI caller. (3) `GameSetup`: accessible mode choice (versus-AI / online PvP, `aria-pressed`) without breaking the versus-AI flow (difficulty, one-shot `sessionStorage` load, `onStart` contract; fix the truncated `OnStartHandler` type at GameSetup.tsx:22 to `=> void`); PvP mode renders create + join forms; switching mode unmounts forms so unsaved input/assignments reset. (4) `PvpCreateForm`: `DisplaySelector` (classic default) + picker only for Pokemon when catalog `ready` (loading text / error+retry otherwise; Classic never blocks on catalog); Pokemon validity = non-null assignments passing `validatePieceAssignments(assignments, new Set(catalog ids))`, with visible inline missing/duplicate errors; Create disabled while invalid or submitting (double-submit guarded), direct invalid submit shows the same error and stays; success calls `createRoom({display})` / `createRoom({display:"pokemon", assignments})` then `router.push('/pvp/' + state.room.code)` (never `window.location`/sessionStorage handoff, preserving the in-memory anonymous session); `PvpApiError` codes surface inline and the player stays on setup. (5) `PvpJoinForm`: code input (never disabled by error state) + Continue calls `inspectJoinCode(code.trim())` — empty/invalid/not-joinable shows an inline error and stays, with no join call; joinable classic shows Join with no picker and never blocks on catalog; joinable Pokemon shows the host display read-only (text, no selector, no host-assignment controls) plus the picker with all catalog IDs selectable (host duplicates allowed), validates six distinct own assignments the same way (visible error, no join call when incomplete/duplicated), then `joinRoom({code})` / `joinRoom({code, assignments})` and `router.push('/pvp/' + state.room.code)`. No assignment is reserved across sessions. Tests cover AC-1/4/6/7/25, catalog loading/error non-blocking for Classic, picker propagation (slot pick reaches `createRoom`/`joinRoom` args), guest reusing host IDs, and error/double-submit states.
- **Verify:** `npm run test:unit -- src/components/setup/_tests__/PvpSetup.test.tsx` -> all tests pass.

### T-06: Realtime room hook and PvP lobby page
- **Status:** done
- **Covers:** AC-9, AC-12
- **Files:** `src/lib/pvp/use-pvp-room.ts` (new), `src/app/pvp/[code]/page.tsx` (new), `src/components/pvp/PvpLobby.tsx` (new), `src/lib/pvp/__tests__/use-pvp-room.test.ts` (new), `src/components/pvp/__tests__/PvpLobby.test.tsx` (new)
- **Change:** Failing tests first with fake Supabase channel/auth/API clients and fake timers. `usePvpRoom(code, { scope })` ensures the anonymous session, loads `getRoomState`, subscribes to Realtime Postgres Changes on the room row and `room_players` and refetches authoritative state on each event, joins Presence channel `${scope}:${roomId}` keyed by user id, and handles fallback: if the other participant was observed then leaves, call `leaveRoom({target:'opponent', scope})` only when lobby scope has status waiting/ready or game scope has status playing; ignore lobby presence-leave once status is `playing`/terminal and ignore initial sync where the opponent was never observed. The server's scope phase guard covers the race where a lobby client still sees `ready` while the room is already `playing`, so a lobby unmount/leave event cannot abandon the game during start navigation. Add 5s heartbeat (response also triggers lazy expiry) and a `pagehide` keepalive `fetch` POST leave for self with the current Bearer token; never send leave on React unmount so client-side navigation to the game does not close/abandon. Clean up channels/timers on unmount. `src/app/pvp/[code]/page.tsx` is a Server Component (NO `"use client"`, NO `useParams`, NO `dynamic`/`instant` segment config — both incompatible with `cacheComponents: true` at `next.config.ts:5`): `export default async function PvpLobbyPage({ params }: { params: Promise<{ code: string }> }) { const { code } = await params; return <Suspense fallback={<div>Loading room...</div>}><PvpLobby code={code} /></Suspense>; }`. `PvpLobby` (Client Component) receives `code` as a prop and calls `usePvpRoom({ code, scope: 'lobby' })` unconditionally at its top level (no early return above the hook, and the page never calls the hook) — a Client page calling `useParams()` above its own `<Suspense>` (current lines 9 vs 29) reproduces the blocking-prerender build error and must not be reintroduced. Lobby shows the join code to occupants, host Start button disabled unless status is `ready`, guest sees waiting-for-host, calls `startRoom`, and on status `playing` effect does client navigation to `/pvp/[code]/game`; on `closed` shows a room-closed/other-player-left notice and no game link; explicit Leave calls leave then returns home; no controls exist to alter display or host assignments. Tests cover code display, start gating, ready transition via refetch, close notice, navigation on playing, stale lobby presence-leave ignored after `playing`, pagehide/presence/heartbeat behaviors, and no leave on unmount. `PvpLobby` tests render with a `code` prop and deliberately NO `next/navigation` mock, so any `useParams` regression fails loudly; a grep check finds zero `useParams` under `src/app/pvp/**`.
- **Verify:** `npm run test:unit -- src/lib/pvp/__tests__/use-pvp-room.test.ts src/components/pvp/__tests__/PvpLobby.test.tsx` -> all tests pass (with no `next/navigation` mock in lobby tests and zero `useParams` under `src/app/pvp/**`); plus `npm run build` must route `/pvp/[code]` without the blocking-prerender error — currently masked by the pre-existing `src/lib/chess/chess-game.ts:18` syntax error owned by a separate plan-01 slice, so the build check is re-run after that slice lands, never waived for T-06's own files.

### T-07: Two-browser Playwright lobby E2E - create, join, assignments, leave/close
- **Status:** done
- **Covers:** AC-1, AC-4, AC-6, AC-7, AC-9, AC-10, AC-11, AC-12
- **Files:** `package.json` (modify: add `test:e2e`: `playwright test`), `playwright.config.ts` (new), `e2e/helpers/pvp.ts` (new), `e2e/pvp-lobby.spec.ts` (new)
- **Change:** Configure Playwright Chromium with `baseURL` on the local Next server (webServer starts the app; env loaded from `.env.local`, cloud Supabase migrations applied). Helpers create isolated host/guest contexts and complete setup through the real UI. Spec 1: host creates a Pokemon room with six distinct assignments, sees waiting code and disabled Start; guest enters code, sees Pokemon picker, reuses the host's six IDs (allowed), joins; host sees guest and enabled Start; guest has no controls to change display or host assignments. Spec 2: host creates a classic room; guest enters code and is not asked for Pokemon assignments; joins; guest refreshes the lobby (`page.reload()` fires `pagehide`); host is notified the room closed and the code is rejected for a third context (AC-12, AC-10); a fresh room where the host refreshes the lobby proves the guest is notified and the code rejected symmetrically (AC-12); unknown/empty codes show join errors without joining. Spec 3: second guest is rejected while host and guest remain unaffected (AC-11). Run `npx playwright install chromium` once before the command (no package change). E2E creates only its own transient rooms.
- **Verify:** `npm run test:e2e -- e2e/pvp-lobby.spec.ts` -> all two-browser lobby tests pass against the cloud Supabase project.

## Open Decisions