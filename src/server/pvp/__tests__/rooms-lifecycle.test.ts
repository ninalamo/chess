import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getRoomState,
  heartbeat,
  inspectJoinableRoom,
  joinRoom,
  leaveRoom,
  startRoom,
  PvpServiceError,
  PvpStoreError,
  type LeaveScope,
  type LeaveTarget,
  type PvpLifecycleDeps,
  type PvpLifecycleStore,
  type PvpRoom,
  type RoomPlayer,
  type RoomState,
  type RoomStatus,
} from "@/server/pvp/rooms";

const NOW = "2026-12-29T10:00:00.000Z";
const STALE = () => new Date(Date.now() - 60_000).toISOString();

const SAMPLE_STATE: RoomState = {
  room: {
    id: "room-1",
    code: "ABC234",
    display: "classic",
    status: "ready",
    moves: [],
    result: null,
    createdAt: NOW,
    updatedAt: NOW,
    endedAt: null,
  },
  players: [],
  you: {
    userId: "user-1",
    role: "host",
    pieceAssignments: null,
    joinedAt: NOW,
    lastSeenAt: NOW,
  },
};

interface SeedRoomInput {
  code?: string;
  status?: RoomStatus;
  hostId?: string;
  guestId?: string;
  hostLastSeenAt?: string;
  guestLastSeenAt?: string;
  endedAt?: string | null;
}

class FakeLifecycleStore implements PvpLifecycleStore {
  rooms = new Map<string, PvpRoom>();
  players = new Map<string, RoomPlayer[]>();
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  rpcErrors: Partial<Record<"start" | "leave" | "heartbeat" | "expire", Error>> = {};
  private nextId = 1;

  seedRoom(input: SeedRoomInput = {}): PvpRoom {
    const code = input.code ?? "ABC234";
    const hostId = input.hostId ?? "host-1";
    const id = `room-${this.nextId++}`;
    const room: PvpRoom = {
      id,
      code,
      display: "classic",
      status: input.status ?? (input.guestId ? "ready" : "waiting"),
      moves: [],
      result: null,
      createdAt: NOW,
      updatedAt: NOW,
      endedAt: input.endedAt ?? null,
    };
    const players: RoomPlayer[] = [
      {
        userId: hostId,
        role: "host",
        pieceAssignments: null,
        joinedAt: NOW,
        lastSeenAt: input.hostLastSeenAt ?? new Date().toISOString(),
      },
    ];
    if (input.guestId) {
      players.push({
        userId: input.guestId,
        role: "guest",
        pieceAssignments: null,
        joinedAt: NOW,
        lastSeenAt: input.guestLastSeenAt ?? new Date().toISOString(),
      });
    }
    this.rooms.set(code, room);
    this.players.set(id, players);
    return room;
  }

  async getRoomByCode(code: string): Promise<PvpRoom | null> {
    return this.rooms.get(code) ?? null;
  }

  async listRoomPlayers(roomId: string): Promise<RoomPlayer[]> {
    return this.players.get(roomId) ?? [];
  }

  async listCatalogIds(): Promise<number[]> {
    return [];
  }

  async rpcCreateRoom(): Promise<string> {
    throw new PvpStoreError("not_used");
  }

  async rpcJoinRoom(args: {
    code: string;
    userId: string;
    assignments: unknown;
  }): Promise<string> {
    this.rpcCalls.push({ name: "join_room", args: { ...args } });
    const room = this.rooms.get(args.code);
    if (!room) throw new PvpStoreError("room_not_found");
    const players = this.players.get(room.id) ?? [];
    if (players.some((p) => p.userId === args.userId)) {
      throw new PvpStoreError("already_participant");
    }
    if (room.status !== "waiting") throw new PvpStoreError("room_not_joinable");
    players.push({
      userId: args.userId,
      role: "guest",
      pieceAssignments: null,
      joinedAt: NOW,
      lastSeenAt: new Date().toISOString(),
    });
    this.players.set(room.id, players);
    room.status = "ready";
    room.updatedAt = NOW;
    return room.id;
  }

