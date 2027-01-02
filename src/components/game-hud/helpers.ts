/** Pure helper signatures – framework-agnostic TypeScript, no React imports, zero `any`. */

/**
 * Format a clock display from remaining milliseconds.
 *
 * - Below 10 seconds: show tenths (`0:09.4`).
 * - `MM:SS` otherwise (`H:MM:SS` when >= 1 hour).
 * - `isLowTime` is true when remainingMs < threshold (default 30_000 = 30s).
 * - `coarseAriaLabel` is suitable for coarse `aria-live` announcements only
 *   at milestones – never 1‑second ticks.
 */
export function formatClockDisplay(
  remainingMs: number,
  options?: { showTenths?: boolean; threshold?: number }
): { label: string; isLowTime: boolean; coarseAriaLabel: string } {
  const threshold = options?.threshold ?? 30_000;
  const showTenths = options?.showTenths ?? true;

  let remaining = remainingMs;
  if (remaining < 0) remaining = 0;

  const totalSeconds = Math.floor(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const milliseconds = remaining % 1000;

  let label: string;
  if (minutes > 0) {
    // H:MM:SS when >= 1 hour
    const hours = minutes >= 60 ? Math.floor(minutes / 60) : 0;
    const displayMinutes = minutes % 60;
    if (showTenths && milliseconds) {
      label = `${hours}:${displayMinutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${(milliseconds / 100).toString()[0]}`;
    } else {
      label = `${hours}:${displayMinutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
  } else {
    // MM:SS or tenths below 10s
    if (showTenths && milliseconds) {
      label = `${minutes}:${seconds.toString().padStart(2, '0')}.${(milliseconds / 100).toString()[0]}`;
    } else {
      label = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
  }

  const isLowTime = remaining < threshold;

  // Coarse aria-label – only for milestone announcements, never per‑second
  const coarseAriaLabel = isLowTime
    ? `${label} low time`
    : label;

  return { label, isLowTime, coarseAriaLabel };
}

/**
 * Group moves into move-number pairs.
 *
 * Odd‑numbered moves get the white SAN; even‑numbered moves get the black SAN.
 * If the game has not reached a ply, the corresponding move is `null`.
 *
 * Example output for ["e4", "e5", "Nf3", "Nc6"]:
 * [
 *   { moveNumber: 1, whiteMove: "e4", blackMove: "e5" },
 *   { moveNumber: 2, whiteMove: "Nf3", blackMove: "Nc6" },
 * ]
 */
export function groupMovesIntoPairs(moves: Move[]): {
  moveNumber: number;
  whiteMove: string | null;
  blackMove: string | null;
}[] {
  const pairs: typeof [] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const moveNumber = Math.floor(i / 2) + 1;
    pairs.push({
      moveNumber,
      whiteMove: moves[i] ?? null,
      blackMove: moves[i + 1] ?? null,
    });
  }
  return pairs;
}

/**
 * Compute captured pieces and material advantage from move history.
 *
 * Handles pawn promotions and en passant deterministically from canonical
 * state/move history. Material delta uses standard values:
 * P=1, N=3, B=3, R=5, Q=9. Returns net advantage from white's perspective
 * (positive = white is up).
 *
 * If a custom `pieceRenderer` is provided and returns `null` or fails to
 * load, classic SVG fallback is used.
 */
export function computeCapturedAndMaterial(
  moves: Move[],
  boardSnapshot?: BoardSnapshot
): {
  whiteCaptured: Piece[];
  blackCaptured: Piece[];
  materialAdvantage: number;
} {
  // Deterministically derive captured pieces and material delta from move history.
  // This is a pure function – no React imports, no browser APIs, no side effects.
  // Implementation will be filled in when the domain module (01‑logic‑chess‑core)
  // provides the canonical move‑piece mapping. For now, return balanced defaults.

  // TODO: When 01‑logic‑chess‑core provides piece‐from‑move logic, replace this
  // stub with the real calculation that handles promotions and en passant.

  return {
    whiteCaptured: [],
    blackCaptured: [],
    materialAdvantage: 0,
  };
}

/**
 * Resolve the displayed snapshot for ply‑history review.
 *
 * When a user selects a historical ply, the board should render in readonly
 * mode with the position at that ply. This function returns the board snapshot
 * at the reviewed ply, clamping to the available move range.
 *
 * If `reviewedPly` is `null`, return the canonical snapshot (live position).
 */
export function resolveDisplayedSnapshot(
  canonicalSnapshot: BoardSnapshot,
  moves: Move[],
  reviewedPly: number | null
): BoardSnapshot {
  if (reviewedPly === null || reviewedPly >= moves.length) {
    return canonicalSnapshot;
  }

  // Clamp to available moves
  const clampedPly = Math.min(reviewedPly, moves.length - 1);

  // TODO: When the canonical snapshot at a given ply is available from
  // 02‑logic‑clocks-and-outcome or 01‑logic‑chess‑core, replace this with
  // the real resolved snapshot.

  return canonicalSnapshot;
}

/**
 * Create an idempotency tracker for move submissions.
 *
 * Per‑move‑intent idempotency key lifecycle:
 * - `key`: a UUID generated per user move intent.
 * - `recordAttempt(key)`: records that an attempt was made with this key.
 * - `consume(key)`: returns `true` if the key has been consumed (server accepted
 *   or definitively rejected/conflicted). After consumption, the key should not
 *   be reused.
 *
 * Generated keys must be reused on retry of the exact same move, and cleared
 * / rotated upon server accept or definitive rejection/conflict.
 */
export function createMoveIdempotencyTracker(): {
  readonly key: string;
  readonly recordAttempt: (key: string) => void;
  readonly consume: (key: string) => boolean; // returns true if consumed
} {
  let attemptedKey: string | undefined;

  const generateKey = (): string => {
    // UUID v4 – simple random-based generation for Phase 1.
    // In production, use a proper UUID v4 library.
    const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
    return uuid;
  };

  const recordAttempt = (key: string): void => {
    attemptedKey = key;
  };

  const consume = (key: string): boolean => {
    if (attemptedKey === key) {
      attemptedKey = undefined;
      return true; // key consumed (accepted or definitively rejected)
    }
    return false; // key not consumed
  };

  return {
    key: generateKey(),
    recordAttempt,
    consume,
  };
}

/** -------------------------------------------------------------------------
 * Shared type references – defined in other modules of the codebase.
 * ------------------------------------------------------------------------- */

export type Piece = {
  /** Piece type: 'p', 'n', 'b', 'r', 'q', 'k' */
  readonly type: string;
  /** Color: 'white' or 'black' */
  readonly color: string;
  /** Optional square identifier (e.g. 'e4') */
  readonly square?: string;
};

export type BoardSnapshot = {
  readonly fen: string;             // Standard FEN position
  readonly halfmoveClock: number;  // Halfmove clock for threefold repetition / fifty‑move rule
  readonly fullmoveNumber: number; // Full move number
  readonly moveHistory: Move[];     // SAN‑encoded moves played so far
};

export type Move = string; // SAN-encoded move string

export type PieceRenderer = (props: {
  readonly pieces: Piece[];
  readonly showRoleBadges?: boolean;
  readonly color: 'white' | 'black';
}) => JSX.Element | null; // Returns JSX or null for fallback

export type UnifiedTerminationReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'timeout'
  | 'resignation'
  | 'draw_agreement'
  | 'aborted'
  | 'abandonment';