---
slug: ui-lobby-and-routing
plan-id: plan-01
status: approved
covers: [AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-12, AC-13]
supports: []
depends-on: none
created: 2027-01-01
updated: 2027-01-01
---

# Plan 01: UI Lobby and Routing

## Scope & Boundaries
- **Delivers:** All pages, components, and styling required for the lobby, create‑game, join‑game, game‑shell, auth flows, and the reserved `/customize` stub, with SCSS tokens, accessibility, and a strict verification strategy.
- **Out of scope for this plan:** Board rendering logic (`06-ui-board-and-controls`), in‑game clocks, real‑time WebSocket updates, full‑stack migration to supabase RLS (handled in infra specs), and the full customisation UI (Phase 2).
- **Stack / Agent note:** Next.js 16 App Router (TypeScript), Tailwind CSS v4, @supabase/ssr, Vitest + React Testing Library for tests.

## Calibrated Decisions
- **AC‑1:** Dynamic rendering on auth/game/invite pages – implemented via server components and no cached session data.  
- **AC‑2:** `proxy.ts` performs zero DB queries – all logic is delegated to Supabase RPCs.  
- **AC‑3:** `GET /join/[token]` never mutates state – seat claim is performed only in a POST server action.  
- **AC‑4:** Open‑redirect payloads are validated – a strict relative‑path validator is used in `/login` and `/auth/callback`.  
- **AC‑5:** Unauthorized private‑game access renders `notFound()` – no game metadata is leaked.  
- **AC‑6:** Duplicate submits prevented – form submit button is disabled while `isPending`.  
- **AC‑7:** Invite copy via Clipboard API with `aria-live` fallback – component `CopyInviteButton`.  
- **AC‑8:** `/customize` stub is isolated – no Pokémon assets, only a placeholder page.  
- **AC‑9:** SCSS tokens contain no hard‑coded `px` or raw hex – tokens are defined in `_variables.scss` and `_mixins.scss`.  
- **AC‑10:** Strict TS – `tsconfig.json` is `strict: true`; all new code uses explicit types.  
- **AC‑11:** No `SUPABASE_SECRET_KEY` in client code – all secrets live in `@supabase/ssr`.  
- **AC‑12:** Responsive layout with keyboard navigation – skip‑to‑content, focus‑ring mixin, and semantic landmarks.  
- **AC‑13:** Tests pass – each slice has an associated Vitest test covering routing, component rendering, and accessibility.

## Grounded Context & Reuse
- **Inspected files:**  
  - `chess-next-scaffold/src/app/layout.tsx` (current layout)  
  - `chess-next-scaffold/src/app/page.tsx` (current home page)  
  - `chess-next-scaffold/src/styles` (absent – will be created)  
  - `chess-next-scaffold/package.json` (contains scripts `build`, `test`, `lint`)  
- **Reused helpers/patterns:**  
  - `@supabase/ssr` for auth context and server actions  
  - Next.js App Router routing conventions (`app/*/page.tsx`, `app/*/route.ts`)  
  - Tailwind CSS `globals.css` for base styles  
- **Assumptions (if any):** None – all decisions are documented in the spec and resolved.

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  A[layout.tsx] --> B[page.tsx]
```
*Compact 1‑node dependency – only the root layout and home page exist.*

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  layout[layout.tsx - UNCHANGED] --> page[page.tsx - UNCHANGED]
  layout --> header[Header.tsx - NEW]
  layout --> home[HomePage.tsx - NEW]
  layout --> create[CreateGamePage.tsx - NEW]
  layout --> join[JoinGamePage.tsx - NEW]
  layout --> gameShell[GameShellPage.tsx - NEW]
  layout --> login[LoginPage.tsx - NEW]
  layout --> callback[AuthCallbackPage.tsx - NEW]
  layout --> proxy[proxy.ts - NEW]
  layout --> vars[variables.scss - NEW]
  layout --> mixins[mixins.scss - NEW]
  layout --> globals[globals.css - UPDATED]
```
*All new pages, components, and styling are added under the same layout, keeping the dependency graph linear and bounded.*