  async rpcExpireStaleRoom(code: string): Promise<RoomStatus> {
    this.rpcCalls.push({ name: "expire_stale_room", args: { code } });
    if (this.rpcErrors.expire) throw this.rpcErrors.expire;
    const room = this.rooms.get(code);
    if (!room) throw new PvpStoreError("room_not_found");
    if (!["waiting", "ready", "playing"].includes(room.status)) {
      return room.status;
    }
    const cutoff = Date.now() - 20_000;
    const players = this.players.get(room.id) ?? [];
    if (players.some((p) => Date.parse(p.lastSeenAt) < cutoff)) {
      room.status = room.status === "playing" ? "abandoned" : "closed";
      room.endedAt = new Date().toISOString();
      room.updatedAt = room.endedAt;
    }
    return room.status;
  }

  async rpcStartRoom(args: { code: string; userId: string }): Promise<boolean> {
    this.rpcCalls.push({ name: "start_room", args: { ...args } });
    if (this.rpcErrors.start) throw this.rpcErrors.start;
    const room = this.rooms.get(args.code);
    if (!room) throw new PvpStoreError("room_not_found");
    const actor = (this.players.get(room.id) ?? []).find(
      (p) => p.userId === args.userId
    );
    if (!actor) throw new PvpStoreError("not_participant");
    if (actor.role !== "host") throw new PvpStoreError("not_host");
    if (room.status !== "ready") throw new PvpStoreError("room_not_ready");
    room.status = "playing";
    room.updatedAt = new Date().toISOString();
    return true;
  }

  async rpcLeaveRoom(args: {
    code: string;
    userId: string;
    target: LeaveTarget;
    scope: LeaveScope | null;
  }): Promise<RoomStatus> {
    this.rpcCalls.push({ name: "leave_room", args: { ...args } });
    if (this.rpcErrors.leave) throw this.rpcErrors.leave;
    const room = this.rooms.get(args.code);
    if (!room) throw new PvpStoreError("room_not_found");
    const players = this.players.get(room.id) ?? [];
    const actor = players.find((p) => p.userId === args.userId);
    if (!actor) throw new PvpStoreError("not_participant");
    if (["finished", "closed", "abandoned"].includes(room.status)) {
      return room.status;
    }
    if (args.target === "opponent") {
      if (!players.some((p) => p.userId !== args.userId)) return room.status;
      if (args.scope === null) throw new PvpStoreError("invalid_scope");
      const phaseMatches =
        (args.scope === "lobby" &&
          (room.status === "waiting" || room.status === "ready")) ||
        (args.scope === "game" && room.status === "playing");
      if (!phaseMatches) return room.status;
    }
    const newStatus: RoomStatus =
      room.status === "playing" ? "abandoned" : "closed";
    room.status = newStatus;
    room.endedAt = new Date().toISOString();
    room.updatedAt = room.endedAt;
    return newStatus;
  }

  async rpcHeartbeat(args: {
    code: string;
    userId: string;
  }): Promise<RoomStatus> {
    this.rpcCalls.push({ name: "heartbeat_room_player", args: { ...args } });
    if (this.rpcErrors.heartbeat) throw this.rpcErrors.heartbeat;
    const room = this.rooms.get(args.code);
    if (!room) throw new PvpStoreError("room_not_found");
    const players = this.players.get(room.id) ?? [];
    const actor = players.find((p) => p.userId === args.userId);
    if (!actor) throw new PvpStoreError("not_participant");
    actor.lastSeenAt = new Date().toISOString();
    if (["waiting", "ready", "playing"].includes(room.status)) {
      const cutoff = Date.now() - 20_000;
      const otherStale = players.some(
        (p) => p.userId !== args.userId && Date.parse(p.lastSeenAt) < cutoff
      );
      if (otherStale) {
        room.status = room.status === "playing" ? "abandoned" : "closed";
        room.endedAt = new Date().toISOString();
        room.updatedAt = room.endedAt;
      }
    }
    return room.status;
  }
}

function makeDeps(store: FakeLifecycleStore): PvpLifecycleDeps {
  return { store };
}

async function expectPvpError(
  action: Promise<unknown>,
  status: number,
  code: string
): Promise<PvpServiceError> {
  const error = await action.then(
    () => null,
    (err: unknown) => err
  );
  expect(error).toBeInstanceOf(PvpServiceError);
  expect(error).toMatchObject({ status, code, message: code });
  return error as PvpServiceError;
}

