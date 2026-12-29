-- Plan 04: Online PvP rooms, RLS, Realtime publication, and atomic RPCs
-- Applies to Supabase Postgres (SQL editor). Service-role-only writes; browsers
-- may only SELECT rooms/room_players they participate in.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  display TEXT NOT NULL DEFAULT 'classic',
  status TEXT NOT NULL DEFAULT 'waiting',
  moves JSONB NOT NULL DEFAULT '[]'::jsonb,
  result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  -- Unambiguous uppercase alphabet (no I, O, 0, 1).
  CONSTRAINT rooms_code_format CHECK (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  CONSTRAINT rooms_display_check CHECK (display IN ('classic', 'pokemon')),
  CONSTRAINT rooms_status_check CHECK (status IN ('waiting', 'ready', 'playing', 'finished', 'closed', 'abandoned')),
  CONSTRAINT rooms_moves_array CHECK (jsonb_typeof(moves) = 'array')
);

CREATE TABLE IF NOT EXISTS public.room_players (
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  piece_assignments JSONB,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  CONSTRAINT room_players_role_check CHECK (role IN ('host', 'guest')),
  CONSTRAINT room_players_role_unique UNIQUE (room_id, role),
  CONSTRAINT room_players_assignments_object CHECK (
    piece_assignments IS NULL OR jsonb_typeof(piece_assignments) = 'object'
  )
);

CREATE INDEX IF NOT EXISTS room_players_user_id_idx ON public.room_players (user_id);
CREATE INDEX IF NOT EXISTS rooms_status_idx ON public.rooms (status);

-- Full replica identity keeps old row data available to Realtime Postgres
-- Changes filters (RLS is still enforced on delivery).
ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.room_players REPLICA IDENTITY FULL;