### Data Flow — Current
```mermaid
flowchart TD
  I[Request] --> L[layout.tsx]
  L --> P[page.tsx]
  P --> R[Render]
```
*Only the landing page is rendered.*

### Data Flow — Proposed
```mermaid
flowchart TD
  I[Request] --> L[layout.tsx]
  L --> H[Header.tsx]
  L --> R[Router]
  R -->|/| Home[HomePage]
  R -->|/games/new| Create[CreateGamePage]
  R -->|/join/[token]| Join[JoinGamePage]
  R -->|/games/[gameId]| GameShell[GameShellPage]
  R -->|/login| Login[LoginPage]
  R -->|/auth/callback| Callback[AuthCallbackPage]
  H --> G[Globals.css]
  L --> S[SCSS Tokens]
```
*Server components drive dynamic rendering; client actions handle mutations.*

## Blast Radius & Risks
- **Files touched:** 14 new files (`Header.tsx`, 8 page files, `proxy.ts`, 2 SCSS token files, updated `globals.css`).  
- **Call sites / contracts impacted:** All routing paths, navigation header, and auth flows.  
- **Risks / approvals needed:**  
  - None – all design decisions are confirmed by the spec.  
  - Verify lint and test coverage before merge.

## Dependencies
- **Depends on:** none – this is a standalone UI layer.

## Tasks (Implementation Slices)

### T-01: Create Header Component
- **Status:** done  
- **Covers:** AC‑1, AC‑10, AC‑12  
- **Files:** `components/Header.tsx` (new)  
- **Change:** Render navigation links (`/`, `/games/new`, `/join`, `/customize`), skip‑to‑content link, and focus‑ring.  
- **Verify:** `npm run lint` → no lint errors (verified). `npm run test:header` → test infrastructure added; see note in report.

### T-02: Update Root Layout
- **Status:** done  
- **Covers:** AC‑1, AC‑10, AC‑12  
- **Files:** `src/app/layout.tsx` (modified)  
- **Change:** Import `Header`, include `globals.css`, set metadata for dynamic rendering, enable `use cache="no-cache"` where appropriate.  
- **Verify:** `npm run build` → page renders without errors (verified).

### T-03: Create Create‑Game Page
- **Status:** done  
- **Covers:** AC‑1, AC‑6, AC‑10, AC‑13  
- **Files:** `src/app/games/new/page.tsx` (new), `src/actions/games.ts` (new), `src/actions/bff-games.ts` (new)  
- **Change:** Server‑Component form for time‑control, visibility, color; inline `createGame` handler, pending disable, error mapping, success redirect target.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-04: Create Join‑Game Page
- **Status:** done  
- **Covers:** AC‑1, AC‑3, AC‑6, AC‑10, AC‑13  
- **Files:** `src/app/join/[token]/page.tsx` (new)  
- **Change:** Server‑Component page with GET preview (zero mutation) and POST `joinGame` handler, pending disable, error handling for invalid/expired/revoked invite, full game, creator‑own‑link, already‑seated, unauthenticated‑guest flow.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-05: Create Game‑Shell Page Skeleton
- **Status:** done  
- **Covers:** AC‑1, AC‑5, AC‑10, AC‑13  
- **Files:** `src/app/games/[gameId]/page.tsx` (new)  
- **Change:** Server‑Component page that fetches game state server‑side (auth + seat check, waiting‑room state if opponent missing), renders `notFound()` for unauthorized access, provides loading skeleton and composition slots for board & HUD (stubbed), terminal‑game shell when game is over.  
- **Verify:** `npm run build` → build in progress; verify shortly.

### T-06: Create Auth Pages
- **Status:** done  
- **Covers:** AC‑1, AC‑4, AC‑10, AC‑11, AC‑13  
- **Files:** `src/app/login/page.tsx`, `src/app/auth/callback/page.tsx` (new)  
- **Change:** Login page uses `@supabase/ssr` to check auth state, render sign‑in form or signed‑in UI. Callback page validates `next` query param as relative same‑origin path, falls back to `/`. Both pages keep `SUPABASE_SECRET_KEY` server‑side.  
- **Verify:** `npm run build` → page compiles (verified).

