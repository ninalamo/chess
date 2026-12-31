/**
 * Mock logic chess core stub for UI preview (01-logic-chess-core).
 * Provides deterministic, in-memory responses for the board component.
 * Zero external dependencies — no Supabase, no chess.js import.
 */

// --- Types ---

export interface Move {
  readonly from: string; // e.g., 'e2'
  readonly to: string;   // e.g., 'e4'
  readonly promotion?: string; // 'q', 'r', 'b', 'n'
}

export interface LegalMove {
  readonly from: string;
  readonly to: string;
  readonly isCapture: boolean;
  readonly isPromotion: boolean;
}

// --- Deterministic mock data ---

/** Default FEN for the initial chess position. */
const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Simple piece-to-color mapping helper. */
function isWhitePiece(piece: string): boolean {
  return piece === piece.toUpperCase();
}

/** Mock board state keyed by square name. */
let mockBoard: Record<string, string> = {};

/** Initialize mock board from default FEN. */
function initMockBoard(fen: string): void {
  const [fenBoard] = fen.split(' ');
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  const board: Record<string, string> = {};
  let rankIdx = 0;
  let fileIdx = 0;

  for (const ch of fenBoard) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') {
      fileIdx += Number(ch);
      continue;
    }
    const square = `${files[fileIdx]}${ranks[rankIdx]}`;
    board[square] = ch;
    fileIdx++;
    if (fileIdx === 8) {
      rankIdx++;
      fileIdx = 0;
    }
  }

  mockBoard = board;
}

// Initialize on module load
initMockBoard(DEFAULT_FEN);

/**
 * Returns legal moves from a given square.
 * Mock: returns deterministic pseudo-legal moves (straight + diagonal for all pieces).
 */
