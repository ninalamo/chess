/**
 * Piece group enumeration for chess piece types
 * Maps to the six piece groups: pawns, knights, bishops, rooks, queen, king
 */
export type PieceGroup = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/**
 * Represents a single Pokemon entry from the catalog
 * Each entry has an ID, name, and sprite URL
 */
export type PokemonEntry = {
  id: number;
  name: string;
  spriteUrl: string;
};

/**
 * Aggregated catalog of 151 Kanto Pokemon entries
 * Indexed by PokeAPI ID (1-151)
 */
export type PokemonCatalog = {
  pokemon: PokemonEntry[];
};

/**
 * Maps each piece group to a Pokemon catalog ID
 * All six groups must have distinct IDs within one player's set
 */
export type PieceAssignments = {
  [key in PieceGroup]: number;
};

/**
 * Partial/draft assignments before validation
 * May be missing some groups or have overlapping IDs
 */
export type PieceAssignmentDraft = Partial<PieceAssignments>;