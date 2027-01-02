import type { PieceConfig, PieceKey } from "@/types/game";

export interface PokemonOption {
  id: number;
  name: string;
}

export const PIECE_ORDER: PieceKey[] = ["p", "r", "n", "b", "q", "k"];

export const PIECE_META: Record<
  PieceKey,
  { name: string; shortLabel: string; hint: string }
> = {
  p: { name: "Pawn", shortLabel: "P", hint: "Shared by all 8 pawns" },
  r: { name: "Rook", shortLabel: "R", hint: "Shared by both rooks" },
  n: { name: "Knight", shortLabel: "N", hint: "Shared by both knights" },
  b: { name: "Bishop", shortLabel: "B", hint: "Shared by both bishops" },
  q: { name: "Queen", shortLabel: "Q", hint: "Unique royal piece" },
  k: { name: "King", shortLabel: "K", hint: "Unique royal piece" },
};

export const POKEMON_OPTIONS: PokemonOption[] = [
  { id: 25, name: "Pikachu" },
  { id: 133, name: "Eevee" },
  { id: 1, name: "Bulbasaur" },
  { id: 4, name: "Charmander" },
  { id: 7, name: "Squirtle" },
  { id: 39, name: "Jigglypuff" },
  { id: 52, name: "Meowth" },
  { id: 54, name: "Psyduck" },
  { id: 6, name: "Charizard" },
  { id: 9, name: "Blastoise" },
  { id: 3, name: "Venusaur" },
  { id: 94, name: "Gengar" },
  { id: 65, name: "Alakazam" },
  { id: 68, name: "Machamp" },
  { id: 95, name: "Onix" },
  { id: 143, name: "Snorlax" },
  { id: 131, name: "Lapras" },
  { id: 130, name: "Gyarados" },
  { id: 149, name: "Dragonite" },
  { id: 150, name: "Mewtwo" },
  { id: 151, name: "Mew" },
  { id: 78, name: "Rapidash" },
  { id: 59, name: "Arcanine" },
  { id: 123, name: "Scyther" },
  { id: 197, name: "Umbreon" },
  { id: 196, name: "Espeon" },
  { id: 282, name: "Gardevoir" },
  { id: 448, name: "Lucario" },
  { id: 445, name: "Garchomp" },
  { id: 249, name: "Lugia" },
];

export const DEFAULT_WHITE_CONFIG: PieceConfig = {
  p: 25, // Pikachu
  r: 143, // Snorlax
  n: 150, // Mewtwo
  b: 65, // Alakazam
  q: 94, // Gengar
  k: 6, // Charizard
};

export const DEFAULT_BLACK_CONFIG: PieceConfig = {
  p: 133, // Eevee
  r: 95, // Onix
  n: 78, // Rapidash
  b: 282, // Gardevoir
  q: 197, // Umbreon
  k: 448, // Lucario
};

export function getPokemonSpriteUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

export function getPokemonName(id: number): string {
  return POKEMON_OPTIONS.find((p) => p.id === id)?.name ?? `#${id}`;
}

export function generateRoomCode(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}
