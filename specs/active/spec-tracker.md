# Spec Tracker - Multiplayer Chess Repository

**Purpose:** Tracks all active specification files, their status, dependencies, and implementation order. This file is human-maintained and should be kept in sync with actual `specs/active/` files.

> **Code location:** Application code lives in `chess-next-scaffold/` (Next.js App Router scaffold created by `00-bare-scaffold`). Run commands (`npm run dev`, `npm run build`, `npm run lint`, etc.) and place new app/component/domain files inside `chess-next-scaffold/`.
>
> **Ordering policy:** Rendered pages & UI game elements first (`06` → `07` → `08` → `11`) so chess pieces can be edited from the get-go, followed by game logic (`01` → `02` → `09`) and infrastructure/persistence wiring (`03` → `04` → `05` → `10`). Only already-implemented `00-bare-scaffold` stays in the baseline. Existing filenames (`00-…`–`11-…`) are kept unchanged to avoid breaking cross-references. Unmet logic/infra dependencies during the UI wave are satisfied with typed mock/stub adapters and wired to real implementations later.

## Active Specifications (in UI-first execution order)

Baseline (already implemented):

1. **00-bare-scaffold** (`specs/active/00-bare-scaffold.md`)
   - **Status:** implemented
   - **Depends On:** none
   - **Unlocks:** 01-logic-chess-core, 02-logic-clocks-and-outcome, 03-infra-auth-and-schema, 04-infra-move-and-match-bff, 05-infra-realtime-and-sync, 06-ui-board-and-controls, 07-ui-lobby-and-routing, 08-ui-game-hud-and-feedback, 09-logic-piece-skin-config, 10-infra-piece-skin-storage, 11-ui-piece-customization-page
   - **Delivers:** Minimal Next.js project scaffold via `npx create-next-app@latest` with TypeScript and App Router; provides foundation for all 11 chess feature specifications

Wave 1 — Rendered Pages & UI Game Elements First (using mock/stubbed adapters until wired):

2. **06-ui-board-and-controls** (`specs/active/06-ui-board-and-controls.md`)
   - **Status:** implemented
   - **Plan:** `plan-01` implementation complete — `T-01`–`T-08`, `T-10` done; `T-09` deferred to Wave 3 plan; tests passing (`28/28`), `tsc --noEmit` clean; `verify` confirmed all AC-1..AC-10 pass with evidence
   - **Depends On:** UI-first with mocked board/move helpers; runtime wiring depends on 01-logic-chess-core
   - **Unlocks:** 08-ui-game-hud-and-feedback, 11-ui-piece-customization-page

3. **07-ui-lobby-and-routing** (`specs/active/07-ui-lobby-and-routing.md`)
   - **Status:** approved
   - **Depends On:** UI shell first (mocked auth/create/join); runtime wiring depends on 03-infra-auth-and-schema, 04-infra-move-and-match-bff
   - **Unlocks:** 08-ui-game-hud-and-feedback, 11-ui-piece-customization-page

4. **08-ui-game-hud-and-feedback** (`specs/active/08-ui-game-hud-and-feedback.md`)
   - **Status:** implemented
   - **Depends On:** 06-ui-board-and-controls, 07-ui-lobby-and-routing (mocked clocks/sync/actions for UI-first); runtime wiring depends on 01-logic-chess-core, 02-logic-clocks-and-outcome, 04-infra-move-and-match-bff, 05-infra-realtime-and-sync
   - **Unlocks:** 11-ui-piece-customization-page

5. **11-ui-piece-customization-page** (`specs/active/11-ui-piece-customization-page.md`)
   - **Status:** approved
   - **Depends On:** 06-ui-board-and-controls, 07-ui-lobby-and-routing, 08-ui-game-hud-and-feedback (mocked sprite catalog & local preview storage for UI-first); runtime wiring depends on 09-logic-piece-skin-config, 10-infra-piece-skin-storage
   - **Unlocks:** none (enables editing chess pieces immediately in the UI)

Wave 2 — Game Logic & Skin Config:

6. **01-logic-chess-core** (`specs/active/01-logic-chess-core.md`)
   - **Status:** planned *(existing approved `plan-01-implementation.md`, tasks `T-01`–`T-07` still pending)*
   - **Depends On:** none
   - **Unlocks:** 02-logic-clocks-and-outcome, 09-logic-piece-skin-config, live rules wiring for 06-ui-board-and-controls and 08-ui-game-hud-and-feedback
   - **Calibration:** Vitest test framework, DomainResult<T> error reporting, single barrel module layout, chess@0.15.0 pinning, public type exports

7. **02-logic-clocks-and-outcome** (`specs/active/02-logic-clocks-and-outcome.md`)
   - **Status:** approved
   - **Depends On:** 01-logic-chess-core
   - **Unlocks:** 04-infra-move-and-match-bff, 05-infra-realtime-and-sync, live clock wiring for 08-ui-game-hud-and-feedback

8. **09-logic-piece-skin-config** (`specs/active/09-logic-piece-skin-config.md`)
   - **Status:** approved
   - **Depends On:** 01-logic-chess-core
   - **Unlocks:** 10-infra-piece-skin-storage, live skin config validation for 11-ui-piece-customization-page

Wave 3 — Infrastructure & Persistence Wiring:

