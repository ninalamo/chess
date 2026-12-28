---
slug: pokemon-chess
status: in-progress
sub-status:
  plan-01/T-01: done
  plan-01/T-02: done
  plan-01/T-03: done
  plan-01/T-04: in-progress
  plan-02/T-01: pending
  plan-02/T-02: pending
  plan-02/T-03: pending
  plan-02/T-04: pending
  plan-02/T-05: pending
  plan-03/T-01: pending
  plan-03/T-02: pending
  plan-03/T-03: pending
  plan-03/T-04: pending
  plan-03/T-05: pending
  plan-03/T-06: pending
  plan-03/T-07: pending
  plan-04/T-01: pending
  plan-04/T-02: pending
  plan-04/T-03: pending
  plan-04/T-04: pending
  plan-04/T-05: pending
  plan-04/T-06: pending
  plan-04/T-07: pending
  plan-05/T-01: pending
  plan-05/T-02: pending
  plan-05/T-03: pending
  plan-05/T-04: pending
  plan-05/T-05: pending
created: 2026-12-28
updated: 2026-12-28
---

# Pokemon-Themed Chess with Online PvP and AI Modes

## Goal
Deliver a playable chess game where a player can either host an online PvP match joined by code or play against an AI opponent, with the option to switch from classic chess visuals to a Pokemon-themed display before the game starts. Standard chess rules apply in every mode and display.

## Behavior Delta
### ADDED
- **Mode selection:** Before play begins, the player chooses between online PvP and versus-AI.
- **Display customization (both modes):** Classic chess visuals are the default. Before a game starts, the player may select Pokemon display, which replaces classic chess piece symbols with Pokemon sprites. In Pokemon display, each player assigns one Pokemon from the available 151 Kanto Pokemon options to each of six piece groups: pawns (every pawn shares one Pokemon), knights (both knights share one), bishops (both bishops share one), rooks (both rooks share one), queen, and king. Within one player's six assignments, all Pokemon must be distinct, and king and queen are assigned independently. No Pokemon player avatar is used: each side is identified by a generic White or Black marker, and every Pokemon piece carries a clear White or Black side chip so the sides remain distinguishable even when players choose the same Pokemon. In PvP, the host selects the display and, when Pokemon display is selected, their six assignments when creating the room; the guest accepts the host's display choice and, when Pokemon display is selected, chooses their own six assignments when joining. The guest may reuse Pokemon chosen by the host because the side chips distinguish the pieces. In versus-AI, the human selects the display and, when Pokemon display is selected, their six assignments; the AI side is automatically assigned six distinct Pokemon chosen only from Pokemon the human did not select. Display and Pokemon assignments are fixed once a room is created, the guest joins, or the versus-AI game starts. Assignments apply only to the current game/session and do not reserve Pokemon for other games. Display and Pokemon assignments never change legal moves or outcomes.
- **Online PvP with join code:** The host creates a room, selecting classic (default) or Pokemon display and, for Pokemon display, assigning six distinct Pokemon to their piece groups, and receives a join code; the room waits until an opponent enters the code from a separate browser or device. The guest joins the lobby and, when Pokemon display is active, assigns their own six distinct piece-group Pokemon; the guest may reuse Pokemon chosen by the host because the White or Black side chips distinguish the pieces. The host explicitly starts the game; the host plays White and moves first, the guest plays Black. A join code admits at most one guest and is usable only while the room is waiting. Unknown, empty, already-used, started, ended, or closed-room codes are rejected with an error. Leaving, refreshing, or closing the page in the lobby closes the room; doing so during a game abandons the game for both players, notifies the remaining player, and disables the code. No reconnect or resume is provided.
- **Versus-AI:** The human selects one of three difficulty levels (Easy, Medium, Hard) and starts immediately without a join code. If Pokemon display is selected, the human assigns six distinct piece-group Pokemon, and the AI side automatically receives six distinct piece-group Pokemon chosen only from Pokemon the human did not select. The human plays White and moves first; the AI plays Black and automatically makes legal moves on its turns without player input.
- **Standard chess rules:** Full standard chess rules apply in both modes and both displays: standard starting position, alternating turns, legal piece movement and captures, check that must be resolved, castling, en passant, pawn promotion to Queen, Rook, Bishop, or Knight, checkmate as a win, and stalemate, threefold repetition, the fifty-move rule, and insufficient material as draws. No chess variants or Pokemon-specific abilities affect play.
- **Game end:** Checkmate, a draw ending, or PvP abandonment ends the game, shows the result to the remaining players, locks the board against further moves, and makes the room's join code unusable.

