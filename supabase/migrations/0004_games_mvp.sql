-- Simplified Online Pokemon Chess MVP (no auth, no timers)
-- Completely separate from rooms / room_players in 0002_pvp_rooms.sql.

CREATE TABLE IF NOT EXISTS public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  fen text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'active', 'checkmate', 'draw', 'stalemate')),
  turn text NOT NULL DEFAULT 'w'
    CHECK (turn IN ('w', 'b')),
  white_player_id text,
  black_player_id text,
  white_config jsonb NOT NULL DEFAULT '{"p": 25, "r": 143, "n": 150, "b": 65, "q": 94, "k": 6}'::jsonb,
  black_config jsonb NOT NULL DEFAULT '{"p": 133, "r": 95, "n": 78, "b": 282, "q": 197, "k": 448}'::jsonb,
  last_move jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS games_room_code_idx ON public.games (room_code);

-- Keep updated_at current on updates
CREATE OR REPLACE FUNCTION public.set_games_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_games_updated_at ON public.games;
CREATE TRIGGER trg_games_updated_at
  BEFORE UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.set_games_updated_at();

-- Public MVP RLS policies (no auth required)
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read games" ON public.games;
CREATE POLICY "Public read games"
  ON public.games FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert games" ON public.games;
CREATE POLICY "Public insert games"
  ON public.games FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public update games" ON public.games;
CREATE POLICY "Public update games"
  ON public.games FOR UPDATE USING (true) WITH CHECK (true);

-- Enable Supabase Realtime for postgres_changes (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'games'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.games;
  END IF;
END;
$$;
