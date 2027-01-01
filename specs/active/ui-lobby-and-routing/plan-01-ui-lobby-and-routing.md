---
slug: ui-lobby-and-routing
plan-id: plan-01
status: approved
covers: [AC-1, AC-9]
supports: []
depends-on: none
created: 2027-01-01
updated: 2027-01-01
---

# Plan 01: UI Lobby & Routing – Page Skeletons & Design Tokens

## Scope & Boundaries
- **Delivers:**  
  * A fully‑structured App Router layout with a navigation header that links to `/games/new`, `/join/[token]`, and a reserved `/customize` placeholder.  
  * Stub pages for the Create‑Game, Join‑Invite, and Active‑Game routes that compile under strict TypeScript.  
  * Route‑level `loading.tsx`, `error.tsx`, and `not‑found.tsx` files.  
  * `src/styles/_variables.scss` and `src/styles/_mixins.scss` with the semantic token set defined in the spec, and import of those tokens into `globals.css`.  
- **Out of scope for this plan:**  
  * Full implementation of form logic, server‑action handlers, authentication flow, and real‑time lobby updates.  
  * Any changes to Supabase configuration or database schema.  

## Calibrated Decisions
- **Navigation** – Use `next/link` for client‑side navigation; keep the header as a pure client component with `use client`.  
- **Auth placeholders** – The pages will import `@supabase/ssr` only in server components; client‑side code will use a simple `useState` placeholder.  
- **SCSS tokens** – Tokens will be defined in `_variables.scss` and `_mixins.scss` and imported into `globals.css`. No hard‑coded `px` or raw hex colors are allowed in feature files.  

## Grounded Context & Reuse
- **Inspected files:**  
  - `chess-next-scaffold/src/app/layout.tsx`  
  - `chess-next-scaffold/src/app/page.tsx`  
  - `chess-next-scaffold/src/app/globals.css`  
- **Reused helpers/patterns:**  
  - Tailwind CSS (imported via `@import "tailwindcss";`)  
  - Geist fonts (`next/font/google`) already configured in `layout.tsx`  
  - Existing Next.js App Router layout structure  
- **Assumptions (none)**  

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  L[layout.tsx] --> P[page.tsx]
  P --> G[globals.css]
```
*Layout → Home → Global styles.*

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  L[layout.tsx] --> P[page.tsx]
  P --> NG[games/new/page.tsx]
  P --> J[join/[token]/page.tsx]
  P --> Gm[games/[gameId]/page.tsx]
  P --> LO[loading.tsx]
  P --> ER[error.tsx]
  P --> NF[not-found.tsx]
  P --> V[_variables.scss]
  P --> M[_mixins.scss]
  P --> G[globals.css]
```
*All new pages, route boundaries, and SCSS tokens are now linked to the layout.*
*Plain‑text summary:*  
`layout → page → (new pages, boundaries, SCSS tokens) → globals`.

### Data Flow — Current
```
(No existing data flow – the app renders static placeholder content.)
```

### Data Flow — Proposed
```
Navigation clicks (client) → Next.js router → page components (server) → supabase/ssr (placeholder) → UI.
```
*Plain‑text summary:*  
`Click → Router → Page → (Supabase/SSR) → UI*.

## Blast Radius & Risks
- **Files touched:** 3 modified (layout.tsx, page.tsx, globals.css) + 8 created (new pages, boundaries, SCSS files) = **11 files**.  
- **Call sites / contracts impacted:** The navigation header and page routes are the only cross‑module callers.  
- **Risks / approvals needed:** None – all changes are isolated to UI skeletons and SCSS tokens.  

## Dependencies
- **Depends on:** `none` (no prerequisite plans).  

## Tasks (Implementation Slices)

### T-01: Add Navigation Header & Update Home Page
- **Status:** pending  
- **Covers:** AC-1  
- **Files:**  
  - `chess-next-scaffold/src/app/layout.tsx` (modify)  
  - `chess-next-scaffold/src/app/page.tsx` (modify)  
- **Change:** Add a `<nav>` with `next/link` items for `/games/new`, `/join/[token]`, and a placeholder `/customize`. Replace placeholder text in `page.tsx` with a lobby‑style landing section.  
- **Verify:** `npm run lint` → exit code 0  

### T-02: Create `/games/new` Page (Create‑Game Stub)
- **Status:** pending  
- **Covers:** AC-1  
- **Files:**  
  - `chess-next-scaffold/src/app/games/new/page.tsx` (new)  
- **Change:** Scaffold a simple form component with fields for time control, visibility, and color preference; placeholder submit button.  
- **Verify:** `npm run lint` → exit code 0  

### T-03: Create `/join/[token]` Page (Invite Confirmation Stub)
- **Status:** pending  
- **Covers:** AC-1  
- **Files:**  
  - `chess-next-scaffold/src/app/join/[token]/page.tsx` (new)  
- **Change:** Render a simple message showing invite token, placeholder “Join Game” button.  
- **Verify:** `npm run lint` → exit code 0  

### T-04: Create `/games/[gameId]` Page (Game Shell Stub)
- **Status:** pending  
- **Covers:** AC-1  
- **Files:**  
  - `chess-next-scaffold/src/app/games/[gameId]/page.tsx` (new)  
- **Change:** Add a placeholder container for future board & HUD components.  
- **Verify:** `npm run lint` → exit code 0  

### T-05: Add Route‑Level Boundaries (`loading.tsx`, `error.tsx`, `not-found.tsx`)
- **Status:** pending  
- **Covers:** AC-1  
- **Files:**  
  - `chess-next-scaffold/src/app/loading.tsx` (new)  
  - `chess-next-scaffold/src/app/error.tsx` (new)  
  - `chess-next-scaffold/src/app/not-found.tsx` (new)  
- **Change:** Each file renders a minimal skeleton (`<p>` with a message).  
- **Verify:** `npm run lint` → exit code 0  

### T-06: Add SCSS Design Tokens & Import
- **Status:** pending  
- **Covers:** AC-9  
- **Files:**  
  - `chess-next-scaffold/src/styles/_variables.scss` (new)  
  - `chess-next-scaffold/src/styles/_mixins.scss` (new)  
  - `chess-next-scaffold/src/app/globals.css` (modify)  
- **Change:**  
  - Create `_variables.scss` and `_mixins.scss` with the token groups from the spec (spacing scale, colors, mixins).  
  - Add `@import "./styles/_variables.scss";` and `@import "./styles/_mixins.scss";` after the Tailwind import in `globals.css`.  
- **Verify:** `npm run lint` → exit code 0  

## Open Decisions
- None – all decisions are explicitly documented and no additional approvals are required.