-- ---------------------------------------------------------------------------
-- Participant helper for RLS (SECURITY DEFINER avoids recursive RLS lookups)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_room_participant(p_room_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_players rp
    WHERE rp.room_id = p_room_id
      AND rp.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- RLS: participants may SELECT only their own rooms; writes are RPC-only
-- ---------------------------------------------------------------------------

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rooms_select_participant ON public.rooms;
CREATE POLICY rooms_select_participant
  ON public.rooms
  FOR SELECT
  TO authenticated
  USING (public.is_room_participant(id));

DROP POLICY IF EXISTS room_players_select_participant ON public.room_players;
CREATE POLICY room_players_select_participant
  ON public.room_players
  FOR SELECT
  TO authenticated
  USING (public.is_room_participant(room_id));

REVOKE ALL ON TABLE public.rooms FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.room_players FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.rooms TO authenticated;
GRANT SELECT ON TABLE public.room_players TO authenticated;
GRANT ALL ON TABLE public.rooms TO service_role;
GRANT ALL ON TABLE public.room_players TO service_role;

REVOKE ALL ON FUNCTION public.is_room_participant(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_room_participant(UUID) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime publication (Postgres Changes for rooms and room_players)
-- ---------------------------------------------------------------------------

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
      AND tablename = 'rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'room_players'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_players;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Atomic room RPCs (service_role only)
-- Error messages are stable codes: room_not_found, room_not_joinable,
-- room_full, already_participant, invalid_assignments, invalid_code,
-- invalid_display, invalid_user, invalid_target, invalid_scope, not_host,
-- not_participant, room_not_ready.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_room(
  p_code TEXT,
  p_display TEXT,
  p_user_id UUID,
  p_piece_assignments JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room_id UUID;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  IF p_display IS NULL OR p_display NOT IN ('classic', 'pokemon') THEN
    RAISE EXCEPTION 'invalid_display';
  END IF;

  IF v_code !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$' THEN
    RAISE EXCEPTION 'invalid_code';
  END IF;

  IF p_display = 'classic' AND p_piece_assignments IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_assignments';
  END IF;

  IF p_display = 'pokemon'
     AND (
       p_piece_assignments IS NULL
       OR jsonb_typeof(p_piece_assignments) <> 'object'
     ) THEN
    RAISE EXCEPTION 'invalid_assignments';
  END IF;

  INSERT INTO public.rooms (code, display, status)
  VALUES (v_code, p_display, 'waiting')
  RETURNING id INTO v_room_id;

  INSERT INTO public.room_players (room_id, user_id, role, piece_assignments)
  VALUES (v_room_id, p_user_id, 'host', p_piece_assignments);

  RETURN v_room_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_room(
  p_code TEXT,
  p_user_id UUID,
  p_piece_assignments JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room public.rooms%ROWTYPE;
  v_existing_role TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT role INTO v_existing_role
  FROM public.room_players
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_existing_role IS NOT NULL THEN
    RAISE EXCEPTION 'already_participant';
  END IF;

  IF v_room.status <> 'waiting' THEN
    RAISE EXCEPTION 'room_not_joinable';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.room_players
    WHERE room_id = v_room.id AND role = 'guest'
  ) THEN
    RAISE EXCEPTION 'room_full';
  END IF;

  IF v_room.display = 'classic' AND p_piece_assignments IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_assignments';
  END IF;

  IF v_room.display = 'pokemon'
     AND (
       p_piece_assignments IS NULL
       OR jsonb_typeof(p_piece_assignments) <> 'object'
     ) THEN
    RAISE EXCEPTION 'invalid_assignments';
  END IF;

  INSERT INTO public.room_players (room_id, user_id, role, piece_assignments)
  VALUES (v_room.id, p_user_id, 'guest', p_piece_assignments);

  UPDATE public.rooms
  SET status = 'ready', updated_at = now()
  WHERE id = v_room.id;

  RETURN v_room.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_room(
  p_code TEXT,
  p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room public.rooms%ROWTYPE;
  v_role TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT role INTO v_role
  FROM public.room_players
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not_participant';
  END IF;

  IF v_role <> 'host' THEN
    RAISE EXCEPTION 'not_host';
  END IF;

  IF v_room.status <> 'ready' THEN
    RAISE EXCEPTION 'room_not_ready';
  END IF;

  UPDATE public.rooms
  SET status = 'playing', updated_at = now()
  WHERE id = v_room.id;

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_room(
  p_code TEXT,
  p_user_id UUID,
  p_target TEXT DEFAULT 'self',
  p_scope TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room public.rooms%ROWTYPE;
  v_role TEXT;
  v_other_count INTEGER;
  v_new_status TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  IF p_target IS NULL OR p_target NOT IN ('self', 'opponent') THEN
    RAISE EXCEPTION 'invalid_target';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT role INTO v_role
  FROM public.room_players
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not_participant';
  END IF;

  -- Terminal rooms are idempotent no-ops.
  IF v_room.status IN ('finished', 'closed', 'abandoned') THEN
    RETURN v_room.status;
  END IF;

  IF p_target = 'opponent' THEN
    IF p_scope IS NULL OR p_scope NOT IN ('lobby', 'game') THEN
      RAISE EXCEPTION 'invalid_scope';
    END IF;

    SELECT count(*) INTO v_other_count
    FROM public.room_players
    WHERE room_id = v_room.id AND user_id <> p_user_id;

    IF v_other_count = 0 THEN
      -- No opponent to target; do not close the room.
      RETURN v_room.status;
    END IF;

    -- Phase guard: stale lobby leave must not abandon a playing game and a
    -- game-scope leave must not close an unstarted lobby.
    IF (p_scope = 'lobby' AND v_room.status NOT IN ('waiting', 'ready'))
       OR (p_scope = 'game' AND v_room.status <> 'playing') THEN
      RETURN v_room.status;
    END IF;
  END IF;

  IF v_room.status IN ('waiting', 'ready') THEN
    v_new_status := 'closed';
  ELSIF v_room.status = 'playing' THEN
    v_new_status := 'abandoned';
  ELSE
    RETURN v_room.status;
  END IF;

  UPDATE public.rooms
  SET status = v_new_status,
      ended_at = now(),
      updated_at = now()
  WHERE id = v_room.id;

  RETURN v_new_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.heartbeat_room_player(
  p_code TEXT,
  p_user_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room public.rooms%ROWTYPE;
  v_role TEXT;
  v_new_status TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  SELECT role INTO v_role
  FROM public.room_players
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not_participant';
  END IF;

  UPDATE public.room_players
  SET last_seen_at = now()
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_room.status IN ('waiting', 'ready', 'playing')
     AND EXISTS (
       SELECT 1
       FROM public.room_players
       WHERE room_id = v_room.id
         AND user_id <> p_user_id
         AND last_seen_at < now() - interval '20 seconds'
     ) THEN
    v_new_status := CASE WHEN v_room.status = 'playing' THEN 'abandoned' ELSE 'closed' END;

    UPDATE public.rooms
    SET status = v_new_status,
        ended_at = now(),
        updated_at = now()
    WHERE id = v_room.id;

    RETURN v_new_status;
  END IF;

  RETURN v_room.status;
END;
$$;

CREATE OR REPLACE FUNCTION public.expire_stale_room(
  p_code TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(btrim(coalesce(p_code, '')));
  v_room public.rooms%ROWTYPE;
  v_new_status TEXT;
BEGIN
  SELECT * INTO v_room
  FROM public.rooms
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  IF v_room.status NOT IN ('waiting', 'ready', 'playing') THEN
    RETURN v_room.status;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.room_players
    WHERE room_id = v_room.id
      AND last_seen_at < now() - interval '20 seconds'
  ) THEN
    v_new_status := CASE WHEN v_room.status = 'playing' THEN 'abandoned' ELSE 'closed' END;

    UPDATE public.rooms
    SET status = v_new_status,
        ended_at = now(),
        updated_at = now()
    WHERE id = v_room.id;

    RETURN v_new_status;
  END IF;

  RETURN v_room.status;
END;
$$;

REVOKE ALL ON FUNCTION public.create_room(TEXT, TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.join_room(TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_room(TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_room(TEXT, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.heartbeat_room_player(TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_stale_room(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_room(TEXT, TEXT, UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.join_room(TEXT, UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.start_room(TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.leave_room(TEXT, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.heartbeat_room_player(TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_stale_room(TEXT) TO service_role;