## Acceptance Criteria
- **AC-1:** Given a new game setup in either mode, when the player makes no display customization, then the classic chess display is selected by default and no Pokemon assignment is required.
- **AC-2:** Given a new versus-AI setup or PvP room creation, when the player selects Pokemon display and assigns a different Pokemon from the available options to each of the six piece groups — pawns, knights, bishops, rooks, queen, and king — then Pokemon display is set with those six piece-group assignments for that player's side and no player avatar is requested.
- **AC-3:** Given a game with Pokemon display in progress, when the board and player areas are shown, then each side is identified only by a generic White or Black marker with no Pokemon player avatar, every pawn shows the Pokemon assigned to the pawn group and both knights, both bishops, and both rooks show their respective group's Pokemon, the queen and king each show their separately assigned Pokemon, and every piece carries a White or Black side chip so all six piece types and both sides remain visually distinguishable, including when both players choose the same Pokemon.
- **AC-4:** Given a PvP room has been created, when the guest joins, then the guest cannot change the display selected by the host or the host's piece-group Pokemon assignments, and if the room uses classic display the guest is not asked to choose any Pokemon.
- **AC-5:** Given identical positions and move sequences, when a game is played with Pokemon display using any valid piece-group assignments versus classic display, then the legal moves, turn order, and game result are identical.
- **AC-6:** Given the game setup, when the host selects PvP mode, selects a display, assigns six distinct piece-group Pokemon if Pokemon display is selected, and creates a room, then a waiting room is created with a join code shown to the host, and no moves can be made while the room is waiting.
- **AC-7:** Given a waiting PvP room with no guest, when another player enters its join code and, if Pokemon display is enabled, assigns six distinct piece-group Pokemon, then that player joins the lobby as the guest; the guest may choose Pokemon the host already chose because each piece's White or Black side chip keeps the sides distinguishable, and if classic display is used the guest is not asked to choose any Pokemon.
- **AC-8:** Given a PvP room with both host and guest in the lobby, when the host starts the game, then the game begins from the standard chess starting position with the host as White to move first and the guest as Black.
- **AC-9:** Given a waiting PvP room with no guest, when the host attempts to start the game, then starting is unavailable or rejected and the room remains waiting.
- **AC-10:** Given the PvP join screen, when a player submits a join code that is empty, unknown, already used by a guest, belongs to an already-started or ended game, or belongs to a closed room, then joining fails with an error and no game is joined.
- **AC-11:** Given a PvP room that already has a guest, when any other player submits its join code, then joining fails with an error and the existing room is unaffected.
- **AC-12:** Given a waiting PvP lobby, when either the host or the guest leaves, refreshes, or closes the page, then the room closes, any other player in the lobby is notified, and the join code becomes invalid.
- **AC-13:** Given an in-progress PvP game, when either player leaves, refreshes, or closes the page, then the game ends as abandoned for both players, the remaining player is notified, no further moves are accepted, and the join code cannot be used to rejoin or resume.
- **AC-14:** Given the game setup, when the player selects versus-AI mode, then the player can choose Easy, Medium, or Hard difficulty and, if Pokemon display is enabled, assign six distinct piece-group Pokemon, with no join code required; the AI side is automatically assigned six distinct piece-group Pokemon chosen only from Pokemon the human did not select.
- **AC-15:** Given versus-AI setup is complete, when the game starts, then the game begins immediately from the standard chess starting position with the human player as White to move first and the AI as Black.
- **AC-16:** Given an in-progress versus-AI game, when it is the AI's turn, then the AI automatically makes a legal move without player input and the turn returns to the human player.
- **AC-17:** Given a game in progress in either mode, when a player attempts to move when it is not their turn or attempts to move an opponent's piece, then the attempt is rejected and the board is unchanged.
- **AC-18:** Given a game in progress in either mode, when a player makes a move that is not legal under standard chess rules for that piece or that would leave their own king in check, then the move is rejected and the board is unchanged.
- **AC-19:** Given a game in progress, when a move places the opponent's king in checkmate, then the game ends immediately and the moving side is declared the winner.
- **AC-20:** Given a game in progress, when a move produces stalemate, threefold repetition, the fifty-move rule condition, or insufficient material, then the game ends immediately in a draw.
- **AC-21:** Given a position in which standard castling conditions are met, when the king is moved two squares toward an unmoved rook, then castling is performed with the king and rook placed on their standard destination squares; if any standard castling condition is not met, castling is not permitted.
- **AC-22:** Given an opponent's pawn has just advanced two squares from its starting rank to land beside the player's pawn, when the player captures it en passant on the immediately following move, then the capture is performed per the standard rule; the capture is not available on any later move.
- **AC-23:** Given a player's pawn reaches the last rank, when the player completes that move, then the player chooses Queen, Rook, Bishop, or Knight and the pawn is replaced on the last rank by the chosen piece.
- **AC-24:** Given a game has ended by checkmate, a draw, or PvP abandonment, when either player attempts a further move, then the attempt is rejected and the final board remains unchanged.
- **AC-25:** Given Pokemon display is selected, when a player attempts to create a PvP room, join a PvP room, or start a versus-AI game without assigning a Pokemon to every one of their six piece groups or with the same Pokemon used in two of their own piece groups, then the action is rejected with an error, no room is created or joined, no game starts, and the player remains on the setup or join screen.
- **AC-26:** Given a completed or abandoned game in which Pokemon were assigned, when a player starts a new game or session, then any available Pokemon, including one assigned in the previous game by either player, can be assigned again; assignments are reserved only for the game/session in which they were chosen.

