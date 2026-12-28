/**
 * Supabase Server-Side Helper
 * 
 * This module provides server-side access to Supabase services.
 * It uses the service-role key for administrative operations.
 * Never expose this key to the client - it must only be used on the server.
 */

// Supabase client configuration
// The service-role key has full admin privileges and must remain server-only
// Never log or expose service-role keys in client-side code or URLs

// Check if required environment variables are present
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Fail fast if server-side key is missing (development safety)
if (typeof window === 'undefined') {
  if (!supabaseServiceKey) {
    console.error(
      `SUPABASE_SERVICE_ROLE_KEY environment variable is missing. Server-side Supabase operations cannot proceed.`
    );
  }
  if (!supabaseUrl) {
    console.error(
      `NEXT_PUBLIC_SUPABASE_URL environment variable is missing. Client-side Supabase operations cannot proceed.`
    );
  }
}

// Create a Supabase client configured for server-side use
// Uses the service-role key for administrative operations
export const createServerClient = () => {
  if (!supabaseServiceKey || !supabaseUrl) {
    throw new Error('Supabase server configuration incomplete');
  }

  // In a real implementation, this would create a Supabase client
  // with the service-role key for backend operations
  return {
    url: supabaseUrl,
    key: supabaseServiceKey,
    // admin operations would use the service role
    // RPC calls, table modifications, etc. go through this client
  };
};

// Type-safe supabase types for the pokemon catalog
export type PokemonCatalogEntry = {
  id: number;
  name: string;
  sprite_path: string;
  display_order: number;
  constraints: Record<string, any>;
  created_at: string;
  updated_at: string;
};

export type PokemonSeedState = {
  id: number;
  completed: boolean;
  lock_expiry: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Check if Pokemon catalog has been seeded
 * Returns true if the seed has been completed, false otherwise.
 * In a real implementation, this would query the database.
 * For now, returns false as seed hasn't been run yet.
 */
export const isCatalogSeeded = (): boolean => {
  // In a real implementation, this would query the database
  // For now, return false as seed hasn't been run yet
  return false;
};

/**
 * Get the current seed state from the database
 * In a real implementation, this would query the database.
 * For now, returns the initial seed state with completed=false.
 */
export const getSeedState = (): PokemonSeedState => {
  // In a real implementation, this would query the database
  return {
    id: 1,
    completed: false,
    lock_expiry: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
};

/**
 * Mark the Pokemon catalog as seeded
 * This should be called after the initial PokeAPI seed is complete.
 * In a real implementation, this would update the database
 * to mark the seed as completed.
 * For now, this is a no-op placeholder.
 */
export const markCatalogSeeded = (): void => {
  // In a real implementation, this would update the database
  // to mark the seed as completed
};

/**
 * Validate that a Pokemon entry has required fields
 */
export const validatePokemonEntry = (entry: any): entry is PokemonCatalogEntry => {
  return (
    entry &&
    typeof entry.id === 'number' &&
    typeof entry.name === 'string' &&
    typeof entry.sprite_path === 'string'
  );
};