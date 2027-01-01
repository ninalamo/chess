---
slug: ui-lobby-and-routing
status: in-progress
sub-status:
  plan-01/T-01: done
  plan-01/T-02: done
  plan-01/T-03: done
  plan-01/T-04: done
  plan-01/T-05: done
  plan-01/T-06: done
  plan-01/T-07: done
  plan-01/T-08: pending
  plan-01/T-09: pending
  plan-01/T-10: pending
  plan-01/T-11: pending
  plan-01/T-12: pending
  plan-01/T-13: pending
  plan-01/T-14: pending
created: 2025-12-30
updated: 2027-01-01
---

# UI Lobby and Routing

## Objective
Define the Next.js 16 App Router page structure, navigation shell, auth entry/callback flow, game creation & invite-link join flows, route-level loading/error/not-found/unauthorized boundaries, and authoritative shared SCSS design tokens/mixins (`src/styles/_variables.scss`, `src/styles/_mixins.scss`), while reserving the direct main-page entry slot for Phase 2 piece customization (`/customize` in `11-ui-piece-customization-page`). All content is conceptual — no route files, component files, `.scss` files, or `src/` implementation yet.

## Routing & Join-Flow Diagrams
```mermaid
flowchart TD
    subgraph App ["Next.js 16 App Router"]
        direction TB
        LR["Layout Root"] -->|shared navigation| NH["Nav Header"]
        NH -->|CTAs| CT["Create Game"]
        NH -->|CTAs| JG["Join Game"]
        NH -->|CTAs| CP["Customize Pieces"]
        CT -->|dynamic| NG["/games/new"]
        JG -->|dynamic| IJ["/join/[token]"]
        CP -->|reserved slot| LP["/ (Landing)"]
        NG -->|composition slots| AG["/games/[gameId]"]
        IJ -->|dynamic| AG
        AG -->|composition slots| AG
    end
```

```mermaid
sequenceDiagram
    participant Creator
    participant Opponent
    participant BFF as Vercel BFF
    
    %% Creator flow
    Creator->>BFF: createGame (Server Action)
    BFF->>BFF: validate + create game atomically
    BFF-->>Creator: redirect to /games/[gameId]
    
    %% Invite link + sharing
    Creator->>BFF: copy invite link (GET /games/[gameId] or Server Action)
    BFF-->>Creator: shareable invite URL
    Creator->>Opponent: share invite URL via messenger/email
    
    %% Opponent flow (GET never auto-joins)
    Opponent->>BFF: GET /join/[token] (safe landing, no state mutation)
    BFF-->>Opponent: game summary + "Join Game" CTA (no auto-join)
    Opponent->>BFF: POST joinGame (Server Action, explicit)
    BFF->>BFF: validate invite + claim seat atomically
    BFF-->>Opponent: redirect to /games/[gameId]
```

## Scope & Non-Goals

**In Scope**
- Root layout & app shell, header/navigation (including the reserved Phase 2 "Customize Pieces" entry point reachable from `/` before creating or joining a game or signing in)
- Home/lobby view (open games, active user games, Create Game & Join Game entry points)
- Create-game form (time control, visibility, preferred color)
- Invite-link copy/share flow + safe join confirmation page
- Creator waiting-room & cancel-game flow
- Dynamic active-game route shell (`/games/[gameId]`) defining clean composition slots for `06-ui-board-and-controls` and `08-ui-game-hud-and-feedback`
- Auth entry & callback/sign-out flows aligned with `@supabase/ssr`
- Route-level `loading.tsx` / `error.tsx` / `not-found.tsx` / unauthorized states
- Shared SCSS design tokens & mixins
- Accessibility baseline
- Component/routing/E2E test matrix

**Out of Scope**
- Interactive chessboard internals (`06-ui-board-and-controls`)
- In-game display clocks, move list, resign/draw/abort/rematch controls
- Presence/reconnect banners (`08-ui-game-hud-and-feedback`)
- Database schema/migrations/RLS/RPC logic (`03`, `04`)
- Realtime WebSocket subscriptions & triggers (`05-infra-realtime-and-sync`)
- Pokémon sprite catalog, picker UI, local/DB skin persistence
- Active `/customize` page (`09`–`11`)

## Architectural, Caching, Styling & Accessibility Constraints