## Edge Cases & Error States
- Join attempts with an empty, malformed, unknown, own-room, already-used, started, ended, or closed-room code fail with an error, leave the player on the join screen, and do not alter any existing room or game.
- A third player attempting to join a room that already has a guest is rejected; the host and guest are unaffected.
- The host cannot start a PvP game until a guest has joined the lobby.
- Illegal moves, moves made out of turn, attempts to move an opponent's piece, and moves that leave the mover's own king in check are rejected with the board unchanged.
- A pawn reaching the last rank cannot complete its move until one of the four promotion pieces (Queen, Rook, Bishop, Knight) is chosen.
- Any refresh, close, or departure during a PvP lobby closes the room; any refresh, close, or departure during a PvP game abandons it. Both cases invalidate the join code and provide no reconnection or resume path.
- Refreshing or closing the page during a versus-AI game loses that game; no saved game is resumed.
- In PvP, the display choice (classic or Pokemon) belongs to the host; the guest cannot change it or the host's piece-group Pokemon assignments, and can only choose their own six piece-group Pokemon when Pokemon display is enabled.
- Within a player's own six piece-group assignments, a Pokemon cannot be used for more than one piece group. Missing or repeated own-group choices are rejected before a room is created, a join completes, or a versus-AI game starts.
- The host and guest may assign the same Pokemon in the same PvP game, whether for the same piece group or different piece groups; every Pokemon piece must still carry its White or Black side chip so both sides remain visually distinguishable. In versus-AI, the AI's automatically assigned Pokemon never include any Pokemon chosen by the human.
- Pokemon piece-group assignments are scoped to a single game/session and reserve nothing globally; the same Pokemon may be chosen in other games by the same or a different player.
- No Pokemon player avatar exists in either display: in Pokemon display each side is identified by a generic White or Black marker, and in classic display no Pokemon artwork or selection is shown.
- In classic display, no Pokemon assignment is required for any player.
- A join code from a finished PvP game (checkmate, draw, or abandonment) is rejected like any other invalid code.

## Non-Goals
- Local same-device hot-seat play or pass-and-play.
- Matchmaking, invitations, or joining a PvP game without a join code.
- Spectators, chat, accounts, friend lists, leaderboards, ratings, or persistent profiles.
- Reconnecting to, resuming, or restoring a game after refresh, disconnect, or departure; saved games of any kind.
- Changing the display, piece-group Pokemon assignments, or AI difficulty after a room has been created, the guest has joined, or a game has started.
- Reserving or owning Pokemon choices across games or sessions; assignments apply only within one game/session.
- Pokemon player avatars or profile pictures; players are identified only by generic White or Black side markers in Pokemon display.
- Chess variants (such as Chess960 or atomic chess) and Pokemon battle mechanics (moves, types, HP, abilities) affecting chess rules; Pokemon is a visual replacement only.
- Game clocks or timers, move hints, analysis, undo, takebacks, resignation, and draw-by-agreement offers.
- Rematch flows, tournaments, or more than two participants in a game.

## Open Questions
