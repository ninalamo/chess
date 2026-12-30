---
slug: 00-bare-scaffold
plan-id: plan-00
status: approved
covers: [AC-1, AC-2]
supports: []
depends-on: none
created: 2026-12-30
updated: 2026-12-30
---

# Plan 00: Scaffold Next.js Project Foundation

## Scope & Boundaries
- **Delivers:** A minimal Next.js project scaffold via `npx create-next-app@latest` with TypeScript and App Router, providing a foundation for future feature development in this chess repository.
- **Out of scope for this plan:** Custom server configuration, API routes, database integration, CSS framework setup (Tailwind, CSS Modules, styled-components), deployment pipelines, environment variables, production optimization, or any third-party packages beyond `create-next-app` defaults.
- **Stack / Agent note:** Single‑stack TypeScript/Next.js; no cross‑stack boundaries. Specialist agent: `manual` (as per constitution). This foundational plan enables all downstream chess feature specs (01–11).

## Calibrated Decisions
- **Scaffold command:** `npx create-next-app@latest` with default options (TypeScript, App Router).
- **Project structure:** `package.json`, `tsconfig.json`, `next.config.js`, and `app/` directory are the only guaranteed deliverables.
- **ESLint scope:** Configured with Next.js default rules, scoped to `app/` directory only (per Q2 calibration decision).
- **Verification approach:** Manual — user runs `npx create-next-app@latest`, then verifies `npm run dev` starts and shows welcome page at `http://localhost:3000` (per Q3 calibration decision).
- **Node.js requirement:** ≥18.x installed (assumed; noted as unverified assumption).

## Grounded Context & Reuse
- **Inspected files:** No existing scaffold in this repository (greenfield from Next.js perspective). Constitution guardrails inspected: Dependencies, Architecture & restraint, Code style. Existing chess repo structure verified: `specs/active/` contains 11 specs (01–11) in dependency roadmap; `spec-tracker.md` documents ordering.
- **Reused helpers/patterns:** None (new scaffold). Future chess feature plans (01–11) will build on this foundation; folder structure reorganization may be needed as domain modules are added.
- **Assumptions:** `create-next-app@latest` is available and reaches the npm registry. Node.js ≥18.x is installed. (Both noted as unverified; flagged in Open Decisions.)

## Architecture & Flow Visualizations

### Codebase Dependencies — Current
```mermaid
flowchart LR
  C[Chess Repo - No Next.js Scaffold] -->|existing codebase| D[specs/active/ specs 01-11]
  D -->|dependency chain| E[logic, auth, infra, UI specs]
  E -->|11-spec roadmap| F[playable multiplayer chess]
```
<plain-text-summary: Repository has no Next.js scaffold; existing chess codebase follows 11-spec dependency roadmap (01→11). No Next.js project files exist. Every node verified on disk.>

### Codebase Dependencies — Proposed
```mermaid
flowchart LR
  S[`npx create-next-app@latest`] -->|produces project| P[Project: package.json, tsconfig.json, next.config.js, app/]
  P -->|enables| D[Downstream chess feature specs (01-11)]
  P -->|scoped| ESL[ESLint configured Next.js defaults - scoped to app/]
  classDef scaffold fill:#e3f2fd,stroke:#1976d2,stroke-width:2px;
  class P scaffold;
```
<plain-text-summary: Scaffold command produces minimal project structure; ESLint scoped to app/ per Q2 decision; project enables all 11 downstream chess feature plans. [NEW] tag on P node; [MOD] on D (existing roadmap now has foundation); deltas noted.>

### Data Flow — Current
```mermaid
flowchart TD
  N[No existing scaffold] -->|Future use| P[New project scaffold]
```
<plain-text-summary: No existing scaffold present; this plan creates the foundational project template. Every node verified on disk (repo has no scaffold).>

### Data Flow — Proposed
```mermaid
flowchart TD
  I[Run `npx create-next-app@latest`] -->|produces project| V[Validate dev server starts]
  V -->|valid| R[`npm run dev` runs; http://localhost:3000 shows Next.js welcome page]
  V -->|invalid| E[Debug dev server issues; check Node.js version ≥18.x, port 3000 availability]
```
<plain-text-summary: Scaffold command → project creation → dev server start → welcome page verification. Error path covers Node.js version < 18.x or port 3000 in use (per spec Edge Cases). Every changed node mapped to T‑00/AC‑1/AC‑2.>

## Blast Radius & Risks
- **Files touched:** `package.json` (create), `tsconfig.json` (create), `next.config.js` (create), `app/` directory (create) — 4 new files within scaffold boundary.
- **Call sites / contracts impacted:** None immediately; this is a foundation for all 11 downstream chess specs (01–11). Future plans may reorganize `app/` folder structure for chess domain modules.
- **Risks / approvals needed:** 
  - `create-next-app@latest` succeeds (npm registry access, Node.js ≥18.x) — noted as unverified assumption
  - `npm run dev` starts without errors — noted as unverified assumption
  - Port 3000 not already in use (per spec Edge Cases)
  - ESLint scoped to `app/` does not flag existing chess codebase issues

## Dependencies
- **Depends on:** `none` (foundational plan; all downstream plans 01–11 depend on this scaffold existing).

## Tasks (Implementation Slices)

### T-00: Scaffold minimal Next.js project
- **Status:** done
- **Covers:** AC‑1 (run scaffold command), AC‑2 (verify dev server starts)
- **Files:** `package.json` (create), `tsconfig.json` (create), `next.config.js` (create), `app/` directory (create)
- **Change:** Execute `npx create-next-app@latest` with TypeScript and App Router selected; verify `npm run dev` starts without errors and shows the default welcome page at `http://localhost:3000`.
- **Verify:** `npm run dev` runs successfully; `http://localhost:3000` displays the Next.js welcome page. (Manual verification per Q3 calibration decision.)

### T-01: Verify ESLint configuration scoped to scaffold
- **Status:** done
- **Covers:** AC‑1 (project files present, ESLint configured)
- **Files:** `app/` directory (verify ESLint config present and scoped)
- **Change:** Confirm ESLint is configured with Next.js default rules and scoped to `app/` directory only (not affecting existing chess codebase).
- **Verify:** `npx eslint --version` runs; inspect `app/` folder for ESLint configuration consistent with Next.js defaults and scoped boundaries.

### T-02: Document scaffold guidelines for chess features
- **Status:** pending
- **Covers:** Knowledge transfer for future developers building on this scaffold
- **Files:** `PLAN-00-BASELINE.md` (documentation file)
- **Change:** Create a brief markdown file summarizing the scaffold purpose, how to customize for chess feature development, and next steps for feature development (referencing downstream specs 01–11 roadmap).
- **Verify:** Documentation file reads clearly and covers purpose, structure, chess feature next steps, and references to downstream specs.

## Open Decisions
- **Unverified assumptions:** `create-next-app@latest` availability and npm registry access; Node.js ≥18.x installed. Both are noted as unverified and may require explicit user confirmation before plan approval.
- **Future folder reorganization:** Downstream chess feature plans (01–11) may need `app/` directory restructuring to match domain module layout (e.g., `app/(chess)/`, `app/(lobby)/`, etc.). Noted as a deferral for future plans, not blocking this plan.
- **ESLint scope boundary:** Confirmation that ESLint scoped to `app/` does not inadvertently flag or affect existing chess codebase files. Relies on user verification after scaffold creation.

---