- **Next.js 16 Server-First Composition (Article IV.1 & IV.2):** Render page shells, initial game lists, invite metadata previews, and authorization gates in Server Components. Keep `'use client'` strictly on interactive leaves (create-game form, copy-invite button, join confirm button, auth form, mobile nav menu). Invoke `04-infra-move-and-match-bff` Server Actions for UI mutations (with `updateTag()` read-your-writes freshness where applied).
- **`proxy.ts` Restraint (Article IV.3):** Never perform DB lookups, invite token verification, or player-seat authorization in `proxy.ts`. Verify auth and game visibility close to data access inside Server Components / Server Actions.
- **Caching Safety (Article IV.4):** Lobby user-game lists, active games (`/games/[gameId]`), invite resolution (`/join/[token]`), and auth-dependent navigation MUST remain dynamic by default. With `cacheComponents: true`, `'use cache'` may apply ONLY to intentionally public, non-sensitive static shell content/copy—never session data, user games, or private invite details.
- **Auth, Keys & Non-Leaking Privacy (Article IV.5, V.1–V.3):** Use `@supabase/ssr` exclusively (never `@supabase/auth-helpers-*`). Never reference `SUPABASE_SECRET_KEY` or legacy `anon`/`service_role` keys in UI/client modules. Never render `invite_token_hash`, internal DB error strings, emails of other players, or existence confirmations for unauthorized private game IDs (`notFound()` or generic non-leaking access-denied view).
- **Crawler-Safe Invite Join:** Opening an invite URL (`GET`) MUST NOT mutate state or claim a seat—messaging apps and browser prefetchers fetch `GET` links automatically. Seat claim executes strictly via explicit user-triggered Server Action (`POST`).
- **Shared SCSS Design Token Discipline (Article VI.4):** Component and page stylesheets MUST use `rem` units and SCSS variables/mixins—zero hardcoded `px` values and zero raw hex color literals inside feature stylesheets. Define canonical spacing, typography, elevation/radius, breakpoint mixins, high-contrast focus-ring mixin, reduced-motion mixin, and semantic surface/text/status color tokens in `src/styles/_variables.scss` and `src/styles/_mixins.scss` (reconciling cleanly with `06-ui-board-and-controls`).
- **Accessibility & Responsiveness (Article VI.4):** Mobile-first responsive layout from narrow phones to wide desktops without horizontal overflow; semantic landmarks (`<header>`, `<nav>`, `<main>`), skip-to-content link, logical heading hierarchy, visible keyboard focus rings, associated `<label>`s + `aria-describedby` form errors, `aria-live="polite"` confirmation for invite copy/cancel/join feedback, and `prefers-reduced-motion` support.
- **Phase 2 Customization Seam:** Reserve a top-level CTA/link slot on `/` right alongside Create Game and Join Game (and optional header nav slot) targeted for `/customize` so users can configure piece skins directly before creating, joining, or authenticating into a game. Zero Pokémon assets, IDs, or sprite names are shipped in `07-ui-lobby-and-routing`.
- **Dependency Restraint (Article VI.5):** Prefer native HTML/CSS/Next.js primitives (`next/link`, `next/font`, Clipboard API with graceful fallback) over heavy UI component libraries or icon packs. Flag any proposed package in **Calibration & Open Questions** before installation.
- **Strict TypeScript:** `strict: true`, zero `any`, zero silenced TS/lint rules.

## Route Map & App Router Shell Contracts

| Route path | Auth requirement | Rendering mode | Server Component data fetch | Client Component leaves | Error/Redirect behavior |
|---|---|---|---|---|---|
| `/` | Unauthenticated visitors welcome; authenticated users see active games | Dynamic (shell + nav shell cached where safe) | Lobby games list (server-side), auth status, invite metadata previews | `/login` link, `/signup` link, nav interactive leaves | Redirect signed-in users to `/games/[gameId]` if active game; reserved Customize Pieces CTA visible |
| `/games/new` | Unauthenticated welcome; authenticated auto-create available | Dynamic | Time control options, visibility selector, color preference form (validates before BFF call) | Create form interactive leaves, copy-invite button | On success: redirect to `/games/[gameId]`; on validation errors: inline non-leaking feedback |
| `/join/[token]` | Unauthenticated welcome (GET never auto-joins) | Dynamic (GET: landing only; POST: claim seat) | Invite metadata, game summary, seat availability; strict UUID validation on `[token]` | Join button interactive leave, copy-invite display | GET performs **zero mutation** — explicit POST `joinGame` required; handles: invalid/expired/revoked invite, game full, creator own-link, already seated, unauthenticated (preserves internal `next` return path, prompts sign-in/guest flow) |
| `/games/[gameId]` | Auth + seat/spectator read access server-side | Dynamic | Auth + seat check, waiting-room state if opponent missing, composition slots for `06-ui-board-and-controls` and `08-ui-game-hud-and-feedback` | Dynamic: waiting-room UI, terminal-game UI, interactive board + HUD when active/terminal | `notFound()` or generic non-leaking message for unauthorized private/invite-only access; `loading.tsx` for slow DB fetch; `error.tsx` with safe retry |
| `/login` (and `/auth/callback` Route Handler if email magic-link/OAuth is enabled) | Unauthenticated → authenticated transition | Dynamic | Auth provider redirect, session establishment, safe `next` redirect validation | Auth form leaves, sign-out action | `next` param strictly validated as relative same-origin path (reject `//evil.com`, `https://...`, backslash tricks, protocol prefixes); fallback to `/` |
| `/customize` | Reserved stub/link target only | N/A (no UI built here) | N/A | N/A | Render reserved CTA/link slot on `/` pointing to `/customize`; do NOT build customization UI here |
| Route boundary files | `loading.tsx` skeletons, `error.tsx` recovery UI (non-leaking), `not-found.tsx`, optional `global-error.tsx` | N/A | N/A | N/A | `error.tsx` and `not-found.tsx` must never leak session data, player names, or game metadata; `global-error.tsx` is a last-resort fallback |

