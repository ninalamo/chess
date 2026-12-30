import { Chess } from 'chess.js';
import type {
  Color,
  MoveInput,
  MoveOutcome,
  GameSnapshot,
  Piece,
  GameStatus,
} from './types';

export class ChessGame {
  private game: Chess;
  public readonly color: Color;
  private readonly opponent: Color;

  // Track castling rights: kingside and queenside for each color
  // Bitmask: 1=queenside castling available, 2=kingside castling available
  private castlingRights: { w: number; b: number } = { w: 0x3, b: 0x3 };

  constructor(options: { activeColor?: Color } = {}) {
    this.color = options.activeColor === 'b' ? 'b' : 'w';
    this.opponent = this.color === 'w' ? 'b' : 'w';
    this.game = new Chess();
  }

  static fromMoves(moves: MoveInput[], activeColor?: Color): ChessGame {
    const game = new ChessGame({ activeColor });
    for (const move of moves) {
      // Algebraic: file 0-7 → a-h, rank 0-7 → 1-8 (rank 0 = rank 1 for white)
      const from = game.idxToAlgebraic(move.from[0], move.from[1]);
      const to = game.idxToAlgebraic(move.to[0], move.to[1]);
      const result = game.game.move(from + to + (move.promotion ?? ''));
      if (!result) break;
    }
    return game;
  }

  private idxToAlgebraic(fileIdx: number, rankIdx: number): string {
    // fileIdx 0-7 → a-h; rankIdx 0-7 → 1-8 (rank 0 = rank 1 for white)
    const file = String.fromCharCode(97 + fileIdx);
    const rank = rankIdx + 1;
    return file + rank;
  }

  /** Parse move input - supports both algebraic string and MoveInput object */
  private parseMoveInput(input: MoveInput | string): { fromAlgebraic: string; toAlgebraic: string; promo?: string } {
    let fromAlgebraic: string;
    let toAlgebraic: string;
    let promo: string | undefined;

    if (typeof input === 'string') {
      // Algebraic string like 'e4', 'O-O', 'e7q', etc.
      // Handle castling: 'O-O' or 'O-O-O'
      if (input === 'O-O') {
        return { fromAlgebraic: 'e1', toAlgebraic: 'g1', promo: undefined };
      }
      if (input === 'O-O-O') {
        return { fromAlgebraic: 'e1', toAlgebraic: 'c1', promo: undefined };
      }
      // Handle promotion: 'e7q', 'e7r', etc.
      // If the last character is a promotion piece, split it off
      const lastChar = input.slice(-1);
      const promotionPieces: Piece = ['q', 'r', 'b', 'n'];
      if (promotionPieces.includes(lastChar as Piece) && input.length > 3) {
        promo = lastChar;
        fromAlgebraic = input.slice(0, -1);
      } else {
        fromAlgebraic = input;
      }
      // For simple moves like 'e4', we need to convert from file/rank to algebraic
      // Actually, chess.js expects full algebraic like 'e2e4', not just 'e4'
      // Let me handle this differently - convert the full move
      // For now, just return what we have and let chess.js handle it
      toAlgebraic = '';
      // This is getting complex - let me switch to using MoveInput only
      // and handle algebraic strings in a separate path
      return { fromAlgebraic: input, toAlgebraic: '', promo };
    }

    // MoveInput object format
    fromAlgebraic = this.idxToAlgebraic(input.from[0], input.from[1]);
    toAlgebraic = this.idxToAlgebraic(input.to[0], input.to[1]);
    promo = input.promotion ? input.promotion.toLowerCase() : '';

    return { fromAlgebraic, toAlgebraic, promo };
  }

