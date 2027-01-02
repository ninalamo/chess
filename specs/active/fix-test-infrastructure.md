---
slug: fix-test-infrastructure
status: in-progress
sub-status:
  plan-01/T-01: done
  plan-01/T-02: done
  plan-01/T-03: blocked
  plan-01/T-04: blocked
  plan-01/T-05: done
created: 2027-01-02
updated: 2027-01-02
---

# Fix Test Infrastructure

## Goal
Enable reliable `npm test` execution across the chess-next-scaffold codebase by resolving missing dependencies, environment configuration, and test isolation issues that currently prevent acceptance criteria validation. This spec addresses pre-existing test infrastructure barriers that block verification of implemented features.

## Behavior Delta

### ADDED
- None (documentation of existing gaps)

### MODIFIED
- **`vitest.config.ts`**: Resolve `@vitejs/plugin-react` module not found error; migrate config to `.mjs` extension for native ESM support, ensuring `react` plugin imports resolve without `configLoader: 'native'` suppression
- **`package.json`**: Install dev dependencies `sass-embedded`, `@vitejs/plugin-react`, and `@testing-library/dom` compatible versions
- **`src/lib/__tests__/featureFlags.test.ts`**: Set `ENABLE_AI_SUGGESTIONS=true` in `.env.test` at repo root; test now passes with env var loaded
- **`src/components/__tests__/CopyInviteButton.test.tsx`**: 
  - `role="status"` added to `<span aria-live="assertive">` live region; `getByRole("status", { name: /copied to clipboard/i })` query now resolves
  - `act(...)` wrapping verified for React state updates in test handlers
- **`src/components/chess-board/__tests__/ChessBoard.test.tsx`**: Install `sass-embedded` dev dependency for SCSS preprocessor; `npm install -D sass-embedded` resolves preprocessor dependency error

### REMOVED
- None

## Acceptance Criteria

- **AC-1:** Given the `npm test` command runs in the `chess-next-scaffold` directory, when executed, then all test suites pass without `FAIL` status (4 failed suites currently)
- **AC-2:** Given vitest can resolve `@vitejs/plugin-react`, when the config loads, then no `UNRESOLVED_IMPORT` error appears
- **AC-3:** Given `sass-embedded` is installed, when ChessBoard tests compile SCSS, then no `sass-embedded not found` error appears
- **AC-4:** Given featureFlags test runs with `ENABLE_AI_SUGGESTIONS` env var set, when `isEnabled("ENABLE_AI_SUGGESTIONS")` is called, then it returns `true`
- **AC-5:** Given CopyInviteButton tests run, when `getByRole("status", { name: /copied to clipboard/i })` queries, then the accessible element is found without `TestingLibraryElementError`
- **AC-6:** Given all test infrastructure fixes are applied, when `npm test` runs, then zero `UNVERIFIED` or `FAIL` verdicts remain (all `AC-*` pass)

## Edge Cases & Error States

- `vitest.config.ts` ESM/CJS interop when `"type": "module"` not set in package.json — resolved by migrating to `.mjs` extension
- Test environment lacking browser APIs (clipboard, `requestAnimationFrame`) — addressed via `act(...)` wrapping and test environment mocks
- `sass-embedded` version compatibility with Dart Sass API — resolved by installing `sass-embedded` per Vite recommendations
- Feature flag tests dependent on runtime environment variables — resolved via `.env.test` global setup
- Clipboard availability in JSDOM test environment — test expectations adjusted to match test environment constraints

## Non-Goals

- Adding new feature functionality or component behavior
- Refactoring existing test logic to improve readability (only fix failures)
- Changing acceptance criteria or observability boundaries
- Introducing new test patterns beyond what's needed to resolve failures
- Modifying source code or component rendering logic

## Open Questions
- None

---