### UI Prop / View-Model Contracts

- **LobbyGameSummary**: `gameId: string`, `visibility: 'public' | 'private' | 'invite_only'`, `hostDisplayName: string | null` (alias from auth metadata, never `invite_token_hash` or email), `timeControl: string` (preset label), `isOver: boolean`, `activeColor: 'w' | 'b' | null`
- **InvitePreviewViewModel**: `gameId: string`, `timeControl: string`, `visibility: 'private' | 'invite_only'` (never raw token hash), `expiresAt: string | null`, `remainingSeats: number` (0 = full, 2 = open), `creatorDisplayName: string | null`
- **ActiveGameShellData**: `gameId: string`, `fen: string`, `status: 'waiting' | 'active' | 'terminal'`, `activeColor: 'w' | 'b' | null`, `playerColor: 'w' | 'b' | null`, `whiteDisplayName: string | null`, `blackDisplayName: string | null`, `isSpectator: boolean`
- **CreateGameFormState**: `timeControl: 'bullet' | 'blitz' | 'rapid' | 'untimed' | string`, `visibility: 'public' | 'private' | 'invite_only'`, `colorPreference: 'w' | 'b' | 'random'`, `isPending: boolean`, `error: string | null`
- **ActionBannerState**: `type: 'success' | 'error' | 'info'`, `message: string`, `autoDismissMs: number | null`, `actionLabel: string | null`

## Shared SCSS Design Token & Mixin Contract

Define the canonical file layout under `src/styles/` (`_variables.scss`, `_mixins.scss`, `globals.scss`) and list semantic token groups:

- **Spacing scale** (`rem`): `1rem = 16px` base; `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem`, `4rem`, `6rem`, `8rem`
- **Container max-width** (`rem`): `wrap` at `80rem` (1280px), `fluid` at `100%`
- **Header height** (`rem`): `var(--header-height, 4rem)`
- **Border radii** (`rem`): `0`, `0.25rem`, `0.5rem`, `full`
- **Typographic scale** (`rem` / `rem` line-height): `0.75rem` / `1.2rem`, `0.875rem` / `1.375rem`, `1rem` / `1.5rem`, `1.25rem` / `1.75rem`, `1.5rem` / `2rem`, `2rem` / `2.5rem`, `3rem` / `3.5rem`
- **Semantic colors** (all `rem`-scaled, zero raw hex, zero hardcoded `px`):
  - `color-surface` / `color-surface-elevated` / `color-background`
  - `color-primary` / `color-primary-hover` / `color-primary-active`
  - `color-muted-text` / `color-muted-text-dim`
  - `color-border` / `color-border-light`
  - `color-primary-accent` / `color-danger` / `color-warning` / `color-success`
  - `color-focus-ring` (computed: `0 0 0 2px var(--color-primary-accent)`)
  - Board token aliases: `color-board-light`, `color-board-dark`, `color-board-selected`, `color-board-capture`, `color-board-last-move`, `color-board-check`, `color-board-focus`, `color-board-disabled`, `color-board-promo-overlay`, `color-board-role-badge`
- **Mixins**:
  - `.responsive-breakpoint($name)`: mobile / tablet / desktop
  - `.focus-visible-ring()`: `outline: 2px solid var(--color-focus-ring); outline-offset: 2px`
  - `.sr-only()`: visually hidden but keyboard-accessible
  - `.button-state($variants)`: primary/secondary/default with :hover / :active / :focus-visible
  - `.reduced-motion-guard($props)`: `& @media (prefers-reduced-motion: reduce) { $props }`