describe("startRoom service", () => {
  let store: FakeLifecycleStore;

  beforeEach(() => {
    store = new FakeLifecycleStore();
  });

  it("lets the host start a ready room", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    const state = await startRoom("host-1", " abc234 ", makeDeps(store));

    expect(state.room.status).toBe("playing");
    expect(state.you).toMatchObject({ userId: "host-1", role: "host" });
    expect(state.players).toHaveLength(2);
    expect(store.rpcCalls).toContainEqual({
      name: "start_room",
      args: { code: "ABC234", userId: "host-1" },
    });
  });

  it("rejects starting a waiting room (AC-9)", async () => {
    store.seedRoom({ hostId: "host-1" });
    await expectPvpError(
      startRoom("host-1", "ABC234", makeDeps(store)),
      409,
      "room_not_ready"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
    expect(
      store.rpcCalls.filter((c) => c.name === "start_room")
    ).toHaveLength(0);
  });

  it.each(["playing", "finished", "closed", "abandoned"] as const)(
    "rejects starting a %s room",
    async (status) => {
      store.seedRoom({ status, hostId: "host-1", guestId: "guest-1" });
      await expectPvpError(
        startRoom("host-1", "ABC234", makeDeps(store)),
        409,
        "room_not_ready"
      );
      expect(store.rooms.get("ABC234")?.status).toBe(status);
    }
  );

  it("forbids the guest from starting", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    await expectPvpError(
      startRoom("guest-1", "ABC234", makeDeps(store)),
      403,
      "not_host"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("ready");
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects non-participants", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    await expectPvpError(
      startRoom("stranger", "ABC234", makeDeps(store)),
      403,
      "not_participant"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects malformed and unknown codes", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    await expectPvpError(
      startRoom("host-1", "bad", makeDeps(store)),
      400,
      "invalid_code"
    );
    await expectPvpError(
      startRoom("host-1", "ZZZZZZ", makeDeps(store)),
      404,
      "room_not_found"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("maps RPC failures", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    store.rpcErrors.start = new PvpStoreError("room_not_ready");
    await expectPvpError(
      startRoom("host-1", "ABC234", makeDeps(store)),
      409,
      "room_not_ready"
    );

    store.rpcErrors.start = new Error("database down");
    await expectPvpError(
      startRoom("host-1", "ABC234", makeDeps(store)),
      503,
      "service_unavailable"
    );
  });
});

describe("getRoomState lazy expiry", () => {
  let store: FakeLifecycleStore;

  beforeEach(() => {
    store = new FakeLifecycleStore();
  });

  it("expires a stale lobby participant and closes the room", async () => {
    store.seedRoom({
      hostId: "host-1",
      guestId: "guest-1",
      guestLastSeenAt: STALE(),
    });

    const state = await getRoomState("host-1", "ABC234", makeDeps(store));

    expect(state.room.status).toBe("closed");
    expect(state.room.endedAt).toBeTruthy();
    expect(store.rpcCalls).toContainEqual({
      name: "expire_stale_room",
      args: { code: "ABC234" },
    });

    await expectPvpError(
      inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
      409,
      "room_not_joinable"
    );
  });

  it("expires a stale playing participant as abandoned", async () => {
    store.seedRoom({
      status: "playing",
      hostId: "host-1",
      guestId: "guest-1",
      hostLastSeenAt: STALE(),
    });

    const state = await getRoomState("guest-1", "ABC234", makeDeps(store));
    expect(state.room.status).toBe("abandoned");
    expect(state.room.endedAt).toBeTruthy();
  });

  it("keeps a fresh room unchanged", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    const state = await getRoomState("host-1", "ABC234", makeDeps(store));
    expect(state.room.status).toBe("ready");
    expect(state.room.endedAt).toBeNull();
  });

  it("rejects non-participants without triggering expiry mutation", async () => {
    store.seedRoom({
      hostId: "host-1",
      guestId: "guest-1",
      hostLastSeenAt: STALE(),
    });

    await expectPvpError(
      getRoomState("stranger", "ABC234", makeDeps(store)),
      403,
      "not_participant"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("ready");
    expect(
      store.rpcCalls.filter((c) => c.name === "expire_stale_room")
    ).toHaveLength(0);
  });

  it("rejects unknown and malformed codes without expire calls", async () => {
    await expectPvpError(
      getRoomState("host-1", "ZZZZZZ", makeDeps(store)),
      404,
      "room_not_found"
    );
    await expectPvpError(
      getRoomState("host-1", "bad", makeDeps(store)),
      400,
      "invalid_code"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });
});

describe("leaveRoom service", () => {
  let store: FakeLifecycleStore;

  beforeEach(() => {
    store = new FakeLifecycleStore();
  });

  it("self-leave closes a waiting lobby", async () => {
    store.seedRoom({ hostId: "host-1" });
    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "self",
      undefined,
      makeDeps(store)
    );

    expect(state.room.status).toBe("closed");
    expect(state.room.endedAt).toBeTruthy();
    expect(state.you).toMatchObject({ userId: "host-1", role: "host" });
    expect(
      store.rpcCalls.find((c) => c.name === "leave_room")?.args
    ).toEqual({ code: "ABC234", userId: "host-1", target: "self", scope: null });
  });

  it("self-leave closes a ready lobby and invalidates the code (AC-12)", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });

    const state = await leaveRoom(
      "guest-1",
      "ABC234",
      "self",
      undefined,
      makeDeps(store)
    );
    expect(state.room.status).toBe("closed");
    expect(state.players).toHaveLength(2);

    await expectPvpError(
      inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
      409,
      "room_not_joinable"
    );
    await expectPvpError(
      joinRoom("guest-2", { code: "ABC234" }, makeDeps(store)),
      409,
      "room_not_joinable"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("closed");
  });

  it("self-leave abandons a playing room", async () => {
    store.seedRoom({
      status: "playing",
      hostId: "host-1",
      guestId: "guest-1",
    });
    const state = await leaveRoom(
      "guest-1",
      "ABC234",
      "self",
      undefined,
      makeDeps(store)
    );
    expect(state.room.status).toBe("abandoned");
    expect(state.room.endedAt).toBeTruthy();
    expect(
      store.rpcCalls.find((c) => c.name === "leave_room")?.args
    ).toMatchObject({ target: "self", scope: null });
  });

  it("self-leave on a terminal room is idempotent", async () => {
    store.seedRoom({
      status: "closed",
      hostId: "host-1",
      guestId: "guest-1",
      endedAt: "2026-12-29T09:00:00.000Z",
    });
    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "self",
      "lobby",
      makeDeps(store)
    );
    expect(state.room.status).toBe("closed");
    expect(state.room.endedAt).toBe("2026-12-29T09:00:00.000Z");
    expect(
      store.rpcCalls.filter((c) => c.name === "leave_room")
    ).toHaveLength(1);
  });

  it("defaults omitted target to self", async () => {
    store.seedRoom({ hostId: "host-1" });
    const state = await leaveRoom("host-1", "ABC234", undefined, undefined, makeDeps(store));
    expect(state.room.status).toBe("closed");
    expect(
      store.rpcCalls.find((c) => c.name === "leave_room")?.args
    ).toMatchObject({ target: "self" });
  });

  it("opponent-target lobby leave closes a ready room", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });

    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "opponent",
      "lobby",
      makeDeps(store)
    );
    expect(state.room.status).toBe("closed");
    expect(
      store.rpcCalls.find((c) => c.name === "leave_room")?.args
    ).toEqual({
      code: "ABC234",
      userId: "host-1",
      target: "opponent",
      scope: "lobby",
    });
  });

  it("opponent-target lobby leave after playing is a no-op", async () => {
    store.seedRoom({
      status: "playing",
      hostId: "host-1",
      guestId: "guest-1",
    });

    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "opponent",
      "lobby",
      makeDeps(store)
    );
    expect(state.room.status).toBe("playing");
    expect(store.rooms.get("ABC234")?.status).toBe("playing");
    expect(
      store.rpcCalls.filter((c) => c.name === "leave_room")
    ).toHaveLength(0);
  });

  it("opponent-target game leave before playing is a no-op", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });

    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "opponent",
      "game",
      makeDeps(store)
    );
    expect(state.room.status).toBe("ready");
    expect(
      store.rpcCalls.filter((c) => c.name === "leave_room")
    ).toHaveLength(0);
  });

  it("opponent-target game leave abandons a playing room", async () => {
    store.seedRoom({
      status: "playing",
      hostId: "host-1",
      guestId: "guest-1",
    });

    const state = await leaveRoom(
      "guest-1",
      "ABC234",
      "opponent",
      "game",
      makeDeps(store)
    );
    expect(state.room.status).toBe("abandoned");
    expect(
      store.rpcCalls.find((c) => c.name === "leave_room")?.args
    ).toMatchObject({ target: "opponent", scope: "game" });
  });

  it("opponent-target leave in a waiting room with no opponent is a no-op", async () => {
    store.seedRoom({ hostId: "host-1" });
    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "opponent",
      "lobby",
      makeDeps(store)
    );
    expect(state.room.status).toBe("waiting");
    expect(
      store.rpcCalls.filter((c) => c.name === "leave_room")
    ).toHaveLength(0);
  });

  it("opponent-target leave on a terminal room is a no-op", async () => {
    store.seedRoom({
      status: "abandoned",
      hostId: "host-1",
      guestId: "guest-1",
    });
    const state = await leaveRoom(
      "host-1",
      "ABC234",
      "opponent",
      "game",
      makeDeps(store)
    );
    expect(state.room.status).toBe("abandoned");
    expect(
      store.rpcCalls.filter((c) => c.name === "leave_room")
    ).toHaveLength(0);
  });

  it.each([undefined, null, "elsewhere"])(
    "rejects opponent-target leave without a valid scope (%j)",
    async (scope) => {
      store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
      await expectPvpError(
        leaveRoom(
          "host-1",
          "ABC234",
          "opponent",
          scope,
          makeDeps(store)
        ),
        400,
        "invalid_scope"
      );
      expect(store.rpcCalls).toHaveLength(0);
      expect(store.rooms.get("ABC234")?.status).toBe("ready");
    }
  );

  it.each(["enemy", null, 42])(
    "rejects invalid leave target %j",
    async (target) => {
      store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
      await expectPvpError(
        leaveRoom(
          "host-1",
          "ABC234",
          target,
          "lobby",
          makeDeps(store)
        ),
        400,
        "invalid_target"
      );
      expect(store.rpcCalls).toHaveLength(0);
    }
  );

  it("rejects non-participants without mutating the room", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    await expectPvpError(
      leaveRoom("stranger", "ABC234", "self", undefined, makeDeps(store)),
      403,
      "not_participant"
    );
    await expectPvpError(
      leaveRoom(
        "stranger",
        "ABC234",
        "opponent",
        "lobby",
        makeDeps(store)
      ),
      403,
      "not_participant"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("ready");
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects malformed and unknown codes", async () => {
    await expectPvpError(
      leaveRoom("host-1", "bad", "self", undefined, makeDeps(store)),
      400,
      "invalid_code"
    );
    await expectPvpError(
      leaveRoom("host-1", "ZZZZZZ", "self", undefined, makeDeps(store)),
      404,
      "room_not_found"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("maps RPC failures", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    store.rpcErrors.leave = new Error("database down");
    await expectPvpError(
      leaveRoom("host-1", "ABC234", "self", undefined, makeDeps(store)),
      503,
      "service_unavailable"
    );
  });
});

