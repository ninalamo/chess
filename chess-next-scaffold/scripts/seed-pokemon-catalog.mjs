import { mkdir, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const POKEAPI_BASE = "https://pokeapi.co/api/v2";

const romanGenerations = new Map([
  ["i", 1],
  ["ii", 2],
  ["iii", 3],
  ["iv", 4],
  ["v", 5],
  ["vi", 6],
  ["vii", 7],
  ["viii", 8],
  ["ix", 9],
]);

function titleCase(value) {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function fetchJson(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const response = await fetch(url);
    if (response.ok) return response.json();
    if (attempt === retries) {
      throw new Error(`PokeAPI request failed (${response.status}): ${url}`);
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
  throw new Error(`PokeAPI request failed: ${url}`);
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker)
  );
  return results;
}

const speciesList = await fetchJson(
  `${POKEAPI_BASE}/pokemon-species?limit=100000`
);

const catalog = await mapWithConcurrency(
  speciesList.results,
  12,
  async (species, index) => {
    const id = Number(species.url.split("/").filter(Boolean).at(-1));
    const [speciesData, pokemonData] = await Promise.all([
      fetchJson(`${POKEAPI_BASE}/pokemon-species/${id}`),
      fetchJson(`${POKEAPI_BASE}/pokemon/${id}`),
    ]);

    const generationName = speciesData.generation?.name ?? "";
    const roman = generationName.replace("generation-", "");
    const genus =
      speciesData.genera?.find((entry) => entry.language.name === "en")?.genus ??
      null;

    return {
      id,
      name: titleCase(pokemonData.name),
      spriteUrl:
        pokemonData.sprites?.other?.["official-artwork"]?.front_default ??
        pokemonData.sprites?.front_default ??
        `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`,
      generation: romanGenerations.get(roman) ?? null,
      types: pokemonData.types
        .slice()
        .sort((a, b) => a.slot - b.slot)
        .map((entry) => entry.type.name),
      category: genus,
      eggGroups: speciesData.egg_groups.map((entry) => entry.name),
      spritePath: null,
    };
  }
);

catalog.sort((a, b) => a.id - b.id);

await mkdir("public", { recursive: true });
await writeFile(
  "public/pokemon-catalog.json",
  `${JSON.stringify(catalog, null, 2)}\n`
);

console.log(`Wrote public/pokemon-catalog.json with ${catalog.length} Pokémon.`);

const supabaseUrl =
  process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseSecretKey =
  process.env.SUPABASE_SECRET_KEY ??
  process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  console.log(
    "Supabase upload skipped: set SUPABASE_URL and SUPABASE_SECRET_KEY."
  );
  process.exit(0);
}

const supabase = createClient(supabaseUrl, supabaseSecretKey);
const rows = catalog.map((pokemon) => ({
  id: pokemon.id,
  name: pokemon.name,
  sprite_path: pokemon.spriteUrl,
  display_order: pokemon.id,
}));

for (let offset = 0; offset < rows.length; offset += 100) {
  const batch = rows.slice(offset, offset + 100);
  const { error } = await supabase
    .from("pokemon_catalog")
    .upsert(batch, { onConflict: "id" });
  if (error) throw error;
  console.log(
    `Uploaded roster ${Math.min(offset + 100, rows.length)} / ${rows.length}`
  );
}

const metadataRows = catalog.map((pokemon) => ({
  id: pokemon.id,
  generation: pokemon.generation,
  types: pokemon.types,
  category: pokemon.category,
  egg_groups: pokemon.eggGroups,
}));

for (let offset = 0; offset < metadataRows.length; offset += 100) {
  const batch = metadataRows.slice(offset, offset + 100);
  const { error } = await supabase
    .from("pokemon_catalog")
    .upsert(batch, { onConflict: "id" });
  if (error) {
    console.log(
      "Metadata upload skipped. Apply supabase/migrations/0005_full_pokemon_catalog.sql first."
    );
    break;
  }
  console.log(
    `Uploaded metadata ${Math.min(offset + 100, metadataRows.length)} / ${metadataRows.length}`
  );
}
