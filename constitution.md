---
scope: standalone
status: approved
version: 1.0.0
spec-root: specs/active
created: 2026-12-28
updated: 2026-12-28
---

# Constitution: chess

## 1. Repository Topology & SDD Boundaries
| Repo / Project | Path | Git Root | Stack(s) | Base Branch | SDD Mode | Spec Root | Specialist Agent |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `chess` | `.` | `D:\hobby\chess\.git` | Next.js (planned; not yet configured) | `master` | `standalone` | `specs/active` | `nextjs-developer` |

- **Cross-boundary contract ownership:** Not applicable — standalone single-repo SDD.
- **Excluded repos:** All sibling repositories under `D:\hobby` are outside this constitution's scope.

## 2. Non-Negotiable Engineering Guardrails

- **Architecture & restraint:** Reuse-first; reject speculative abstractions. Respect Next.js App Router boundaries. Chess rules and game state must stay mode-agnostic and decoupled from move providers: local two-player, online multiplayer, and AI opponents are selectable drivers behind a pluggable boundary; no AI- or network-specific logic inside core rules.
- **Dependencies:** No adding, swapping, or upgrading packages without explicit user approval.
- **Data, schema & migrations:** Use parameterized queries only. No destructive or non-local database operations, schema changes, or migrations without explicit user approval.
- **Security & privacy:** Secrets stay in server-side environment variables; never commit them or expose them via `NEXT_PUBLIC_*`. Validate inputs at boundaries, including moves and network payloads. Never log sensitive payloads.
- **Code style & non-linter conventions:** Delegate formatting/linting to configured tooling; no hand-written styling rules. None configured yet.

## 3. Testing, Quality & Verified Commands

- **Testing standard:** Strict TDD everywhere — failing test first for every production change, including chess logic, AI/multiplayer boundaries, and UI.
- **Verified commands (per repo/stack):**
  - `chess` (Next.js): build `none configured`, test `none configured`, lint/format `none configured` (no manifests on disk yet).

## 4. Boundary & Stack-Agent Routing

- **Single-stack isolation:** Each implementation task targets this Next.js repo under `nextjs-developer`.
- **Cross-stack / cross-repo handoffs:** None currently. Any future stack addition must sequence contract producer before consumer via ordered plans.

## 5. Git, Branch, Worktree & Artifact Policy

- **Git safety:** Never auto-commit, auto-push, rebase, merge, reset, clean, or force-delete branches/worktrees.
- **Worktree per spec:** Named directly after `<slug>` at `D:\hobby\chess`.
- **Artifact tracking:** `constitution.md` and `specs/` are committed in Git.

## 6. Hard Enforcement vs. Soft Rules

- **Enforced by tooling / permissions:** OpenCode git/permission safety rules; no CI, linters, or test suites configured yet.
- **Enforced by agent/skill discipline:** Architecture boundaries, pluggable gameplay modes, reuse-first, dependency approval, strict TDD, spec lifecycle gates.

## 7. Predecessor Gate, Exceptions & Amendments

- **Predecessor rule:** `spec`, `plan`, `implement`, and `verify` must refuse to run unless this constitution is `status: approved`.
- **Exceptions:** Require explicit user approval recorded in the active plan/spec decisions — never silent bypass.
- **Amendments:** Changes here require resetting `status: draft`, bumping `version`, flagging impacted active specs, and explicit user re-approval.

## Open Decisions

- Package manager, dependency versions, test/lint commands, AI engine strategy, multiplayer transport/protocol, and persistence are unresolved and must be decided in a spec/plan before implementation.
