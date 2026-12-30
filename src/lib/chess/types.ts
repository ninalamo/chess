export type Color = 'w' | 'b';

export type Piece =
  | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface MoveInput {
  from: [number, number];
  to: [number, number];
  promotion?: Piece;
}

export interface MoveOutcome {
  gameOver: boolean;
  winner?: Color;
  drawReason?: 'stalemate' | 'threefold' | 'fifty-move' | 'insufficient-material';
  error?: 'out-of-turn' | 'opponent-piece' | 'illegal-move' | 'self-check' | 'promotion-required';
}

export type GameStatus =
  | 'ongoing'
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'draw-by-fifty-moves'
  | 'draw-by-insufficient-material';

export interface GameSnapshot {
  board: Piece[][];
  turn: Color;
  status: GameStatus;
  lastMove?: MoveInput;
  result?: Color | 'draw';
}

export interface MoveErrorCode {
  code: 'out-of-turn' | 'opponent-piece' | 'illegal-move' | 'self-check' | 'promotion-required';
  message: string;
}

export interface ChessGameOptions {
  activeColor?: Color;
}

export { ChessGame } from './chess-game';
