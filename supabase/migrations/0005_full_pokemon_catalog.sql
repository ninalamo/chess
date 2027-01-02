ALTER TABLE public.pokemon_catalog
  ALTER COLUMN sprite_path DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS generation SMALLINT,
  ADD COLUMN IF NOT EXISTS types TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS egg_groups TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS pokemon_catalog_generation_idx
  ON public.pokemon_catalog (generation);

CREATE INDEX IF NOT EXISTS pokemon_catalog_types_idx
  ON public.pokemon_catalog USING GIN (types);

CREATE INDEX IF NOT EXISTS pokemon_catalog_category_idx
  ON public.pokemon_catalog (category);

GRANT SELECT ON public.pokemon_catalog TO public;
