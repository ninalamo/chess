# Spec Tracker - Multiplayer Chess Repository

**Purpose:** Tracks all active specification files, their status, dependencies, and implementation order. This file is human-maintained and should be kept in sync with actual `specs/active/` files.

## Active Specifications (in dependency order)

Foundational specs (must be approved before downstream specs):

1. **00-bare-scaffold** (`specs/active/00-bare-scaffold.md`)
   - **Status:** implemented
   - **Depends On:** none
   - **Unlocks:** 01-logic-chess-core, 02-logic-clocks-and-outcome, 03-infra-auth-and-schema, 04-infra-move-and-match-bff, 05-infra-realtime-and-sync, 06-ui-board-and-controls, 07-ui-lobby-and-routing, 08-ui-game-hud-and-feedback, 09-logic-piece-skin-config, 10-infra-piece-skin-storage, 11-ui-piece-customization-page
   - **Delivers:** Minimal Next.js project scaffold via `npx create-next-app@latest` with TypeScript and App Router; provides foundation for all 11 chess feature specifications

2. **01-logic-chess-core** (`specs/active/01-logic-chess-core.md`)
   - **Status:** planned
   - **Depends On:** none
   - **Unlocks:** 06-ui-board-and-controls, 08-ui-game-hud-and-feedback, 11-ui-piece-customization-page
   - **Calibration:** Vitest test framework, DomainResult<T> error reporting, single barrel module layout, chess@0.15.0 pinning, public type exports

2. **02-logic-clocks-and-outcome** (`specs/active/02-logic-clocks-and-outcome.md`)
   - **Status:** approved
   - **Depends On:** 01-logic-chess-core
   - **Unlocks:** 04-infra-move-and-match-bff, 05-infra-realtime-and-sync

3. **03-infra-auth-and-schema** (`specs/active/03-infra-auth-and-schema.md`)
   - **Status:** approved
   - **Depends On:** none (standalone auth schema)
   - **Unlocks:** 04-infra-move-and-match-bff

4. **04-infra-move-and-match-bff** (`specs/active/04-infra-move-and-match-bff.md`)
   - **Status:** approved
   - **Depends On:** 02-logic-clocks-and-outcome, 03-infra-auth-and-schema
   - **Unlocks:** 05-infra-realtime-and-sync, 06-ui-board-and-controls, 08-ui-game-hud-and-feedback, 11-ui-piece-customization-page

5. **05-infra-realtime-and-sync** (`specs/active/05-infra-realtime-and-sync.md`)
   - **Status:** new
   - **Depends On:** 03-infra-auth-and-schema, 04-infra-move-and-match-bff
   - **Unlocks:** 08-ui-game-hud-and-feedback

Dependent/UI specs:

6. **06-ui-board-and-controls** (`specs/active/06-ui-board-and-controls.md`)
   - **Status:** approved
   - **Depends On:** 01-logic-chess-core
   - **Unlocks:** 08-ui-game-hud-and-feedback

7. **07-ui-lobby-and-routing** (`specs/active/07-ui-lobby-and-routing.md`)
   - **Status:** approved
   - **Depends On:** 03-infra-auth-and-schema, 04-infra-move-and-match-bff
   - **Unlocks:** 11-ui-piece-customization-page

8. **08-ui-game-hud-and-feedback** (`specs/active/08-ui-game-hud-and-feedback.md`)
   - **Status:** draft
   - **Depends On:** 02-logic-clocks-and-outcome, 04-infra-move-and-match-bff, 05-infra-realtime-and-sync, 06-ui-board-and-controls, 07-ui-lobby-and-routing
   - **Unlocks:** 11-ui-piece-customization-page

9. **09-logic-piece-skin-config** (`specs/active/09-logic-piece-skin-config.md`)
   - **Status:** approved
   - **Depends On:** 01-logic-chess-core
   - **Unlocks:** 10-infra-piece-skin-storage, 11-ui-piece-customization-page

10. **10-infra-piece-skin-storage** (`specs/active/10-infra-piece-skin-storage.md`)
    - **Status:** new
    - **Depends On:** 09-logic-piece-skin-config
    - **Unlocks:** 11-ui-piece-customization-page

11. **11-ui-piece-customization-page** (`specs/active/11-ui-piece-customization-page.md`)
    - **Status:** draft
    - **Depends On:** 06-ui-board-and-controls, 07-ui-lobby-and-routing, 08-ui-game-hud-and-feedback, 09-logic-piece-skin-config, 10-infra-piece-skin-storage
    - **Unlocks:** none (final spec of the 11-spec roadmap)

## Implementation Roadmap

### Phase 1 - Core Multiplayer Loop (Specs 01-07)
- **Goal:** Complete playable multiplayer chess with move submission, clocks, and HUD feedback
- **Order:** 01 → 02 → 03 → 04 → 05 → 06 → 07
- **Gate:** All specs must be `approved` before `plan` skill can run for any of them

### Phase 2 - Piece Skins / Customization (Specs 08-11)
- **Goal:** End-to-end piece skin customization with guest/ authenticated persistence
- **Order:** 08 → 09 → 10 → 11
- **Gate:** 08 must be `approved` before 09 can be planned; 09 must be `approved` before 10 can be planned; 10 must be `approved` before 11 can be planned

## Status Transition Rules

| Current Status | Next Allowed Status | Condition |
| :--- | :--- | :--- |
| `new` | `approved` | User explicitly approves with empty `Open Questions` |
| `approved` | `calibrated` | All calibration questions resolved |
| `calibrated` | `planned` | Approved `plan-NN-*.md` covers all `AC-*` items |
| `planned` | `in-progress` | Implementation started on at least one task slice |
| `in-progress` | `implemented` | All task slices `done` |
| `implemented` | `verified` | `verify` confirms all `AC-*` pass with evidence |

## Notes
- This tracker is **informational only** - the constitution.md is the authoritative gate source.
- When a spec status changes, update both this file and the `specs/active/<slug>/spec.md` frontmatter.
- If a spec's `Depends On` changes, re-evaluate the entire implementation roadmap.
- Missing from `specs/active/` = outside SDD scope per constitution.