describe("heartbeat service", () => {
  let store: FakeLifecycleStore;

  beforeEach(() => {
    store = new FakeLifecycleStore();
  });

  it("refreshes the caller's last_seen_at and returns state", async () => {
    const old = STALE();
    store.seedRoom({
      hostId: "host-1",
      guestId: "guest-1",
      hostLastSeenAt: old,
    });

    const state = await heartbeat("host-1", " abc234 ", makeDeps(store));

    expect(state.room.status).toBe("ready");
    expect(state.you.lastSeenAt).not.toBe(old);
    expect(Date.parse(state.you.lastSeenAt)).toBeGreaterThan(Date.parse(old));
    expect(store.rpcCalls).toContainEqual({
      name: "heartbeat_room_player",
      args: { code: "ABC234", userId: "host-1" },
    });
  });

  it("closes a lobby when the other participant is stale", async () => {
    store.seedRoom({
      hostId: "host-1",
      guestId: "guest-1",
      hostLastSeenAt: STALE(),
    });

    const state = await heartbeat("guest-1", "ABC234", makeDeps(store));

    expect(state.room.status).toBe("closed");
    expect(state.room.endedAt).toBeTruthy();
    await expectPvpError(
      inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
      409,
      "room_not_joinable"
    );
  });

  it("abandons a playing room when the other participant is stale", async () => {
    store.seedRoom({
      status: "playing",
      hostId: "host-1",
      guestId: "guest-1",
      guestLastSeenAt: STALE(),
    });

    const state = await heartbeat("host-1", "ABC234", makeDeps(store));
    expect(state.room.status).toBe("abandoned");
    expect(state.room.endedAt).toBeTruthy();
  });

  it("keeps terminal rooms unchanged", async () => {
    store.seedRoom({
      status: "closed",
      hostId: "host-1",
      guestId: "guest-1",
      endedAt: "2026-12-29T09:00:00.000Z",
    });
    const state = await heartbeat("host-1", "ABC234", makeDeps(store));
    expect(state.room.status).toBe("closed");
    expect(state.room.endedAt).toBe("2026-12-29T09:00:00.000Z");
  });

  it("rejects non-participants and unknown/malformed codes", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });

    await expectPvpError(
      heartbeat("stranger", "ABC234", makeDeps(store)),
      403,
      "not_participant"
    );
    await expectPvpError(
      heartbeat("host-1", "ZZZZZZ", makeDeps(store)),
      404,
      "room_not_found"
    );
    await expectPvpError(
      heartbeat("host-1", "bad", makeDeps(store)),
      400,
      "invalid_code"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("ready");
  });

  it("maps RPC failures", async () => {
    store.seedRoom({ hostId: "host-1", guestId: "guest-1" });
    store.rpcErrors.heartbeat = new Error("database down");
    await expectPvpError(
      heartbeat("host-1", "ABC234", makeDeps(store)),
      503,
      "service_unavailable"
    );
  });
});