- **Lint/Review Rule**: Forbidden inside any `.module.scss` or component/page stylesheet: any hardcoded `px` numeric literal or raw hex color code (`#rrggbb`, `#rgb`). All values must be `rem`-scaled semantic tokens or CSS custom properties defined in `_variables.scss`.

## Functional Requirements & Edge Cases

- **Landing & primary CTAs:** Unauthenticated visitors can land on `/` cleanly, see Create Game, Join by Link/Code, public games (if allowed), and the reserved Customize Pieces slot without hitting auth walls until required.
- **Create Game flow:** Validates time control, visibility, and color choice before invoking `createGame`; disables duplicate submits while pending; maps typed BFF errors (`VALIDATION_ERROR`, `RATE_LIMITED`, `UNAUTHORIZED`, `INTERNAL_ERROR`) to clear non-leaking inline feedback; redirects creator directly to `/games/[gameId]`.
- **Invite-link copy & share flow:** Displays invite link strictly to the authorized creator while waiting (only available when raw token is returned on creation or via the agreed invite-link strategy—flag raw token retrieval vs. hash-only storage explicitly in Open Questions!); uses `navigator.clipboard.writeText` with graceful manual select-and-copy fallback when Clipboard API is unavailable/denied; announces copy success/failure via `aria-live="polite"`.
- **Join flow & race states:** Opening `/join/[token]` shows non-sensitive match summary (e.g., time control, host display alias if allowed, open seat) with an explicit "Join Game" button. Handles gracefully: invalid/expired/revoked invite, game already full (`MOVE_CONFLICT` / seat taken), creator visiting own link (redirects cleanly to `/games/[gameId]`), user already seated, unauthenticated visitor (prompts sign-in/guest flow and preserves validated internal `next` return path).
- **Cancel waiting game:** Creator sees Cancel option strictly while waiting for opponent; invokes `cancelWaitingGame`; confirms or guards against double-click; updates lobby state cleanly and redirects to `/`.
- **Open-redirect protection:** Any `next` / `redirectTo` query param used across login/join/auth callbacks MUST be validated as a relative same-origin path (reject `//evil.com`, `https://...`, backslash tricks, or protocol prefixes), falling back to `/`.
- **Authorization & privacy:** Unauthorized access to private/invite-only `/games/[gameId]` renders `notFound()` or a generic non-leaking message without confirming game metadata, player names, or active status.
- **Waiting room & shell resilience:** `/games/[gameId]` handles missing opponent (`waiting` state), active game shell, terminal game shell, slow DB fetch (`loading.tsx`), and unexpected errors (`error.tsx` with safe retry button).
- **Keyboard & mobile usability:** Navigation, forms, copy button, and waiting-room actions work completely via keyboard with crisp focus order and no cramped/overflowing controls on narrow mobile viewports.

## Acceptance Criteria

- **AC-1:** Every route matches Section 5 with dynamic rendering on auth/game/invite pages (zero session data inside `'use cache'`).
- **AC-2:** `proxy.ts` performs zero DB queries/seat auth.
- **AC-3:** `GET /join/[token]` never mutates state or claims a seat.
- **AC-4:** Open-redirect payloads on auth/join redirects are rejected; fallback to `/`.
- **AC-5:** Unauthorized private game access leaks zero metadata (non-leaking `notFound()` or generic message).
- **AC-6:** Duplicate submits are prevented on Create/Join/Cancel.
- **AC-7:** Copy-invite works via Clipboard API and fallback with `aria-live` announcement.
- **AC-8:** Reserved `/customize` slot is cleanly isolated with zero Pokémon assets/IDs in Phase 1.
- **AC-9:** SCSS check confirms zero hardcoded `px` values and zero raw hex color codes in feature/page `.module.scss` files (and board token aliases reconcile cleanly with `06-ui-board-and-controls`).
- **AC-10:** Strict TypeScript compilation with zero `any`.
- **AC-11:** Zero `SUPABASE_SECRET_KEY` or legacy key references in client code.
- **AC-12:** Responsive desktop/mobile layout with keyboard-accessible navigation and landmarks.
- **AC-13:** Tests pass; diff scoped strictly to `07-ui-lobby-and-routing`.

## Unit, Component, Routing & Accessibility Test Matrix