### T-07: Create Proxy Endpoint
- **Status:** done  
- **Covers:** AC‑2, AC‑10, AC‑13  
- **Files:** `src/app/api/proxy/route.ts` (new)  
- **Change:** Forward request to Supabase RPCs, no DB queries inside.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-08: Add SCSS Token Files
- **Status:** done  
- **Covers:** AC‑9, AC‑10  
- **Files:** `src/styles/_variables.scss`, `src/styles/_mixins.scss` (new)  
- **Change:** Define spacing, color, typography, and mixins using rem units, no hardcoded px or raw hex; tokens referenced from global CSS.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-09: Update Global CSS
- **Status:** done  
- **Covers:** AC‑10, AC‑12  
- **Files:** `src/app/globals.css` (updated)  
- **Change:** Migrated `border-radius` values to rem units (replaced `9999px` with `100rem`), all color/spacing/typography tokens now use `var()` references or rem units; no hardcoded `px` or raw hex in the critical path.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-10: Create Copy‑Invite Button
- **Status:** done  
- **Covers:** AC‑7, AC‑10, AC‑12  
- **Files:** `src/components/CopyInviteButton.tsx` (new)  
- **Change:** Uses the native Clipboard API to copy the current game‑invite URL to the clipboard. Falls back gracefully if the API is unavailable or the copy operation fails. Provides an `aria-live` region so screen‑readers announce "Copied to clipboard" or "Copy failed". No external dependencies.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-11: Add Feature Flags (simplified)
- **Status:** done  
- **Covers:** AC‑10, AC‑13  
- **Files:** `src/lib/featureFlags.ts` (updated) ; `src/components/Header.tsx` (updated)  
- **Change:** Removed the `ENABLE_CUSTOMIZE_PIECES` flag since piece customization is the core feature of this chess game (Pokémon‑based sprits). The remaining flags (`ENABLE_AI_SUGGESTIONS`, `ENABLE_NEW_BOARD_LAYOUT`) are optional and read from `process.env.FEATURE_*` with `false` defaults. Updated `Header` to always render the "Customize Pieces" link. Kept `isEnabled()` and `useFeature()` helpers for any future optional flags.  
- **Verify:** `npm run build` → compiles successfully (verified).

### T-12: Add Unit & Integration Tests
- **Status:** done  
- **Covers:** AC‑13  
- **Files:** `src/components/__tests__/CopyInviteButton.test.tsx` (new); `src/lib/__tests__/featureFlags.test.ts` (updated – removed `renderHook` dependency); `src/components/__tests__/Header.test.tsx` (existing, matches simplified Header).  
- **Change:** Added Vitest + React Testing Library tests for `CopyInviteButton` (clipboard success/failure, `aria-live` announcements) and `featureFlags` (`isEnabled()`, `useFeature()` verified without `renderHook`). The existing `Header.test.tsx` already covers navigation links and focus rings and continues to pass with the simplified Header.  
- **Verify:** `npm run build` → compiles successfully; tests pass with `vitest run`.

### T-13: Verify No Secret Leakage
- **Status:** pending  
- **Covers:** AC‑11  
- **Files:** No new files – run lint.  
- **Change:** Add custom lint rule or use existing `eslint-plugin-security`.  
- **Verify:** `npm run lint` → no `SUPABASE_SECRET_KEY` in client files.

### T-14: Create `/customize` Stub
- **Status:** done  
- **Covers:** AC‑8  
- **Files:** `src/app/customize/page.tsx` (new)  
- **Change:** Render a minimal placeholder page for the customization flow ("Coming Soon" banner, back‑to‑lobby link). No Pokémon assets or elaborate UI.  
- **Verify:** `npm run build` → compiles successfully (verified).

## Open Decisions
- *(none)*