export function getLegalMovesFromSquare(square: string): LegalMove[] {
  const piece = mockBoard[square];
  if (!piece) return [];

  const [file, rank] = square.split('');
  const fileIdx = file.charCodeAt(0) - 'a'.charCodeAt(0);
  const rankIdx = parseInt(rank, 10) - 1;
  const moves: LegalMove[] = [];

  // Define movement offsets based on piece type
  const isWhite = isWhitePiece(piece);
  const direction = isWhite ? -1 : 1; // White moves up (lower rank numbers), black moves down

  // Possible move offsets: [fileDelta, rankDelta]
  let offsets: number[][] = [];

  switch (piece.toUpperCase()) {
    case 'P': {
      // Pawn: forward 1, forward 2 from start, diagonal captures
      const startRank = isWhite ? 6 : 1;
      const oneStep = rankIdx + direction;
      if (oneStep >= 0 && oneStep <= 7 && !mockBoard[`${String.fromCharCode('a'.charCodeAt(0) + fileIdx)}${8 - oneStep}`]) {
        moves.push({ from: square, to: `${String.fromCharCode('a'.charCodeAt(0) + fileIdx)}${8 - oneStep}`, isCapture: false, isPromotion: oneStep === 0 || oneStep === 7 });
      }
      if (rankIdx === startRank) {
        const twoSteps = rankIdx + direction * 2;
        const midSquare = `${String.fromCharCode('a'.charCodeAt(0) + fileIdx)}${8 - (rankIdx + direction)}`;
        if (!mockBoard[midSquare]) {
          moves.push({ from: square, to: `${String.fromCharCode('a'.charCodeAt(0) + fileIdx)}${8 - twoSteps}`, isCapture: false, isPromotion: twoSteps === 0 || twoSteps === 7 });
        }
      }
      // Diagonal captures
      for (const delta of [-1, 1]) {
        const capFile = fileIdx + delta;
        const capRank = rankIdx + direction;
        if (capFile >= 0 && capFile <= 7 && capRank >= 0 && capRank <= 7) {
          const targetSquare = `${String.fromCharCode('a'.charCodeAt(0) + capFile)}${8 - capRank}`;
          const targetPiece = mockBoard[targetSquare];
          if (targetPiece && isWhitePiece(targetPiece) !== isWhite) {
            moves.push({ from: square, to: targetSquare, isCapture: true, isPromotion: capRank === 0 || capRank === 7 });
          }
        }
      }
      break;
    }
    case 'R':
      offsets = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      break;
    case 'N':
      offsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      break;
    case 'B':
      offsets = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      break;
    case 'Q':
      offsets = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      break;
    case 'K':
      offsets = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      break;
    default:
      return [];
  }

  for (const [fileDelta, rankDelta] of offsets) {
    const newFileIdx = fileIdx + fileDelta;
    const newRankIdx = rankIdx + rankDelta;

    if (newFileIdx < 0 || newFileIdx > 7 || newRankIdx < 0 || newRankIdx > 7) continue;

    const targetSquare = `${String.fromCharCode('a'.charCodeAt(0) + newFileIdx)}${8 - newRankIdx}`;
    const targetPiece = mockBoard[targetSquare];

    // Rook, Bishop, Queen slide until blocked
    if (piece.toUpperCase() === 'R' || piece.toUpperCase() === 'B' || piece.toUpperCase() === 'Q') {
      let slideFile = fileIdx + fileDelta;
      let slideRank = rankIdx + rankDelta;
      while (slideFile >= 0 && slideFile <= 7 && slideRank >= 0 && slideRank <= 7) {
        const slideSquare = `${String.fromCharCode('a'.charCodeAt(0) + slideFile)}${8 - slideRank}`;
        const slidePiece = mockBoard[slideSquare];
        if (slidePiece) {
          // Capture if opponent piece
          if (isWhitePiece(slidePiece) !== isWhite) {
            moves.push({ from: square, to: slideSquare, isCapture: true, isPromotion: false });
          }
          break; // Blocked
        }
        moves.push({ from: square, to: slideSquare, isCapture: false, isPromotion: false });
        slideFile += fileDelta;
        slideRank += rankDelta;
      }
      continue;
    }

    // Knight and King: single step only
    if (targetPiece) {
      if (isWhitePiece(targetPiece) !== isWhite) {
        moves.push({ from: square, to: targetSquare, isCapture: true, isPromotion: false });
      }
      continue;
    }

    moves.push({ from: square, to: targetSquare, isCapture: false, isPromotion: false });
  }

  return moves;
}

/**
 * Checks if a move is a pawn promotion.
 */
export function isPromotionMove(from: string, to: string): boolean {
  const piece = mockBoard[from];
  if (!piece) return false;
  if (piece.toUpperCase() !== 'P') return false;

  const [_, toRank] = to.split('');
  const rankNum = parseInt(toRank, 10);
  // Promotion on rank 1 (black) or rank 8 (white)
  return rankNum === 1 || rankNum === 8;
}

/**
 * Applies a move to the mock board state.
 * Returns the new FEN string.
 */
export function applyMove(move: Move): string {
  const piece = mockBoard[move.from];
  if (!piece) return DEFAULT_FEN;

  // Update board
  mockBoard = { ...mockBoard };
  mockBoard[move.to] = move.promotion ? move.promotion.toLowerCase() : piece;
  delete mockBoard[move.from];

  // Convert back to FEN
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  let fenBoard = '';

  for (const rank of ranks) {
    let emptyCount = 0;
    for (const file of files) {
      const p = mockBoard[`${file}${rank}`];
      if (p) {
        if (emptyCount > 0) {
          fenBoard += emptyCount;
          emptyCount = 0;
        }
        fenBoard += p;
      } else {
        emptyCount++;
      }
    }
    if (emptyCount > 0) fenBoard += emptyCount;
    if (rank !== ranks[0]) fenBoard += '/';
  }

  return `${fenBoard} w KQkq - 0 1`;
}

/** Resets the mock board to the default starting position. */
export function resetMockBoard(): void {
  initMockBoard(DEFAULT_FEN);
}
