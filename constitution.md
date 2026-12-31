---
scope: standalone
status: approved
version: 1.6.0
spec-root: specs/active
created: 2026-12-30
updated: 2026-12-31
---

# Constitution: Multiplayer Chess Repository

## 1. Repository Topology & SDD Boundaries
| Repo / Project | Path | Git Root | Stack(s) | Base Branch | SDD Mode | Spec Root | Specialist Agent |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `multiplayer-chess` | `chess-next-scaffold/` | `.\.git` | `Next.js App Router (TypeScript)` | `master` | `standalone` | `specs/active` | `manual` |

- **Code location:** Application code lives in `chess-next-scaffold/` (created by `00-bare-scaffold`), kept to the standard `create-next-app` layout enforced in `chess-next-scaffold/AGENTS.md`. Run commands (`npm run dev`, `npm run build`, `npm run lint`, etc.) and place new app/component/domain files inside `chess-next-scaffold/`. New app/UI/domain files MUST go under `chess-next-scaffold/src/app/**`; static assets go under `chess-next-scaffold/public/`; config (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `package.json`, `.gitignore`, `.env.local`) stays at the scaffold root.

```
chess-next-scaffold/   (enforced create-next-app / App Router + src/ layout)
├── public/                 # Static assets served from the root URL (/)
│   ├── next.svg
│   └── vercel.svg
├── src/                    # Source directory (srcDir: true in next.config.ts)
│   └── app/                # App Router (file-system based routing)
│       ├── layout.tsx      # Root layout (required, wraps all pages)
│       ├── page.tsx        # Home page UI (/)
│       ├── globals.css     # Global styles (Tailwind CSS)
│       └── favicon.ico     # App favicon
├── next.config.ts          # Next.js config (srcDir: true, Tailwind turbopack)
├── tsconfig.json           # TS config (paths: @/* -> ./*)
├── package.json            # Deps and scripts (dev, build, start)
├── eslint.config.mjs       # ESLint config
├── .env.local              # Local env vars (gitignored) — never commit secrets
└── .gitignore              # Git ignore rules
```

### Spec File Placement & Ordering
- All specification files **MUST** reside under `specs/active/<slug>.md` (where `<slug>` is the kebab-case identifier for the feature/area).
- The constitution enforces a **mandatory ordering gate**: `plan`, `implement`, and `verify` skills refuse to run unless the governing `constitution.md` has `status: approved`.
- Specs are developed in **UI-first order** (preserving only already-implemented baseline work):
  1. **Implemented baseline** (`00-bare-scaffold`) stays in place.
  2. **Rendered pages & UI game elements first** (`06`, `07`, `08`, `11`) may be planned and implemented ahead of all unimplemented logic and infra specs using typed mock/stubbed adapters (including a stubbed board/move helper for `01`, and a stubbed sprite catalog / `localStorage` preview adapter for `11-ui-piece-customization-page` so chess pieces can be edited from the get-go).
  3. **Game logic & skin config next** (`01`, `02`, `09`), followed by **infrastructure & persistence wiring** (`03`, `04`, `05`, `10`).
  4. Each spec lists its runtime `Depends On` by slug; when planning UI-first, unmet logic/infra dependencies are satisfied via explicit mock/stub boundaries noted in the plan (not by skipping or weakening server authority later).
- **Never silently overwrite** an existing spec. If `specs/active/<slug>/spec.md` exists, the skill must show its current `status` and ask whether to revise, pick a new `<slug>`, or leave it untouched (revision gate).
- Artifact tracking: `constitution.md` and `specs/` are `local-excluded (user-managed)` — do not edit `.gitignore` or `.git/info/exclude` automatically.

- **Cross-boundary contract ownership (if shared/hybrid):** N/A - standalone repo, no cross-repo contracts
- **Excluded repos (if any):** None

## 2. Non-Negotiable Engineering Guardrails

