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
      `Anonymous sign-in failed for ${label}: ${error?.message ?? "no session"}`
    );
  }

  createdUserIds.push(data.user.id);
  return { client, id: data.user.id };
}

async function createRoom(
  user: TestUser,
  options: {
    code?: string;
    display?: "classic" | "pokemon";
    assignments?: Record<string, number> | null;
  } = {}
): Promise<{ code: string; id: string }> {
  const code = options.code ?? makeJoinCode();
  const { data, error } = await admin.rpc("create_room", {
    p_code: code,
    p_display: options.display ?? "classic",
    p_user_id: user.id,
    p_piece_assignments: options.assignments ?? null,
  });

  expect(error).toBeNull();
  expect(typeof data).toBe("string");
  const id = data as string;
  createdRoomIds.push(id);
  return { code, id };
}

async function joinRoom(
  user: TestUser,
  code: string,
  assignments: Record<string, number> | null = null
): Promise<string> {
  const { data, error } = await admin.rpc("join_room", {
    p_code: code,
    p_user_id: user.id,
    p_piece_assignments: assignments,
  });
  expect(error).toBeNull();
  expect(typeof data).toBe("string");
  return data as string;
}

async function getRoom(roomId: string) {
  const { data, error } = await admin
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .single();
  expect(error).toBeNull();
  return data as {
    id: string;
    code: string;
    display: string;
    status: string;
    ended_at: string | null;
  };
}

async function getPlayers(roomId: string) {
  const { data, error } = await admin
    .from("room_players")
    .select("role, user_id, piece_assignments, last_seen_at")
    .eq("room_id", roomId);
  expect(error).toBeNull();
  return (data ?? []) as Array<{
    role: string;
    user_id: string;
    piece_assignments: Record<string, number> | null;
    last_seen_at: string;
  }>;
}

async function agePlayerLastSeen(
  roomId: string,
  userId: string,
  secondsAgo = 30
): Promise<void> {
  const { error } = await admin
    .from("room_players")
    .update({
      last_seen_at: new Date(Date.now() - secondsAgo * 1000).toISOString(),
    })
    .eq("room_id", roomId)
    .eq("user_id", userId);
  expect(error).toBeNull();
}

