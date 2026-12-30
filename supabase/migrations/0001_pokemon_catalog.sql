-- Supokemon Catalog Migration v1
-- Creates the pokemon_catalog table and seed state for the Pokemon display feature

-- Create the pokemon_catalog table
CREATE TABLE IF NOT EXISTS pokemon_catalog (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  sprite_path TEXT NOT NULL,
  display_order INTEGER,
  constraints JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create singleton seed state table
CREATE TABLE IF NOT EXISTS pokemon_seed_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  completed BOOLEAN DEFAULT FALSE,
  lock_expiry TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Insert initial seed state row
INSERT INTO pokemon_seed_state (id, completed) VALUES (1, FALSE);

-- Create public-read storage bucket reference comment
-- Bucket: pokemon (public-read) - contains pokemon/{id}.png objects

-- Grant permissions
GRANT SELECT ON pokemon_catalog TO public;
GRANT SELECT, INSERT, UPDATE ON pokemon_seed_state TO service_role;

-- Comment: This migration creates the foundation for the Pokemon display feature.
-- The catalog stores references to 151 Kanto Pokemon sprites stored in Supabase Storage.
-- Seed state tracks whether the initial PokeAPI seed has been completed.
-- The service_role key has full access; browsers only have read access via anon role.