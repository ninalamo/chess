---
slug: pokemon-chess
status: in-progress
sub-status:
  plan-01/T-01: done
  plan-01/T-02: done
  plan-01/T-03: done
  plan-01/T-03: done
  plan-01/T-04: done
  plan-02/T-01: done
  plan-02/T-02: done
  plan-02/T-04: done
  plan-02/T-05: done
  plan-03/T-01: done
  plan-03/T-02: done
  plan-03/T-03: done
  plan-03/T-04: done
  plan-03/T-05: done
  plan-03/T-06: done
  plan-03/T-07: done
  plan-04/T-01: done
  plan-04/T-02: done
  plan-04/T-04: done
  plan-04/T-05: done
  plan-04/T-06: done
  plan-04/T-07: done
  plan-05/T-01: done
  plan-05/T-02: done
  plan-05/T-03: done
  plan-05/T-04: done
  plan-05/T-05: done
created: 2026-12-30
updated: 2026-12-30
---

# Pokemon-Themed Chess with Online PvP

## Goal
Deliver a playable chess game where a player can host an online PvP match joined by code, with the option to switch from classic chess visuals to a Pokemon-themed display before the game starts. Standard chess rules apply in every display.

## Behavior Delta
### ADDED
- **Online PvP with join codes:** The host creates a room, selecting classic (default) or Pokemon display and, for Pokemon display, assigning six distinct Pokemon to their piece groups, and receives a join code; the room waits until an opponent enters the code from a separate browser or device. The guest joins the lobby and, when Pokemon display is selected, assigns their own six distinct piece-group Pokemon; the guest may reuse Pokemon chosen by the host because the White or Black side chips distinguish the pieces. The host starts the game; the host plays White and moves first, the guest plays Black. A join code admits at most one guest and is usable only while the room is waiting. Unknown, empty, already-used, started, ended, or closed-room codes are rejected with an error. Leaving, refreshing, or closing the page in the lobby closes the room; doing so during a game abandons the game for both players, notifies the remaining player, and disables the code. No reconnect or resume is provided.
- **Display customization (both modes):** Classic chess visuals are the default. Before a game starts, the player may select Pokemon display, which replaces classic chess piece symbols with Pokemon sprites. In Pokemon display, each player assigns one Pokemon from the available 151 Kanto Pokemon options to each of six piece groups: pawns (every pawn shares one Pokemon), knights (both knights share one), bishops (both bishops share one), rooks (both rooks share one), queen, and king. Within one player's six assignments, all Pokemon must be distinct, and king and queen are assigned independently. No Pokemon player avatar is used: each side is identified by a generic White or Black marker, and every Pokemon piece carries a clear White or Black side chip so the sides remain distinguishable even when players choose the same Pokemon. In PvP, the host selects the display and, when Pokemon display is selected, their six assignments when creating the room; the guest accepts the host's display choice and, when Pokemon display is selected, chooses their own six assignments when joining. The guest may reuse Pokemon chosen by the host because the pieces carry side chips that distinguish the sides. Display and Pokemon assignments are fixed once a room is created, the guest joins, or the game starts. Assignments apply only to the current game/session and do not reserve Pokemon for other games. Display and Pokemon assignments never change legal moves or outcomes.

### MODIFIED
- Versus-AI mode and associated difficulty selection, catalog seeding, and versus-AI gameplay have been removed from this feature set.
- Online PvP lobby and join-code flow replaced versus-AI as the primary multiplayer mode.
- Piece assignment and display selection flow updated for PvP-only: host sets display and assignments; guest accepts host's choices and adds their own when Pokemon display is enabled.
- versus-AI Non-Goals (reconnect/resume, saved games, account/leaderboard systems, game clocks, undo/resign/draw offers) are no longer applicable.

### REMOVED
- versus-AI mode selection, difficulty levels (Easy/Medium/Hard), and versus-AI game start without a join code.
- AI opponent that automatically makes legal moves.
- sessionStorage-based AI setup persistence (replaced by local PvP session flow).
- versus-AI catalog fetch and PieceAssignmentPicker for AI difficulty selection.