describe.runIf(RUN_INTEGRATION)(
  "PvP rooms migration (integration)",
  () => {
    beforeAll(async () => {
      if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_KEY) {
        throw new Error(
          "Missing integration env: NEXT_PUBLIC_SUPABASE_URL, " +
            "NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), " +
            "SUPABASE_SERVICE_ROLE_KEY"
        );
      }

      admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      host = await createAnonUser("host");
      guest = await createAnonUser("guest");
      outsider = await createAnonUser("outsider");
    }, 45_000);

    afterAll(async () => {
      if (!admin) return;

      if (createdRoomIds.length > 0) {
        const { error } = await admin
          .from("rooms")
          .delete()
          .in("id", createdRoomIds);
        if (error) {
          throw new Error(`Room cleanup failed: ${error.message}`);
        }
      }

      for (const userId of createdUserIds) {
        try {
          await admin.auth.admin.deleteUser(userId);
        } catch {
          // Best-effort cleanup for anonymous auth users.
        }
      }
    }, 30_000);

    it("uses participant-only RLS visibility for rooms and room_players", async () => {
      const { id: roomId } = await createRoom(host);

      const hostRooms = await host.client
        .from("rooms")
        .select("id, status, display")
        .eq("id", roomId);
      expect(hostRooms.error).toBeNull();
      expect(hostRooms.data).toEqual([
        { id: roomId, status: "waiting", display: "classic" },
      ]);

      const hostPlayers = await host.client
        .from("room_players")
        .select("role, user_id")
        .eq("room_id", roomId);
      expect(hostPlayers.error).toBeNull();
      expect(hostPlayers.data).toEqual([
        { role: "host", user_id: host.id },
      ]);

      for (const other of [guest, outsider]) {
        const roomsResult = await other.client
          .from("rooms")
          .select("id")
          .eq("id", roomId);
        expect(roomsResult.error).toBeNull();
        expect(roomsResult.data).toEqual([]);

        const playersResult = await other.client
          .from("room_players")
          .select("role")
          .eq("room_id", roomId);
        expect(playersResult.error).toBeNull();
        expect(playersResult.data).toEqual([]);
      }
    }, 45_000);

    it("join_room admits one guest and rejects a second guest (AC-11)", async () => {
      const { code, id: roomId } = await createRoom(host);

      const joinedRoomId = await joinRoom(guest, code);
      expect(joinedRoomId).toBe(roomId);

      const readyRoom = await getRoom(roomId);
      expect(readyRoom.status).toBe("ready");
      const players = await getPlayers(roomId);
      expect(players).toHaveLength(2);
      expect(players.map((p) => p.role).sort()).toEqual(["guest", "host"]);
      expect(players.every((p) => p.piece_assignments === null)).toBe(true);

      const secondGuest = await admin.rpc("join_room", {
        p_code: code,
        p_user_id: outsider.id,
        p_piece_assignments: null,
      });
      expect(secondGuest.error).not.toBeNull();
      expect(secondGuest.error?.message ?? "").toContain("room_not_joinable");

      const stillReady = await getRoom(roomId);
      expect(stillReady.status).toBe("ready");
      expect(await getPlayers(roomId)).toHaveLength(2);
    }, 45_000);

    it("persists display and per-player piece assignments; classic stays null", async () => {
      const hostAssignments = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
      const guestAssignments = { p: 25, n: 26, b: 27, r: 28, q: 29, k: 30 };

      const { code, id: roomId } = await createRoom(host, {
        display: "pokemon",
        assignments: hostAssignments,
      });
      await joinRoom(guest, code, guestAssignments);

      const room = await getRoom(roomId);
      expect(room.display).toBe("pokemon");

      const players = await getPlayers(roomId);
      const hostRow = players.find((p) => p.role === "host");
      const guestRow = players.find((p) => p.role === "guest");
      expect(hostRow?.piece_assignments).toEqual(hostAssignments);
      expect(guestRow?.piece_assignments).toEqual(guestAssignments);

      const classicWithAssignments = await admin.rpc("create_room", {
        p_code: makeJoinCode(),
        p_display: "classic",
        p_user_id: outsider.id,
        p_piece_assignments: hostAssignments,
      });
      expect(classicWithAssignments.error).not.toBeNull();
      expect(classicWithAssignments.error?.message ?? "").toContain(
        "invalid_assignments"
      );
    }, 45_000);

    it("start_room requires host and ready status (AC-9)", async () => {
      const { code, id: roomId } = await createRoom(host);

      const earlyStart = await admin.rpc("start_room", {
        p_code: code,
        p_user_id: host.id,
      });
      expect(earlyStart.error).not.toBeNull();
      expect(earlyStart.error?.message ?? "").toContain("room_not_ready");
      expect((await getRoom(roomId)).status).toBe("waiting");

      await joinRoom(guest, code);

      const guestStart = await admin.rpc("start_room", {
        p_code: code,
        p_user_id: guest.id,
      });
      expect(guestStart.error).not.toBeNull();
      expect(guestStart.error?.message ?? "").toContain("not_host");
      expect((await getRoom(roomId)).status).toBe("ready");

      const outsiderStart = await admin.rpc("start_room", {
        p_code: code,
        p_user_id: outsider.id,
      });
      expect(outsiderStart.error).not.toBeNull();
      expect(outsiderStart.error?.message ?? "").toContain("not_participant");

      const hostStart = await admin.rpc("start_room", {
        p_code: code,
        p_user_id: host.id,
      });
      expect(hostStart.error).toBeNull();
      expect(hostStart.data).toBe(true);
      expect((await getRoom(roomId)).status).toBe("playing");
    }, 45_000);

    it("leave_room closes lobby rooms, abandons playing rooms, and is idempotent", async () => {
      const waiting = await createRoom(host);
      const waitingLeave = await admin.rpc("leave_room", {
        p_code: waiting.code,
        p_user_id: host.id,
        p_target: "self",
      });
      expect(waitingLeave.error).toBeNull();
      expect(waitingLeave.data).toBe("closed");
      const closedRoom = await getRoom(waiting.id);
      expect(closedRoom.status).toBe("closed");
      expect(closedRoom.ended_at).not.toBeNull();

      const closedJoin = await admin.rpc("join_room", {
        p_code: waiting.code,
        p_user_id: guest.id,
        p_piece_assignments: null,
      });
      expect(closedJoin.error).not.toBeNull();

      const repeatLeave = await admin.rpc("leave_room", {
        p_code: waiting.code,
        p_user_id: host.id,
        p_target: "self",
      });
      expect(repeatLeave.error).toBeNull();
      expect(repeatLeave.data).toBe("closed");

      const ready = await createRoom(host);
      await joinRoom(guest, ready.code);
      const readyLeave = await admin.rpc("leave_room", {
        p_code: ready.code,
        p_user_id: guest.id,
        p_target: "self",
      });
      expect(readyLeave.error).toBeNull();
      expect(readyLeave.data).toBe("closed");
      expect((await getRoom(ready.id)).status).toBe("closed");

      const playing = await createRoom(host);
      await joinRoom(guest, playing.code);
      await admin.rpc("start_room", {
        p_code: playing.code,
        p_user_id: host.id,
      });
      const playingLeave = await admin.rpc("leave_room", {
        p_code: playing.code,
        p_user_id: host.id,
        p_target: "self",
      });
      expect(playingLeave.error).toBeNull();
      expect(playingLeave.data).toBe("abandoned");
      const abandonedRoom = await getRoom(playing.id);
      expect(abandonedRoom.status).toBe("abandoned");
      expect(abandonedRoom.ended_at).not.toBeNull();

      const nonParticipantLeave = await admin.rpc("leave_room", {
        p_code: playing.code,
        p_user_id: outsider.id,
        p_target: "self",
      });
      expect(nonParticipantLeave.error).not.toBeNull();
      expect(nonParticipantLeave.error?.message ?? "").toContain(
        "not_participant"
      );
    }, 45_000);

    it("phase-guards opponent-target leave so a stale lobby leave cannot abandon a playing room", async () => {
      const playing = await createRoom(host);
      await joinRoom(guest, playing.code);
      await admin.rpc("start_room", {
        p_code: playing.code,
        p_user_id: host.id,
      });

      const staleLobbyLeave = await admin.rpc("leave_room", {
        p_code: playing.code,
        p_user_id: host.id,
        p_target: "opponent",
        p_scope: "lobby",
      });
      expect(staleLobbyLeave.error).toBeNull();
      expect(staleLobbyLeave.data).toBe("playing");
      const stillPlaying = await getRoom(playing.id);
      expect(stillPlaying.status).toBe("playing");
      expect(stillPlaying.ended_at).toBeNull();

      const ready = await createRoom(host);
      await joinRoom(guest, ready.code);
      const prematureGameLeave = await admin.rpc("leave_room", {
        p_code: ready.code,
        p_user_id: guest.id,
        p_target: "opponent",
        p_scope: "game",
      });
      expect(prematureGameLeave.error).toBeNull();
      expect(prematureGameLeave.data).toBe("ready");
      expect((await getRoom(ready.id)).status).toBe("ready");

      const invalidTarget = await admin.rpc("leave_room", {
        p_code: ready.code,
        p_user_id: host.id,
        p_target: "someone",
      });
      expect(invalidTarget.error).not.toBeNull();
      expect(invalidTarget.error?.message ?? "").toContain("invalid_target");

      const gameLeave = await admin.rpc("leave_room", {
        p_code: playing.code,
        p_user_id: guest.id,
        p_target: "opponent",
        p_scope: "game",
      });
      expect(gameLeave.error).toBeNull();
      expect(gameLeave.data).toBe("abandoned");
      expect((await getRoom(playing.id)).status).toBe("abandoned");
    }, 45_000);

    it("expires stale participants and heartbeat expires a stale opponent", async () => {
      const fresh = await createRoom(host);
      const freshExpire = await admin.rpc("expire_stale_room", {
        p_code: fresh.code,
      });
      expect(freshExpire.error).toBeNull();
      expect(freshExpire.data).toBe("waiting");

      const staleLobby = await createRoom(host);
      await agePlayerLastSeen(staleLobby.id, host.id);
      const lobbyExpire = await admin.rpc("expire_stale_room", {
        p_code: staleLobby.code,
      });
      expect(lobbyExpire.error).toBeNull();
      expect(lobbyExpire.data).toBe("closed");
      const closed = await getRoom(staleLobby.id);
      expect(closed.status).toBe("closed");
      expect(closed.ended_at).not.toBeNull();

      const stalePlaying = await createRoom(host);
      await joinRoom(guest, stalePlaying.code);
      await admin.rpc("start_room", {
        p_code: stalePlaying.code,
        p_user_id: host.id,
      });
      await agePlayerLastSeen(stalePlaying.id, guest.id);
      const playingExpire = await admin.rpc("expire_stale_room", {
        p_code: stalePlaying.code,
      });
      expect(playingExpire.error).toBeNull();
      expect(playingExpire.data).toBe("abandoned");
      expect((await getRoom(stalePlaying.id)).status).toBe("abandoned");

      const heartbeatRoom = await createRoom(host);
      await joinRoom(guest, heartbeatRoom.code);
      await agePlayerLastSeen(heartbeatRoom.id, guest.id);
      const heartbeat = await admin.rpc("heartbeat_room_player", {
        p_code: heartbeatRoom.code,
        p_user_id: host.id,
      });
      expect(heartbeat.error).toBeNull();
      expect(heartbeat.data).toBe("closed");
      expect((await getRoom(heartbeatRoom.id)).status).toBe("closed");

      const players = await getPlayers(heartbeatRoom.id);
      const hostPlayer = players.find((p) => p.role === "host");
      const elapsedMs = Date.now() - new Date(hostPlayer?.last_seen_at ?? 0).getTime();
      expect(elapsedMs).toBeLessThan(10_000);
    }, 60_000);
  }
);
