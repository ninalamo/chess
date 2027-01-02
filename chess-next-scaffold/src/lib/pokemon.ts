import type { PieceConfig, PieceKey } from "@/types/game";
import { getSupabaseClient } from "@/lib/supabase";

export interface PokemonOption {
  id: number;
  name: string;
  spriteUrl?: string;
  generation?: number;
  types?: string[];
  category?: string;
  eggGroups?: string[];
}

const CATALOG_CACHE_KEY = "pokemon_chess_catalog_v3";

interface CatalogRow {
  id: number;
  name: string;
  sprite_path: string | null;
  generation?: number | null;
  types?: string[] | null;
  category?: string | null;
  egg_groups?: string[] | null;
}

export async function loadPokemonCatalog(): Promise<PokemonOption[]> {
  if (typeof window !== "undefined") {
    try {
      const cached = window.localStorage.getItem(CATALOG_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as PokemonOption[];
        if (
          Array.isArray(parsed) &&
          parsed.length >= 1025 &&
          parsed.every((pokemon) => pokemon.id >= 1)
        ) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt cache and re-fetch
    }
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("pokemon_catalog")
      .select("id, name, sprite_path, generation, types, category, egg_groups")
      .order("display_order", { ascending: true });

    if (!error && Array.isArray(data) && data.length >= 1025) {
      const mapped: PokemonOption[] = (data as CatalogRow[]).map((row) => {
        let spriteUrl = getPokemonSpriteUrl(row.id);
        if (row.sprite_path) {
          if (row.sprite_path.startsWith("http")) {
            spriteUrl = row.sprite_path;
          } else {
            const { data: pub } = supabase.storage
              .from("pokemon")
              .getPublicUrl(row.sprite_path);
            if (pub?.publicUrl) {
              spriteUrl = pub.publicUrl;
            }
          }
        }
        return {
          id: row.id,
          name: row.name,
          spriteUrl,
          generation: row.generation ?? undefined,
          types: row.types ?? [],
          category: row.category ?? undefined,
          eggGroups: row.egg_groups ?? [],
        };
      });

      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(mapped));
        } catch {
          // Ignore quota errors
        }
      }
      return mapped;
    }
  } catch {
    // Fall back to the bundled catalog below
  }

  try {
    const response = await fetch("/pokemon-catalog.json");
    if (response.ok) {
      const bundled = (await response.json()) as PokemonOption[];
      if (Array.isArray(bundled) && bundled.length >= 1025) {
        return bundled;
      }
    }
  } catch {
    // Fall back to the Kanto names if the bundle is unavailable
  }

  return POKEMON_OPTIONS;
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

const KANTO_POKEMON_NAMES = [
  "Bulbasaur", "Ivysaur", "Venusaur", "Charmander", "Charmeleon", "Charizard",
  "Squirtle", "Wartortle", "Blastoise", "Caterpie", "Metapod", "Butterfree",
  "Weedle", "Kakuna", "Beedrill", "Pidgey", "Pidgeotto", "Pidgeot",
  "Rattata", "Raticate", "Spearow", "Fearow", "Ekans", "Arbok",
  "Pikachu", "Raichu", "Sandshrew", "Sandslash", "Nidoran\u2640", "Nidorina",
  "Nidoqueen", "Nidoran\u2642", "Nidorino", "Nidoking", "Clefairy", "Clefable",
  "Vulpix", "Ninetales", "Jigglypuff", "Wigglytuff", "Zubat", "Golbat",
  "Oddish", "Gloom", "Vileplume", "Paras", "Parasect", "Venonat",
  "Venomoth", "Diglett", "Dugtrio", "Meowth", "Persian", "Psyduck",
  "Golduck", "Mankey", "Primeape", "Growlithe", "Arcanine", "Poliwag",
  "Poliwhirl", "Poliwrath", "Abra", "Kadabra", "Alakazam", "Machop",
  "Machoke", "Machamp", "Bellsprout", "Weepinbell", "Victreebel", "Tentacool",
  "Tentacruel", "Geodude", "Graveler", "Golem", "Ponyta", "Rapidash",
  "Slowpoke", "Slowbro", "Magnemite", "Magneton", "Farfetch'd", "Doduo",
  "Dodrio", "Seel", "Dewgong", "Grimer", "Muk", "Shellder",
  "Cloyster", "Gastly", "Haunter", "Gengar", "Onix", "Drowzee",
  "Hypno", "Krabby", "Kingler", "Voltorb", "Electrode", "Exeggcute",
  "Exeggutor", "Cubone", "Marowak", "Hitmonlee", "Hitmonchan", "Lickitung",
  "Koffing", "Weezing", "Rhyhorn", "Rhydon", "Chansey", "Tangela",
  "Kangaskhan", "Horsea", "Seadra", "Goldeen", "Seaking", "Staryu",
  "Starmie", "Mr. Mime", "Scyther", "Jynx", "Electabuzz", "Magmar",
  "Pinsir", "Tauros", "Magikarp", "Gyarados", "Lapras", "Ditto",
  "Eevee", "Vaporeon", "Jolteon", "Flareon", "Porygon", "Omanyte",
  "Omastar", "Kabuto", "Kabutops", "Aerodactyl", "Snorlax", "Articuno",
  "Zapdos", "Moltres", "Dratini", "Dragonair", "Dragonite", "Mewtwo",
  "Mew",
] as const;

