# Plan 00 Baseline Documentation

**Scaffold:** `00-bare-scaffold` — Minimal Next.js project foundation  
**Status:** Implemented (T-00 scaffold, T-01 ESLint verification, T-02 documentation complete)  
**Created:** 2026-12-30  
**Purpose:** Documents the scaffold foundation enabling all 11 chess feature specifications (01–11) in the repository's dependency roadmap.

## 1. Scaffold Purpose

This plan delivers a minimal Next.js project scaffold via `npx create-next-app@latest` with TypeScript and App Router, providing a foundation for future feature development in this chess repository. The scaffold is intentionally minimal — it does not include custom server configuration, API routes, database integration, CSS frameworks, deployment pipelines, environment variables, or production optimization.

**Deliverables from plan-00:**
- `chess-next-scaffold/` project directory containing:
  - `package.json` — Next.js 16.5.3, React 19.3.1, TypeScript defaults
  - `tsconfig.json` — strict TypeScript configuration
  - `next.config.js` / `next.config.ts` — App Router enabled, ESLint configured
  - `app/` directory — `page.tsx`, `layout.tsx`, `globals.css`, `favicon.ico`
- ESLint configured with Next.js default rules, scoped to `app/` directory
- Verified: `npm run dev` starts successfully; `http://localhost:3000` displays Next.js welcome page
- Verified: `npx eslint --version` runs; `eslint app/` exits with code 0 (no lint errors on scaffold `app/`)

## 2. How to Customize for Chess Feature Development

### Project Structure
The scaffold's `app/` directory follows Next.js App Router conventions. Future chess domain modules may reorganize `app/` into domain-scoped folders (e.g., `app/(chess)/`, `app/(lobby)/`, `app/(game)/`) as specified in downstream specs (01–11). Do not reorganize until downstream plans define the required layout.

### Available Scripts
| Script | Purpose |
|--------|---------|
| `npm run dev` | Start development server with Turbopack (`http://localhost:3000`) |
| `npm run build` | Build production bundle |
| `npm run start` | Run built production server |
| `npm run lint` | Run ESLint (scoped to `app/` directory) |

### Adding Chess Domain Logic
Downstream specs (01–11) will build on this scaffold. The foundational Next.js setup enables:
- Type-safe page and component development
- ESLint enforcement with Next.js recommended rules
- Fast refresh during development (`npm run dev`)
- Production build optimization (`npm run build`)

Do not add third-party packages beyond `create-next-app` defaults without updating the plan and getting approval.

### Customizing for Chess Domain
- **Board UI:** Specs 06 (`ui-board-and-controls`) and 07 (`ui-lobby-and-routing`) will define chess board rendering and routing
- **Clock & HUD:** Specs 02 (`logic-clocks-and-outcome`), 05 (`infra-realtime-and-sync`), 08 (`ui-game-hud-and-feedback`) will add clock and feedback logic
- **Piece Skins:** Specs 09–11 will add piece customization persistence and pages
- **BFF Integration:** Specs 04 (`infra-move-and-match-bff`), 05 (`infra-realtime-and-sync`) will add backend-for-frontend layer

### Next Steps for Feature Development
1. Review downstream spec `01-logic-chess-core` for domain module requirements
2. Review `spec-tracker.md` for dependency ordering and approval gates
3. Ensure `00-bare-scaffold` remains the foundation — do not remove or restructure scaffold files needed by downstream plans
4. Begin planning `01-logic-chess-core` (foundational chess domain module; `planned` status; depends on no prior specs)

## 3. Downstream Spec Roadmap Reference

The repository's 11-spec dependency roadmap (in `specs/active/`) defines the implementation order:

**Foundational specs (must be approved before downstream):**
- `01-logic-chess-core` — pure TypeScript chess rules module (`planned`, depends on none)
- `02-logic-clocks-and-outcome` — clock and outcome logic (`approved`, depends on 01)
- `03-infra-auth-and-schema` — authentication and schema (`approved`, standalone)
- `04-infra-move-and-match-bff` — BFF for move validation (`approved`, depends on 02 + 03)
- `05-infra-realtime-and-sync` — realtime sync (`new`, depends on 03 + 04)

**UI specs:**
- `06-ui-board-and-controls` — board and controls (`approved`, depends on 01)
- `07-ui-lobby-and-routing` — lobby and routing (`approved`, depends on 03 + 04)
- `08-ui-game-hud-and-feedback` — HUD and feedback (`draft`, depends on 02 + 04 + 05 + 06 + 07)
- `09-logic-piece-skin-config` — piece skin configuration (`approved`, depends on 01)
- `10-infra-piece-skin-storage` — piece skin storage (`new`, depends on 09)
- `11-ui-piece-customization-page` — customization page (`draft`, depends on 06 + 07 + 08 + 09 + 10)

**Dependency chain:** 01 → 02 → 03 → 04 → 05, and 01 → 06 → 08 → 11, and 01 → 07 → 11, and 09 → 10 → 11

## 4. Verification & Status

This plan's three implementation slices are all complete:

| Slice | Task | Coverage | Status |
|-------|------|----------|--------|
| T-00 | Scaffold minimal Next.js project | AC-1 (run scaffold), AC-2 (verify dev server) | done |
| T-01 | Verify ESLint configuration scoped to scaffold | AC-1 (project files + ESLint configured) | done |
| T-02 | Document scaffold guidelines for chess features | Knowledge transfer for future developers | done |

**Overall spec `00-bare-scaffold` status:** `implemented` (every `plan-00` task `done`)

## 5. Handoff to Next Specification

The next specification in the dependency roadmap is **`01-logic-chess-core`** (`slug: logic-chess-core`, status: `planned`, depends on `none`). This spec provides the authoritative chess domain module wrapping `chess.js` as the server-side legality and state-transition engine.

**To proceed with `01-logic-chess-core`:**
- Re-run `implement` under the `nextjs-react` specialist agent
- The spec's `plan-01- logic-chess-core.md` defines tasks T-00 through T-NN for the domain module
- All AC-1 through AC-8 must be satisfied (strict TypeScript, zero `any`, zero framework imports, DomainResult<T> error handling, etc.)

**Scaffold continuity:** The `chess-next-scaffold` project created in plan-00 remains as the foundation. Do not delete or restructure scaffold files needed by downstream specs until `01-logic-chess-core` defines its module layout requirements.

---
*This file was auto-generated as part of plan-00 T-02 documentation completion. For updates, revise the `specs/active/00-bare-scaffold/plan-00-scaffold.md` task status and re-generate.*