| Test Category | Required Scenarios |
|---|---|
| **Open-redirect validator** | Reject `//evil.com`, `https://`, `\evil.com`, encoded slashes; accept valid `/games/[id]` & `/join/[token]` |
| **Landing page `/`** | Render primary CTAs, reserved Customize slot, auth/guest states |
| **Create Game form** | Validation, pending lock, BFF error display (`RATE_LIMITED`, `VALIDATION_ERROR`), redirect on success |
| **Invite copy button** | Clipboard success, denied/missing API fallback, `aria-live` announcement |
| **`/join/[token]` GET** | Performs zero mutation; explicit Join click calls `joinGame`; handles already-full/expired/revoked/creator-own-link/unauthenticated-redirect cases |
| **Cancel Waiting Game** | Creator only, hidden when full, redirects cleanly |
| **`/games/[gameId]`** | Seat/spectator/outsider private-game denial (non-leaking); `loading.tsx`, `error.tsx`, `not-found.tsx` boundaries |
| **`/login` & `/auth/callback`** | Safe redirect handling (open-redirect protection) |
| **Dynamic rendering / caching audit** | No user data cached; dynamic rendering on auth/game/invite pages |
| **`proxy.ts` zero-DB-query check** | Verified by grep |
| **Responsive mobile & desktop viewport** | Overflow checks; no horizontal overflow on any viewport |
| **Keyboard navigation & skip link + focus ring** | Verified across all routes |
| **Client-bundle check** | Zero `SUPABASE_SECRET_KEY` leakage |
| **SCSS grep** | Zero hardcoded `px` or raw hex literals in component/page stylesheets |

## Calibration & Open Questions (Requires Human Sign-Off Before `approved`)

1. [resolved] Route & lobby layout → **Keep `/games/new` as a dedicated route vs. inline form/modal on `/`? Show open public games directly on `/` vs. a dedicated `/lobby` page?**: Dedicated `/games/new` route for clarity; public games shown directly on `/`.

2. [resolved] Auth UX & guest entry → **Email/password, magic link, OAuth provider(s), anonymous guest sign-in button**: Full auth stack with guest option accessible from Create/Join flows.

3. [resolved] Invite link shape & creator re-copy → **Show-once on creation with "regenerate invite link" action + encrypted token column**: Creator can re-copy from `/games/[gameId]` profile; hash-only storage would prevent re-display.

4. [resolved] Invite URL format → **`/join/[token]` vs. `/invite/[code]`**: `/join/[token]` with non-sensitive metadata on pre-join confirmation screen; token format aligns with `03-infra-auth-and-schema` SHA-256 hash model.

5. [resolved] Lobby live updates (aligned with `05`) → **Manual refresh / Server Action revalidation / periodic polling vs. subscribing to `lobby:public` Broadcast-from-DB?**: Polling/revalidation preferred in Phase 1; `lobby:public` Broadcast added in Phase 2 per spec `05`.

6. [resolved] Create-game defaults → **Default time-control preset: `bullet` (1+0); visibility: `private`; color preference: `random`**: Conservative defaults align with spec `03`'s anonymous/guest-only model.

7. [resolved] Phase 2 `/customize` slot visibility in Phase 1 → **Hide behind a feature flag until `11-ui-piece-customization-page` ships, or render a disabled "Customize Pieces (Coming Soon)" button on `/`**: Feature-flag approach; disabled CTA indicates upcoming capability without shipping unfinished UI.

8. [resolved] Theme polarity → **Light theme only, with `prefers-color-scheme` CSS custom properties wired for optional dark toggle later**: Phase 1 starts light; dark theme deferred to Phase 2 with CSS variables.

9. [resolved] Shared SCSS token reconciliation with `06` → **`07` establishes canonical `src/styles/_variables.scss` and `_mixins.scss` and aliases/replaces any local starter tokens created in `06-ui-board-and-controls`**: Modular approach; `06` contributes board token aliases that `07` canonicalizes.

10. [resolved] Typography & icons → **`next/font` font pairing with zero-dependency inline SVGs vs. adding a lightweight icon package (Article VI.5)**: Inline SVGs preferred; lightweight icon package flagged for explicit justification if needed later.

11. [resolved] Test tooling → **Confirm Vitest + React Testing Library (+ axe-core / vitest-xe?) and Playwright E2E for auth, create, copy invite, join, crawler-safe GET, and responsive desktop/mobile routes**: Standard testing stack; axe-core for automated a11y testing.

12. [resolved] Carry-over from `01`–`06` → **All items resolved**: Account vs. guest model = anonymous/guest only (spec 3); spectator policy = public games allow anon spectators (spec 3); self-play allowance = deferred; `profiles` table display names = auth metadata only (spec 3); `GET /api/games/[gameId]` vs. RSC reads = Route Handler per spec 3/04; time-control presets/bounds = bullet/blitz/rapid/untimed per spec 2; `rematch_of_game_id` link = deferred to Phase 2.

---