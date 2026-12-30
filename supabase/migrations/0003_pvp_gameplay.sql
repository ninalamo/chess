-- Plan 05: PvP gameplay migration — result constraint + atomic append_room_move RPC
-- Applies to Supabase Postgres (SQL editor). Service-role-only; moves are
-- validated by the plan-01 rules adapter in the server move service before
-- this RPC is called. This function only enforces atomicity, participation,
-- seat/turn parity, and optimistic concurrency on the moves array.
--
-- append_room_move errors are stable codes: room_not_found, game_over,
-- not_participant, stale_state, not_your_turn, invalid_user, invalid_move,
-- invalid_next_status, invalid_result.

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_result_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_result_check
  CHECK (result IS NULL OR result IN ('w', 'b', 'draw'));

CREATE OR REPLACE FUNCTION public.append_room_move(
  p_room_id UUID,
  p_user_id UUID,
  p_move JSONB,
  p_expected_count INT,
  p_next_status TEXT,
  p_result TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_role TEXT;
  v_count INT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user';
  END IF;

  IF p_move IS NULL OR jsonb_typeof(p_move) <> 'object' THEN
    RAISE EXCEPTION 'invalid_move';
  END IF;

  IF p_next_status IS NULL OR p_next_status NOT IN ('playing', 'finished') THEN
    RAISE EXCEPTION 'invalid_next_status';
  END IF;

  IF p_next_status = 'finished'
     AND (p_result IS NULL OR p_result NOT IN ('w', 'b', 'draw')) THEN
    RAISE EXCEPTION 'invalid_result';
  END IF;

  IF p_next_status = 'playing' AND p_result IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_result';
  END IF;

  SELECT * INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'room_not_found';
  END IF;

  IF v_room.status <> 'playing' THEN
    RAISE EXCEPTION 'game_over';
  END IF;

  SELECT role INTO v_role
  FROM public.room_players
  WHERE room_id = v_room.id AND user_id = p_user_id;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not_participant';
  END IF;

  v_count := jsonb_array_length(v_room.moves);

  IF p_expected_count IS NULL OR p_expected_count <> v_count THEN
    RAISE EXCEPTION 'stale_state';
  END IF;

  -- Even move counts are the host's (White) turn; odd counts the guest's.
  IF (v_count % 2 = 0 AND v_role <> 'host')
     OR (v_count % 2 = 1 AND v_role <> 'guest') THEN
    RAISE EXCEPTION 'not_your_turn';
  END IF;

  UPDATE public.rooms
  SET moves = moves || jsonb_build_array(p_move),
      status = p_next_status,
      result = CASE WHEN p_next_status = 'finished' THEN p_result ELSE result END,
      ended_at = CASE WHEN p_next_status = 'finished' THEN now() ELSE ended_at END,
      updated_at = now()
  WHERE id = v_room.id
  RETURNING * INTO v_room;

  RETURN to_jsonb(v_room);
END;
$$;

REVOKE ALL ON FUNCTION public.append_room_move(UUID, UUID, JSONB, INT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_room_move(UUID, UUID, JSONB, INT, TEXT, TEXT) TO service_role;
