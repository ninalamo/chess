---
slug: 00-bare-scaffold
plan-id: plan-00
status: draft
covers: [AC-1, AC-2]
supports: []
depends-on: none
created: 2026-12-30
updated: 2026-12-30
---

# Plan 00: Bare Next.js Scaffold

## Scope & Boundaries
- **Delivers:** A minimal Next.js project scaffold via `npx create-next-app@latest` with TypeScript and App Router, providing a foundation for future feature development.
- **Out of scope for this plan:** Custom server configuration, API routes, database integration, CSS framework setup (Tailwind, CSS Modules, styled-components), deployment pipelines, environment variables, production optimization, or any third-party packages beyond `create-next-app` defaults.
- **Stack / Agent note:** Single‑stack TypeScript/Next.js; no cross‑stack boundaries. Specialist agent: `manual` (as per constitution).

## Calibrated Decisions
- **Scaffold command:** `npx create-next-app@latest` with default options (TypeScript, App Router).
- **Project structure:** `package.json`, `tsconfig.json`, `next.config.js`, and `app/` directory are the only guaranteed deliverables.
- **Tooling:** ESLint configured with Next.js default rules; Tailwind CSS optional but not required.

## Grounded Context & Reuse
- **Inspected files:** No existing scaffold in this repository (greenfield). Constitution guardrails inspected: Dependencies, Architecture & restraint, Code style.
- **Reused helpers/patterns:** None (new scaffold). Future projects may reuse this scaffold structure.
- **Assumptions:** `create-next-app@latest` is available and reaches the npm registry. Node.js ≥18.x is installed.

## Architecture & Flow Visualizations

### Current State
```mermaid
flowchart TD
  N[No existing scaffold] -->|Future use| P[New project scaffold]
```
<plain-text-summary: No existing scaffold present; this plan creates the foundational project template.>

### Proposed State
```mermaid
flowchart TD
  C[Run `npx create-next-app@latest`] -->|produces| P[Project with package.json, tsconfig.json, next.config.js, app/]
  P -->|opens| D[Developer begins coding immediately]
```
<plain-text-summary: Scaffold command produces minimal project structure enabling immediate development start.>

## Blast Radius & Risks
- **Files touched:** `package.json` (modify, add scripts), `tsconfig.json` (create), `next.config.js` (create), `app/` directory (create).
- **Call sites / contracts impacted:** None immediately; this is a foundation for future work.
- **Risks / approvals needed:** Ensure `create-next-app@latest` succeeds; verify Node.js version compatibility; confirm npm registry access.

## Dependencies
- **Depends on:** `none` (foundational plan; all downstream plans depend on this scaffold existing).

## Tasks (Implementation Slices)

### T-00: Scaffold minimal Next.js project
- **Status:** pending
- **Covers:** AC‑1 (run scaffold command), AC‑2 (verify dev server starts)
- **Files:** `package.json` (modify), `tsconfig.json` (create), `next.config.js` (create), `app/` directory (create)
- **Change:** Execute `npx create-next-app@latest` with TypeScript and App Router selected; verify `npm run dev` starts without errors and shows the default welcome page at `http://localhost:3000`.
- **Verify:** `npm run dev` runs successfully; `http://localhost:3000` displays the Next.js welcome page.

### T-01: Verify scaffold structure and ESLint setup
- **Status:** pending
- **Covers:** AC‑1 (project files present), AC‑2 (ESLint configured)
- **Files:** `package.json` (verify), `next.config.js` (verify), `app/` directory (verify)
- **Change:** Confirm ESLint is configured with Next.js default rules; inspect `app/` folder for default page file.
- **Verify:** `npx eslint --version` runs; `next.config.js` contains default export.

### T-02: Document scaffold guidelines
- **Status:** pending
- **Covers:** Knowledge transfer for future developers
- **Files:** `PLAN-00-BASELINE.md` (optional documentation file)
- **Change:** Create a brief markdown file summarizing the scaffold purpose, how to customize, and next steps for feature development.
- **Verify:** Documentation file reads clearly and covers purpose, structure, and next steps.

## Open Decisions
- <None — scaffold defaults confirmed.>
