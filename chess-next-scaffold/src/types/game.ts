export type PieceKey = "p" | "r" | "n" | "b" | "q" | "k";

export type PlayerColor = "w" | "b";

export type GameStatus =
  | "waiting"
  | "active"
  | "checkmate"
  | "draw"
  | "stalemate";

export interface PieceConfig {
  p: number;
  r: number;
  n: number;
  b: number;
  q: number;
  k: number;
}

export interface LastMove {
  from?: string;
  to?: string;
  captured?: boolean;
  attackerPokemonId?: number;
  defenderPokemonId?: number;
  reset?: boolean;
  resetBy?: PlayerColor;
  winner?: PlayerColor;
}

export interface GameRecord {
  id: string;
  room_code: string;
  fen: string;
  status: GameStatus;
  turn: PlayerColor;
  white_player_id: string | null;
  black_player_id: string | null;
  white_config: PieceConfig;
  black_config: PieceConfig;
  last_move: LastMove | null;
  created_at: string;
  updated_at: string;
}