- **Architecture & restraint:** Server-authoritative chess integrity (move legality, check, checkmate, stalemate, draw detection via chess.js on server); client-side chess.js checks strictly as UX previews; reject any move disagreeing with persisted Postgres state; atomic Postgres transaction/RPC with optimistic concurrency checking and idempotency keys; compute remaining clocks and flag-fall adjudication from persisted server timestamps and increments only
- **Dependencies:** Only approved packages (`next`, `@supabase/ssr`, `@supabase/supabase-js`, `chess.js`, `rem` units and SCSS variables/mixins); any new runtime dependency must be justified in the approved spec/plan first; justify any new dependency in approved spec/plan first
- **Data, schema & migrations:** Enable RLS with least-privilege policies on every exposed table in versioned SQL migrations alongside the spec; validate all inputs (UCI/SAN, promotion piece, game ID, time controls, invites) at the BFF boundary before domain or DB calls; enforce rate limits and non-leaking errors; isolate chess domain rules and clock math in pure, framework-agnostic TypeScript modules decoupled from React, Next.js, and Supabase I/O for unit testing
- **Security & privacy:** Auth/authz via Supabase RLS with least-privilege policies; secrets hygiene: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in client contexts, `SUPABASE_SECRET_KEY` strictly in server-only runtimes; never introduce legacy `anon` or `service_role` keys; keep Realtime payloads minimal (delta/ID/compact FEN) and strictly below 256 KB; never host persistent multiplayer WebSockets in Vercel Functions
- **Code style & non-linter conventions:** `rem` units and SCSS variables/mixins instead of hardcoded `px` values or raw hex color codes; keep board controls responsive and keyboard accessible; strict TypeScript; prefer platform primitives and approved packages
- **Mermaid diagram hygiene:** When authoring Mermaid blocks in specs or plans:
  1. Always double-quote node labels, subgraph titles, and edge labels that contain special characters (`(`, `)`, `[`, `]`, `/`, `<`, `>`, `:`, `"`, `&`).
  2. Never start an unquoted node label with `/` (triggers parallelogram shape syntax) or embed raw `<tag>` placeholders (use `&lt;id&gt;` or plain text).
  3. Close every `subgraph` with `end`, and never repeat the diagram header (e.g., duplicate `stateDiagram-v2`).
  4. In `sequenceDiagram`, use `alt ... else ... end` (never two consecutive `alt` blocks), and keep participant IDs free of `()`.
  5. Use valid `style` properties only (e.g., `fill:`, `stroke:`, `stroke-width:`) and define `classDef` before referencing `:::class`.

## 3. Testing, Quality & Verified Commands

- **Testing standard:** TDD/BDD posture; write domain tests (legality, castling, en passant, promotion, termination, rejections) and integration tests (concurrent move conflicts, seat auth, RLS, BFF validation); unit testing of pure chess domain modules; mandatory tests for new handlers/services
- **Verified commands (per repo/stack):**
  - `chess repo`: build `npm run build`, test `npm test`, lint/format `npm run lint` (all confirmed on disk; mark missing ones clearly as `none configured`)

## 4. Boundary & Stack-Agent Routing

- **Single-stack isolation:** Each implementation task targets one repo and one stack/agent.
- **Cross-stack / cross-repo handoffs:** Never let one specialist agent edit another stack's files; sequence contract producer before consumer via ordered plans (`depends-on`).

## 5. Git, Branch, Worktree & Artifact Policy

- **Git safety:** Never auto-commit, auto-push, rebase, merge, reset, clean, or force-delete branches/worktrees.
- **Worktree per spec:** Named directly after `<slug>`. For **cross-boundary** specs touching multiple Git repos, coordinate matching `<slug>` branches/worktrees inside **each participating repo** (not per plan or task).
- **Artifact tracking:** `constitution.md` and `specs/` are `local-excluded (user-managed)`.

## 6. Hard Enforcement vs. Soft Rules

- **Enforced by tooling / permissions:** Verified CI OpenCode analyzers and checks; git/permission linters; rules suites; test suites
- **Enforced by agent/skill discipline:** Architectural and conventions; doc lifecycle restraint; reuse-first; spec

## 7. Predecessor Gate, Exceptions & Amendments

- **Predecessor rule:** `spec`, `plan`, `implement`, and `verify` must refuse to run unless this constitution is `status: approved`.
- **Exceptions:** Require explicit user approval recorded in the active plan/spec decisions—never silent bypass.
- **Amendments:** Changes here require resetting `status: approved`, bumping `version`, flagging impacted active specs, and explicit user re-approval.

## Open Decisions

- **<tech-stack>: RESOLVED — `1.6.0`.** Stack is pinned by the enforced scaffold (`chess-next-scaffold/AGENTS.md` + `next.config.ts` `srcDir: true`) and Section 2 guardrails: **Next.js 16 App Router (TypeScript)**, **Tailwind CSS v4**, **Supabase** (`@supabase/ssr`, `@supabase/supabase-js`), **chess.js**. `@/*` → scaffold root (`tsconfig.json`). Supabase features and chess.js integration points are defined per-spec (see `03-infra-auth-and-schema`, `04-infra-move-and-match-bff`, `01-logic-chess-core`) — no discovery needed before spec drafting.
- `<test-framework>`: Select and configure test runner/jest/vitest setup for domain and integration tests