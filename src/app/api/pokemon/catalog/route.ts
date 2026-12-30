/**
 * GET /api/pokemon/catalog
 * 
 * Returns the Pokemon catalog, triggering seed if not yet completed.
 * 
 * - Node runtime, dynamic via connection(), maxDuration = 300
 *   (no `dynamic`/`revalidate` segment config: incompatible with
 *   `cacheComponents: true` in next.config.ts)
 * - Runs ensurePokemonSeeded() to trigger initial seed if needed
 * - Returns { pokemon: PokemonEntry[] } on success
 * - SeedInProgressError maps to 503 + Retry-After: 2
 * - Failures map to 502 generic non-secret message
 * - Never exposes Supabase keys or PokeAPI data directly
 */
import { connection, NextResponse } from "next/server";
import { ensurePokemonSeeded, isSeedCompleted, SeedInProgressError } from "@/server/pokemon/seed";
import type { PokemonCatalog } from "@/server/pokemon/types";

export const maxDuration = 300;

export async function GET() {
  await connection();
  try {
    // Check if already seeded - if so, just fetch from DB
    if (isSeedCompleted()) {
      const catalog = await import("@/server/pokemon/catalog").then((mod) => mod.fetchPokemonCatalog());
      return NextResponse.json<PokemonCatalog>({ pokemon: catalog.pokemon });
    }

    // Trigger seeding if not completed
    await ensurePokemonSeeded(8); // concurrency 8

    // Fetch catalog after seeding
    const catalog = await import("@/server/pokemon/catalog").then((mod) => mod.fetchPokemonCatalog());
    return NextResponse.json<PokemonCatalog>({ pokemon: catalog.pokemon });
  } catch (error) {
    // Handle SeedInProgressError - retry later
    if (error instanceof SeedInProgressError) {
      return new NextResponse(
        JSON.stringify({ error: "Seed in progress, please retry" }),
        {
          status: 503,
          headers: { "Retry-After": "2" },
          // Note: body is JSON string, not object, for 503 responses
        }
      );
    }

    // Generic error - return 502 with non-secret message
    console.error("Catalog API error:", error);
    return new NextResponse(
      JSON.stringify({ error: "Failed to fetch catalog" }),
      {
        status: 502,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}