describe("PvP room lifecycle API routes", () => {
  const requireUserMock = vi.fn();
  const getRoomStateMock = vi.fn();
  const startRoomMock = vi.fn();
  const leaveRoomMock = vi.fn();
  const heartbeatMock = vi.fn();

  let stateRoute: typeof import("@/app/api/rooms/[code]/route");
  let startRoute: typeof import("@/app/api/rooms/[code]/start/route");
  let leaveRoute: typeof import("@/app/api/rooms/[code]/leave/route");
  let heartbeatRoute: typeof import("@/app/api/rooms/[code]/heartbeat/route");

  function jsonRequest(body: unknown): Request {
    return {
      json: async () => body,
    } as unknown as Request;
  }

  function invalidJsonRequest(): Request {
    return {
      json: async () => {
        throw new SyntaxError("Unexpected token");
      },
    } as unknown as Request;
  }

  function context(code = "abc234") {
    return { params: Promise.resolve({ code }) };
  }

  function unauthorizedResult() {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "unauthorized" },
        { status: 401 }
      ),
    };
  }

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    requireUserMock.mockResolvedValue({ ok: true, user: { id: "user-1" } });
    vi.doMock("@/server/auth/require-user", () => ({
      requireUser: requireUserMock,
    }));
    vi.doMock("@/server/pvp/rooms", () => ({
      getRoomState: getRoomStateMock,
      startRoom: startRoomMock,
      leaveRoom: leaveRoomMock,
      heartbeat: heartbeatMock,
      PvpServiceError,
    }));
    stateRoute = await import("@/app/api/rooms/[code]/route");
    startRoute = await import("@/app/api/rooms/[code]/start/route");
    leaveRoute = await import("@/app/api/rooms/[code]/leave/route");
    heartbeatRoute = await import("@/app/api/rooms/[code]/heartbeat/route");
  });

  afterEach(() => {
    vi.doUnmock("@/server/auth/require-user");
    vi.doUnmock("@/server/pvp/rooms");
    vi.resetModules();
  });

  it("all four routes pass through 401 without calling services", async () => {
    requireUserMock.mockImplementation(async () => unauthorizedResult());
    const responses = await Promise.all([
      stateRoute.GET({} as Request, context()),
      startRoute.POST({} as Request, context()),
      leaveRoute.POST(jsonRequest({ target: "self" }), context()),
      heartbeatRoute.POST({} as Request, context()),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: "unauthorized",
      });
    }
    expect(getRoomStateMock).not.toHaveBeenCalled();
    expect(startRoomMock).not.toHaveBeenCalled();
    expect(leaveRoomMock).not.toHaveBeenCalled();
    expect(heartbeatMock).not.toHaveBeenCalled();
  });

  it("GET /api/rooms/[code] awaits params and returns state", async () => {
    getRoomStateMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await stateRoute.GET({} as Request, context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(getRoomStateMock).toHaveBeenCalledWith("user-1", "abc234");
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(403, "not_participant"), 403],
    [new PvpServiceError(404, "room_not_found"), 404],
  ])(
    "GET /api/rooms/[code] maps service errors",
    async (error, status) => {
      getRoomStateMock.mockRejectedValueOnce(error);
      const response = await stateRoute.GET({} as Request, context());
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("GET /api/rooms/[code] maps unexpected errors to 500", async () => {
    getRoomStateMock.mockRejectedValueOnce(new Error("boom"));
    const response = await stateRoute.GET({} as Request, context());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });

  it("POST /api/rooms/[code]/start awaits params and returns state", async () => {
    startRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await startRoute.POST({} as Request, context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(startRoomMock).toHaveBeenCalledWith("user-1", "abc234");
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(403, "not_host"), 403],
    [new PvpServiceError(403, "not_participant"), 403],
    [new PvpServiceError(404, "room_not_found"), 404],
    [new PvpServiceError(409, "room_not_ready"), 409],
  ])(
    "POST /api/rooms/[code]/start maps service errors",
    async (error, status) => {
      startRoomMock.mockRejectedValueOnce(error);
      const response = await startRoute.POST({} as Request, context());
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("POST /api/rooms/[code]/start maps unexpected errors to 500", async () => {
    startRoomMock.mockRejectedValueOnce(new Error("boom"));
    const response = await startRoute.POST({} as Request, context());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });

  it("POST /api/rooms/[code]/heartbeat awaits params and returns state", async () => {
    heartbeatMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await heartbeatRoute.POST({} as Request, context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(heartbeatMock).toHaveBeenCalledWith("user-1", "abc234");
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(403, "not_participant"), 403],
    [new PvpServiceError(404, "room_not_found"), 404],
    [new PvpServiceError(503, "service_unavailable"), 503],
  ])(
    "POST /api/rooms/[code]/heartbeat maps service errors",
    async (error, status) => {
      heartbeatMock.mockRejectedValueOnce(error);
      const response = await heartbeatRoute.POST({} as Request, context());
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("POST /api/rooms/[code]/heartbeat maps unexpected errors to 500", async () => {
    heartbeatMock.mockRejectedValueOnce(new Error("boom"));
    const response = await heartbeatRoute.POST({} as Request, context());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });

  it("POST /api/rooms/[code]/leave awaits params and returns state", async () => {
    leaveRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await leaveRoute.POST(
      jsonRequest({ target: "opponent", scope: "lobby" }),
      context()
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(leaveRoomMock).toHaveBeenCalledWith(
      "user-1",
      "abc234",
      "opponent",
      "lobby"
    );
  });

  it("POST /api/rooms/[code]/leave passes minimal self body", async () => {
    leaveRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await leaveRoute.POST(
      jsonRequest({ target: "self" }),
      context()
    );
    expect(response.status).toBe(200);
    expect(leaveRoomMock).toHaveBeenCalledWith(
      "user-1",
      "abc234",
      "self",
      undefined
    );
  });

  it.each([
    ["invalid JSON", () => invalidJsonRequest()],
    ["array body", () => jsonRequest([])],
    ["null body", () => jsonRequest(null)],
  ])("POST /api/rooms/[code]/leave rejects %s", async (_label, makeReq) => {
    const response = await leaveRoute.POST(makeReq(), context());
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_body" });
    expect(leaveRoomMock).not.toHaveBeenCalled();
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(400, "invalid_target"), 400],
    [new PvpServiceError(400, "invalid_scope"), 400],
    [new PvpServiceError(403, "not_participant"), 403],
    [new PvpServiceError(404, "room_not_found"), 404],
    [new PvpServiceError(503, "service_unavailable"), 503],
  ])(
    "POST /api/rooms/[code]/leave maps service errors",
    async (error, status) => {
      leaveRoomMock.mockRejectedValueOnce(error);
      const response = await leaveRoute.POST(
        jsonRequest({ target: "self" }),
        context()
      );
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("POST /api/rooms/[code]/leave maps unexpected errors to 500", async () => {
    leaveRoomMock.mockRejectedValueOnce(new Error("boom"));
    const response = await leaveRoute.POST(
      jsonRequest({ target: "self" }),
      context()
    );
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });
});