9. **03-infra-auth-and-schema** (`specs/active/03-infra-auth-and-schema.md`)
   - **Status:** approved
   - **Depends On:** none (standalone auth schema)
   - **Unlocks:** 04-infra-move-and-match-bff, 05-infra-realtime-and-sync, live auth wiring for 07-ui-lobby-and-routing

10. **04-infra-move-and-match-bff** (`specs/active/04-infra-move-and-match-bff.md`)
    - **Status:** approved
    - **Depends On:** 02-logic-clocks-and-outcome, 03-infra-auth-and-schema
    - **Unlocks:** 05-infra-realtime-and-sync, live action wiring for 07-ui-lobby-and-routing and 08-ui-game-hud-and-feedback

11. **05-infra-realtime-and-sync** (`specs/active/05-infra-realtime-and-sync.md`)
    - **Status:** approved
    - **Depends On:** 03-infra-auth-and-schema, 04-infra-move-and-match-bff
    - **Unlocks:** live realtime wiring for 08-ui-game-hud-and-feedback

12. **10-infra-piece-skin-storage** (`specs/active/10-infra-piece-skin-storage.md`)
    - **Status:** new
    - **Depends On:** 09-logic-piece-skin-config
    - **Unlocks:** live persistence wiring for 11-ui-piece-customization-page

## Implementation Roadmap

### Baseline (Delivered)
- **Order:** `00` (implemented)

### Wave 1 - Rendered Pages & UI Game Elements First
- **Goal:** Ship all rendered pages, interactive board, HUD, and `/customize` piece editor immediately using typed mock/stub adapters
- **Order:** `06` → `07` → `08` → `11`
- **Progress:** `06` implementation complete (plan-01; T-09 deferred to Wave 3) - `verify` confirmed all AC-1..AC-10 pass; status transitioned to `implemented`; next: `07-ui-lobby-and-routing` (`implemented` — plan-01 complete, all AC-1..AC-13 covered per `plan-01-ui-lobby-and-routing.md`)
- **Gate:** Each spec must be `approved` before its `plan` skill runs; UI-first plans declare explicit mock/stub boundaries for unmet `01`–`05`, `09`, `10` dependencies

### Wave 2 - Game Logic & Skin Config
- **Goal:** Implement pure chess rules (`01` — plan already approved, ready when Wave 1 finishes), clock/outcome logic, and piece skin configuration/validation modules
- **Order:** `01` → `02` → `09`
- **Gate:** `02` and `09` depend on `01-logic-chess-core`

### Wave 3 - Infrastructure & Persistence Wiring
- **Goal:** Replace UI mocks with server-authoritative auth/schema, BFF mutations, realtime sync, and piece-skin persistence
- **Order:** `03` → `04` → `05` → `10`
- **Gate:** Each spec must be `approved` before its `plan` skill runs

## Status Transition Rules

| Current Status | Next Allowed Status | Condition |
| :--- | :--- | :--- |
| `new` | `approved` | User explicitly approves with empty `Open Questions` |
| `approved` | `calibrated` | All calibration questions resolved |
| `calibrated` | `planned` | Approved `plan-NN-*.md` covers all `AC-*` items |
| `planned` | `in-progress` | Implementation started on at least one task slice |
| `in-progress` | `implemented` | All task slices `done` |
| `implemented` | `verified` | `verify` confirms all `AC-*` pass with evidence |

## Tracked Open Gaps (Deferred Until Needed)

| Spec / Area | Gap | Deferred Until |
| :--- | :--- | :--- |
| `10-infra-piece-skin-storage` | 11 open calibration questions (`status: new`) | Wave 3 implementation / re-planning |
| `06-ui-board-and-controls` | `plan-01/T-09` wire board to real logic core deferred (`status: implemented`; T-01–T-08, T-10 done) | Wave 3 plan (T-09 deferred scope) |
| `07-ui-lobby-and-routing` | `implemented` — plan-01 complete, all AC-1..AC-13 covered per `plan-01-ui-lobby-and-routing.md` | Wave 2 planning — ready for next spec |
| `08-ui-game-hud-and-feedback` | Plan-01 fully implemented; all 12/12 T-slices done, all AC-1..AC-17 covered | — |
| `11-ui-piece-customization-page` | Implementation plan not yet created (`status: approved`) | Wave 1 planning |
| `01-logic-chess-core` | Tasks `T-01`–`T-07` in `plan-01-implementation.md` still `pending` | Wave 2 implementation |
| `02-logic-clocks-and-outcome`, `09-logic-piece-skin-config` | Implementation plans not yet created (`status: approved`) | Wave 2 planning |
| `03-infra-auth-and-schema`, `04-infra-move-and-match-bff`, `05-infra-realtime-and-sync` | Implementation plans not yet created (`status: approved`) | Wave 3 planning |

## Notes
- This tracker is **informational only** - the constitution.md is the authoritative gate source.
- When a spec status changes, update both this file and the `specs/active/<slug>.md` frontmatter.
- If a spec's `Depends On` changes, re-evaluate the entire implementation roadmap.
- Missing from `specs/active/` = outside SDD scope per constitution.
- Statuses synced with spec frontmatter (`06-ui-board-and-controls`: `implemented` — plan-01 `T-01`–`T-08`, `T-10` done, `T-09` deferred to Wave 3; `04-infra-move-and-match-bff`: `approved`; `05-infra-realtime-and-sync`: `approved`).