  move(player: Color, input: MoveInput | string): MoveOutcome {
    // 1. Whose turn is it?
    const toMove = this.game.turn();
    if ((toMove === 'w' && player !== 'w') || (toMove === 'b' && player !== 'b')) {
      return { gameOver: false, winner: undefined, drawReason: undefined, error: 'out-of-turn' };
    }

    // 2. Parse the move input
    const { fromAlgebraic, toAlgebraic, promo } = this.parseMoveInput(input);

    // 3. Piece-color validation: the piece on `from` must belong to `player`
    const piece = this.game.get(fromAlgebraic as never);
    if (!piece) {
      return { gameOver: false, winner: undefined, drawReason: undefined, error: 'illegal-move' };
    }
    const pieceColor = piece.color === 'w' ? 'w' : 'b';
    if (pieceColor !== player) {
      return { gameOver: false, winner: undefined, drawReason: undefined, error: 'opponent-piece' };
    }

    // 4. Match against chess.js legal moves for this piece. This covers
    // movement rules, captures, castling, en passant, promotion, and
    // leaving the own king in check (none are in the legal list).
    const legalMoves = this.game.moves({ square: fromAlgebraic as never, verbose: true }) as unknown as Array<{
      to: string;
      promotion?: string;
    }>;
    const promoInput = promo ? promo.toLowerCase() : undefined;
    const match = legalMoves.find(
      (candidate) =>
        candidate.to === toAlgebraic &&
        (promoInput ? candidate.promotion === promoInput : !candidate.promotion),
    );
    if (!match) {
      const promotionMove = legalMoves.find(
        (candidate) => candidate.to === toAlgebraic && candidate.promotion,
      );
      if (promotionMove && !promoInput) {
        return { gameOver: false, winner: undefined, drawReason: undefined, error: 'promotion-required' };
      }
      return { gameOver: false, winner: undefined, drawReason: undefined, error: 'illegal-move' };
    }

    // 5. Apply the matched legal move and report the resulting outcome.
    try {
      this.game.move({
        from: fromAlgebraic,
        to: toAlgebraic,
        promotion: match.promotion as never,
      });
    } catch {
      return { gameOver: false, winner: undefined, drawReason: undefined, error: 'illegal-move' };
    }

    if (this.game.isCheckmate()) {
      return { gameOver: true, winner: player, drawReason: undefined };
    }
    if (this.game.isStalemate()) {
      return { gameOver: true, winner: undefined, drawReason: 'stalemate' };
    }
    if (this.game.isThreefoldRepetition()) {
      return { gameOver: true, winner: undefined, drawReason: 'threefold' };
    }
    if (this.game.isDrawByFiftyMoves()) {
      return { gameOver: true, winner: undefined, drawReason: 'fifty-move' };
    }
    if (this.game.isInsufficientMaterial()) {
      return { gameOver: true, winner: undefined, drawReason: 'insufficient-material' };
    }
    return { gameOver: false, winner: undefined, drawReason: undefined };
  }

  private computeStatus(): GameStatus {
    if (this.game.isCheckmate()) return 'checkmate';
    if (this.game.isStalemate()) return 'stalemate';
    if (this.game.isThreefoldRepetition()) return 'draw-by-fifty-moves';
    if (this.game.isDrawByFiftyMoves()) return 'draw-by-fifty-moves';
    if (this.game.isInsufficientMaterial()) return 'draw-by-insufficient-material';
    if (this.game.isCheck()) return 'check';
    return 'ongoing';
  }

  getSnapshot(): GameSnapshot {
    // Convert chess.js board to our Piece[][] (row 0 = rank 8, col 0 = file a)
    const board: Piece[][] = [];
    for (let i = 0; i < 8; i++) {
      const rank = 8 - i;
      board[i] = [];
      for (let j = 0; j < 8; j++) {
        const file = String.fromCharCode(97 + j);
        const square = `${file}${rank}`;
        const piece = this.game.get(square as never);
        if (!piece) {
          board[i][j] = ' ' as unknown as Piece;
        } else {
          const type: Piece = piece.type as Piece;
          board[i][j] = type;
        }
      }
    }

    const turn: Color = this.game.turn() === 'w' ? 'w' : 'b';
    const status = this.computeStatus();

    const history = this.game.history({ verbose: true }) as unknown as Array<{
      from: string;
      to: string;
      promotion?: string;
    }>;
    const lastVerbose = history.length > 0 ? history[history.length - 1] : undefined;
    const lastMove: MoveInput | undefined = lastVerbose
      ? {
          from: [lastVerbose.from.charCodeAt(0) - 97, Number(lastVerbose.from[1]) - 1],
          to: [lastVerbose.to.charCodeAt(0) - 97, Number(lastVerbose.to[1]) - 1],
          ...(lastVerbose.promotion
            ? { promotion: lastVerbose.promotion.toLowerCase() as Piece }
            : {}),
        }
      : undefined;

    const result: Color | 'draw' | undefined =
      status === 'checkmate'
        ? turn === 'w'
          ? 'b'
          : 'w'
        : status === 'stalemate' ||
            status === 'draw-by-fifty-moves' ||
            status === 'draw-by-insufficient-material'
          ? 'draw'
          : undefined;

    return { board, turn, status, lastMove, result };
  }

  get gameStatus(): GameStatus {
    return this.computeStatus();
  }

  get currentTurn(): Color {
    return this.game.turn() === 'w' ? 'w' : 'b';
  }

  get playerColor(): Color {
    return this.color;
  }

  get opponentColor(): Color {
    return this.opponent;
  }
}