-- Remove direct public writes to game state. Browser clients may read games,
-- but all mutations must go through server-owned operations.
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public insert games" ON public.games;
DROP POLICY IF EXISTS "Public update games" ON public.games;
DROP POLICY IF EXISTS "Public delete games" ON public.games;

DROP POLICY IF EXISTS "Public read games" ON public.games;
CREATE POLICY "Public read games"
  ON public.games
  FOR SELECT
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON TABLE public.games FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.games TO PUBLIC, anon, authenticated;
