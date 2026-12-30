---
slug: logic-chess-core
status: planned
created: 2026-12-30
updated: 2026-12-30
---

# Logic Chess Core

## Goal
Provide a pure TypeScript chess rules module wrapping `chess.js` as the authoritative engine for move legality, terminal state detection, and PGN serialization — entirely without React, Next.js, or Supabase imports. The server uses it as the authoritative legality and state-transition engine; client components import only its read/preview helpers for UX feedback (legal-move dots, check indicators, promotion prompt detection).

## Behavior Delta
### ADDED
- `createInitialSnapshot()` returns canonical starting position with 8×8 grid ordered rank 8→rank 1, file a→h
- `inspectBoard(fen)` validates FEN and returns `DomainResult<BoardSnapshot>` with typed board state
- `getLegalMovesFromSquare(fen, square)` returns legal moves from a given square with `LegalMoveOption` details
- `isPromotionMove(fen, from, to)` detects pawn promotion eligibility
- `applyMove(fen, move)` executes a move request returning `{move, snapshot}` with full error classification
- `applySanMove(fen, san)` executes a SAN move string with same result type
- `replayMovesToPgn(moves, options?)` replays move list to deterministic PGN output
- Domain types: `Piece`, `BoardCell`, `MoveRequest`, `LegalMoveOption`, `BoardStatus`, `AppliedMove`, `BoardSnapshot`
- Domain error codes: `INVALID_FEN`, `INVALID_SQUARE`, `INVALID_MOVE_FORMAT`, `GAME_ALREADY_OVER`, `NO_PIECE_AT_ORIGIN`, `WRONG_TURN`, `MISSING_PROMOTION`, `UNEXPECTED_PROMOTION`, `ILLEGAL_MOVE`, `INVALID_MOVE_HISTORY`
- `DomainResult<T>` union type for pure error handling without throws
- `ChessDomainError` with `code` and safe `message`
- Piece types: `PieceColor = 'w' | 'b'`, `PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'`, `PromotionPiece = 'q' | 'r' | 'b' | 'n'`
- Square type: `File = 'a'|'b'|'c'|'d'|'e'|'f'|'g'|'h'`, `Rank = '1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'`, `Square = \`${File}${Rank}\``

### MODIFIED
- N/A — new module with no prior behavior in this repository

### REMOVED
- N/A — new module

## Acceptance Criteria
- **AC-1:** All files under `src/domain/chess/` compile under strict TypeScript (`strict: true`) with zero `any`, zero suppressions, and zero framework/runtime imports (React, Next.js, Supabase, Node I/O, DOM).
- **AC-2:** Every function matches the contracts in Section 4 (public contracts) and handles malformed/hostile inputs via `DomainResult<T>` without throwing.
- **AC-3:** `kingInCheckSquare` accurately identifies the attacked king's square whenever `inCheck` is `true`, and is `null` otherwise.
- **AC-4:** `inspectBoard()` rejects malformed, truncated, wrong-piece-count, missing-king, or invalid-en-passant-square FEN strings with `INVALID_FEN` without throwing.
- **AC-5:** `applyMove()` classifies errors deterministically in order: INVALID_FEN → INVALID_SQUARE/INVALID_MOVE_FORMAT → GAME_ALREADY_OVER → NO_PIECE_AT_ORIGIN → WRONG_TURN → MISSING_PROMOTION → UNEXPECTED_PROMOTION → ILLEGAL_MOVE → INVALID_MOVE_HISTORY.
- **AC-6:** `isTerminal` / `BoardStatus.outcome` correctly identifies checkmate (winner = side that just moved), stalemate, insufficient material, threefold repetition, and fifty‑move rule; checkmate takes priority over fifty‑move rule when both coincide.
- **AC-7:** `replayMovesToPgn()` returns `INVALID_MOVE_HISTORY` identifying the zero‑based move index when any illegal entry exists; output PGN is deterministic without implicit date header unless explicitly provided.
- **AC-8:** `applyMove` with pawn promotion to rank 8/1 returns `MISSING_PROMOTION` when promotion piece is omitted; returns `UNEXPECTED_PROMOTION` when promotion token is carried on a non‑promotion move.

## Edge Cases & Error States
- Invalid FEN string → `INVALID_FEN` (malformed, truncated, wrong piece count, missing king, invalid en passant square)
- Invalid square format or promotion token → `INVALID_SQUARE` / `INVALID_MOVE_FORMAT`
- Board already in terminal state → `GAME_ALREADY_OVER`
- Empty origin square → `NO_PIECE_AT_ORIGIN`
- Origin piece belongs to inactive color → `WRONG_TURN`
- Pawn reaching rank 8 (White) or 1 (Black) without promotion → `MISSING_PROMOTION`
- Non-pawn move (or non‑promoting pawn move) carrying promotion → `UNEXPECTED_PROMOTION`
- Any other invalid move (pinned piece, moving into check, blocked path, invalid castling, expired en passant) → `ILLEGAL_MOVE`
- Illegal move history entry → `INVALID_MOVE_HISTORY` with move index
- Malformed FEN string → validation error from `inspectBoard` without uncaught exception
- Promotion piece not in `'q' | 'r' | 'b' | 'n'` → `INVALID_MOVE_FORMAT`
- Promotion delivering check/checkmate → valid; handled correctly in terminal state detection

## Non-Goals
- Client‑side countdown intervals or user-interface rendering
- Database schemas, Postgres RPCs, RLS policies, auth, or API handlers
- Realtime broadcasts, optimistic UI rollback, or React hooks
- Sprite IDs, Pokémon names, image URLs, or visual labels inside chess state, FEN, or PGN
- Clocks, increments, flag‑fall detection, resignation, draw offers, or aborts
- Custom rule re‑implementation beyond `chess.js` delegation
- Any `any` types, unsafe assertions, or silenced lint/TS rules
- `Date.now()`, `Math.random()`, or external mutable state reads
- Mutating returned `cells` or `LegalMoveOption` arrays corrupting subsequent calls

## Open Questions

---