export const POKEMON_OPTIONS: PokemonOption[] = KANTO_POKEMON_NAMES.map(
  (name, index) => ({
    id: index + 1,
    name,
  })
);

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

export interface PokemonPreset {
  id: string;
  name: string;
  description: string;
  config: PieceConfig;
}

export const POKEMON_PRESETS: PokemonPreset[] = [
  {
    id: "electric",
    name: "Electric Shock",
    description: "Fast electric specialists",
    config: { p: 25, r: 26, n: 135, b: 466, q: 181, k: 1008 },
  },
  {
    id: "kanto-starters",
    name: "Original Starters",
    description: "The classic Kanto trio and champions",
    config: { p: 1, r: 3, n: 4, b: 6, q: 7, k: 9 },
  },
  {
    id: "fire",
    name: "Blazing Red",
    description: "Fire types built for an aggressive attack",
    config: { p: 37, r: 38, n: 59, b: 136, q: 146, k: 257 },
  },
  {
    id: "water",
    name: "Ocean Current",
    description: "Water types with strong defensive pieces",
    config: { p: 7, r: 9, n: 130, b: 131, q: 134, k: 484 },
  },
  {
    id: "dragon",
    name: "Dragon Lords",
    description: "A royal roster of pseudo-legendaries",
    config: { p: 147, r: 149, n: 373, b: 445, q: 887, k: 998 },
  },
  {
    id: "ghost",
    name: "Midnight Haunt",
    description: "Ghost and dark specialists",
    config: { p: 92, r: 94, n: 353, b: 609, q: 778, k: 937 },
  },
  {
    id: "psychic",
    name: "Mind Over Matter",
    description: "Psychic power for every piece role",
    config: { p: 63, r: 65, n: 150, b: 196, q: 282, k: 385 },
  },
  {
    id: "legendary-birds",
    name: "Legendary Birds",
    description: "Articuno, Zapdos and Moltres plus rarities",
    config: { p: 144, r: 145, n: 146, b: 150, q: 249, k: 250 },
  },
  {
    id: "eevee",
    name: "Evolution Party",
    description: "Eevee and every classic Eeveelution",
    config: { p: 133, r: 134, n: 135, b: 136, q: 196, k: 197 },
  },
  {
    id: "bug",
    name: "Swarm Division",
    description: "A bug-type roster with major evolutions",
    config: { p: 10, r: 15, n: 123, b: 212, q: 469, k: 649 },
  },
  {
    id: "fossil",
    name: "Fossil Revival",
    description: "Ancient Pokémon revived for the arena",
    config: { p: 138, r: 142, n: 345, b: 348, q: 696, k: 697 },
  },
  {
    id: "colorful",
    name: "Pokémon Rainbow",
    description: "A colorful mix across types and generations",
    config: { p: 25, r: 448, n: 282, b: 658, q: 887, k: 1007 },
  },
  {
    id: "grass",
    name: "Forest Guard",
    description: "Grass types from tiny sprouts to ancient titans",
    config: { p: 43, r: 71, n: 272, b: 470, q: 709, k: 1001 },
  },
  {
    id: "ice",
    name: "Frost Fortress",
    description: "A cold-blooded team for a patient defense",
    config: { p: 37, r: 131, n: 144, b: 478, q: 873, k: 998 },
  },
  {
    id: "fairy",
    name: "Fairy Tale",
    description: "A whimsical roster with royal energy",
    config: { p: 39, r: 40, n: 183, b: 700, q: 716, k: 742 },
  },
  {
    id: "steel",
    name: "Chrome Corps",
    description: "Heavy armored Pokémon built for endurance",
    config: { p: 81, r: 208, n: 375, b: 376, q: 625, k: 809 },
  },
  {
    id: "fighting",
    name: "Gym Fighters",
    description: "Fast martial artists and powerhouse challengers",
    config: { p: 56, r: 68, n: 106, b: 107, q: 448, k: 783 },
  },
  {
    id: "starter-kings",
    name: "Starter Royals",
    description: "The strongest final evolutions of classic starters",
    config: { p: 3, r: 6, n: 9, b: 257, q: 395, k: 658 },
  },
  {
    id: "hoenn-guardians",
    name: "Hoenn Guardians",
    description: "Hoenn legends and ancient weather power",
    config: { p: 382, r: 383, n: 384, b: 380, q: 381, k: 385 },
  },
  {
    id: "ultra-beasts",
    name: "Ultra Space",
    description: "Unnatural challengers from beyond Ultra Space",
    config: { p: 793, r: 794, n: 795, b: 796, q: 797, k: 798 },
  },
  {
    id: "team-rocket",
    name: "Team Rocket",
    description: "A mischievous lineup of classic villains",
    config: { p: 23, r: 24, n: 52, b: 53, q: 109, k: 110 },
  },
  {
    id: "bird-club",
    name: "Sky Team",
    description: "Bird and flying specialists across generations",
    config: { p: 16, r: 18, n: 83, b: 142, q: 398, k: 715 },
  },
  {
    id: "mythical",
    name: "Mythical Court",
    description: "Rare legendary and mythical Pokémon",
    config: { p: 151, r: 249, n: 250, b: 385, q: 483, k: 493 },
  },
  {
    id: "gen-one",
    name: "Kanto Legends",
    description: "A nostalgic roster spanning original-era favorites",
    config: { p: 25, r: 143, n: 150, b: 149, q: 130, k: 131 },
  },
];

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
