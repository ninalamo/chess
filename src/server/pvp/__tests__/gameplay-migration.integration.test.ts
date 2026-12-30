import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RUN_INTEGRATION =
  process.env.npm_lifecycle_event === "test:integration" ||
  process.argv.some((arg) => arg.includes("vitest.integration.config"));

if (RUN_INTEGRATION) {
  for (const file of [".env", ".env.local"]) {
    if (!existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
    } catch {
      // Ignore unreadable optional env files; missing vars fail fast in beforeAll.
    }
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  "";
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

interface TestUser {
  client: SupabaseClient;
  id: string;
}

interface RoomRow {
  id: string;
  code: string;
  display: string;
  status: string;
  moves: unknown[];
  result: string | null;
  ended_at: string | null;
}

const createdRoomIds: string[] = [];
const createdUserIds: string[] = [];

let admin: SupabaseClient;
let host: TestUser;
let guest: TestUser;
let outsider: TestUser;

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeJoinCode(): string {
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

async function createAnonUser(label: string): Promise<TestUser> {
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.session || !data.user) {
    throw new Error(
      `Anonymous sign-in failed for ${label}: ${error?.message ?? "no session"}`,
    );
  }
  createdUserIds.push(data.user.id);
  return { client, id: data.user.id };
}

/** Creates, joins, and starts a classic room via the plan-04 RPCs. */
async function createPlayingRoom(): Promise<{ code: string; id: string }> {
  const code = makeJoinCode();
  const { data: roomId, error: createError } = await admin.rpc("create_room", {
    p_code: code,
    p_display: "classic",
    p_user_id: host.id,
    p_piece_assignments: null,
  });
  expect(createError).toBeNull();
  expect(typeof roomId).toBe("string");
  createdRoomIds.push(roomId as string);

  const { error: joinError } = await admin.rpc("join_room", {
    p_code: code,
    p_user_id: guest.id,
    p_piece_assignments: null,
  });
  expect(joinError).toBeNull();

  const { data: started, error: startError } = await admin.rpc("start_room", {
    p_code: code,
    p_user_id: host.id,
  });
  expect(startError).toBeNull();
  expect(started).toBe(true);

  return { code, id: roomId as string };
}

async function getRoom(roomId: string): Promise<RoomRow> {
  const { data, error } = await admin.from("rooms").select("*").eq("id", roomId).single();
  expect(error).toBeNull();
  return data as RoomRow;
}

async function appendMove(args: {
  roomId: string;
  userId: string;
  move: Record<string, unknown>;
  expectedCount: number;
  nextStatus?: string;
  result?: string | null;
}) {
  return admin.rpc("append_room_move", {
    p_room_id: args.roomId,
    p_user_id: args.userId,
    p_move: args.move,
    p_expected_count: args.expectedCount,
    p_next_status: args.nextStatus ?? "playing",
    p_result: args.result ?? null,
  });
}

describe.runIf(RUN_INTEGRATION)("PvP gameplay migration (integration)", () => {
  beforeAll(async () => {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY) {
      throw new Error(
        "Missing integration env: NEXT_PUBLIC_SUPABASE_URL, " +
          "NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), " +
          "SUPABASE_SERVICE_ROLE_KEY",
      );
    }
    admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    host = await createAnonUser("host");
    guest = await createAnonUser("guest");
    outsider = await createAnonUser("outsider");
  });

  afterAll(async () => {
    if (createdRoomIds.length > 0) {
      await admin.from("rooms").delete().in("id", createdRoomIds);
    }
    for (const userId of createdUserIds) {
      try {
        await admin.auth.admin.deleteUser(userId);
      } catch {
        // Best-effort cleanup of transient test users.
      }
    }
  });

  it("appends host-first and guest-second moves atomically", async () => {
    const { id } = await createPlayingRoom();

    const first = await appendMove({
      roomId: id,
      userId: host.id,
      move: { from: "e2", to: "e4" },
      expectedCount: 0,
    });
    expect(first.error).toBeNull();
    const afterFirst = first.data as { status: string; result: string | null; moves: unknown[] };
    expect(afterFirst.status).toBe("playing");
    expect(afterFirst.result).toBeNull();
    expect(afterFirst.moves).toHaveLength(1);

    const second = await appendMove({
      roomId: id,
      userId: guest.id,
      move: { from: "e7", to: "e5" },
      expectedCount: 1,
    });
    expect(second.error).toBeNull();

    const room = await getRoom(id);
    expect(room.status).toBe("playing");
    expect(room.moves).toHaveLength(2);
    expect(room.result).toBeNull();
    expect(room.ended_at).toBeNull();
  });

  it("rejects stale expected counts without mutating the room", async () => {
    const { id } = await createPlayingRoom();
    await appendMove({ roomId: id, userId: host.id, move: { from: "e2", to: "e4" }, expectedCount: 0 });

    const stale = await appendMove({
      roomId: id,
      userId: guest.id,
      move: { from: "e7", to: "e5" },
      expectedCount: 0,
    });
    expect(stale.error?.message).toContain("stale_state");
    expect((await getRoom(id)).moves).toHaveLength(1);
  });

  it("rejects the wrong seat for the turn without mutating the room", async () => {
    const { id } = await createPlayingRoom();

    const wrongSeat = await appendMove({
      roomId: id,
      userId: guest.id,
      move: { from: "e7", to: "e5" },
      expectedCount: 0,
    });
    expect(wrongSeat.error?.message).toContain("not_your_turn");
    expect((await getRoom(id)).moves).toHaveLength(0);
  });

  it("rejects non-participants without mutating the room", async () => {
    const { id } = await createPlayingRoom();

    const outsiderAppend = await appendMove({
      roomId: id,
      userId: outsider.id,
      move: { from: "e2", to: "e4" },
      expectedCount: 0,
    });
    expect(outsiderAppend.error?.message).toContain("not_participant");
    expect((await getRoom(id)).moves).toHaveLength(0);
  });

  it("rejects invalid status/result combinations", async () => {
    const { id } = await createPlayingRoom();

    const playingWithResult = await appendMove({
      roomId: id,
      userId: host.id,
      move: { from: "e2", to: "e4" },
      expectedCount: 0,
      nextStatus: "playing",
      result: "w",
    });
    expect(playingWithResult.error?.message).toContain("invalid_result");

    const finishedWithoutResult = await appendMove({
      roomId: id,
      userId: host.id,
      move: { from: "e2", to: "e4" },
      expectedCount: 0,
      nextStatus: "finished",
      result: null,
    });
    expect(finishedWithoutResult.error?.message).toContain("invalid_result");
    expect((await getRoom(id)).moves).toHaveLength(0);
  });

  it("finishes a room with a result and rejects every later append as game_over", async () => {
    const { id } = await createPlayingRoom();

    const finished = await appendMove({
      roomId: id,
      userId: host.id,
      move: { from: "f2", to: "f3" },
      expectedCount: 0,
      nextStatus: "finished",
      result: "w",
    });
    expect(finished.error).toBeNull();
    const finishedRoom = finished.data as { status: string; result: string | null };
    expect(finishedRoom.status).toBe("finished");
    expect(finishedRoom.result).toBe("w");

    const room = await getRoom(id);
    expect(room.status).toBe("finished");
    expect(room.result).toBe("w");
    expect(room.ended_at).not.toBeNull();

    const afterEnd = await appendMove({
      roomId: id,
      userId: guest.id,
      move: { from: "e7", to: "e5" },
      expectedCount: 1,
    });
    expect(afterEnd.error?.message).toContain("game_over");
    expect((await getRoom(id)).moves).toHaveLength(1);
  });

  it("records draw results on finished rooms", async () => {
    const { id } = await createPlayingRoom();

    const drawn = await appendMove({
      roomId: id,
      userId: host.id,
      move: { from: "e2", to: "e4" },
      expectedCount: 0,
      nextStatus: "finished",
      result: "draw",
    });
    expect(drawn.error).toBeNull();
    const room = await getRoom(id);
    expect(room.status).toBe("finished");
    expect(room.result).toBe("draw");
  });
});
