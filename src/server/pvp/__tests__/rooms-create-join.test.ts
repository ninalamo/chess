import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PieceAssignments } from "@/lib/pokemon/types";
import {
  createRoom,
  getRoomState,
  inspectJoinableRoom,
  joinRoom,
  normalizeJoinCode,
  PvpServiceError,
  PvpStoreError,
  type PvpDeps,
  type PvpRoom,
  type PvpStore,
  type RoomDisplay,
  type RoomPlayer,
  type RoomState,
  type RoomStatus,
} from "@/server/pvp/rooms";

const CATALOG_IDS = new Set(Array.from({ length: 151 }, (_, i) => i + 1));
const HOST_ASSIGNMENTS: PieceAssignments = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
// Intentionally reuses host IDs 1, 2, 3, 4 (allowed across players).
const GUEST_ASSIGNMENTS: PieceAssignments = { p: 1, n: 2, b: 3, r: 4, q: 7, k: 8 };
const NOW = "2026-12-29T10:00:00.000Z";

const SAMPLE_STATE: RoomState = {
  room: {
    id: "room-1",
    code: "ABC234",
    display: "classic",
    status: "waiting",
    moves: [],
    result: null,
    createdAt: NOW,
    updatedAt: NOW,
    endedAt: null,
  },
  players: [
    {
      userId: "user-1",
      role: "host",
      pieceAssignments: null,
      joinedAt: NOW,
      lastSeenAt: NOW,
    },
  ],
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
  display?: RoomDisplay;
  status?: RoomStatus;
  hostId?: string;
  guestId?: string;
  hostAssignments?: PieceAssignments | null;
  guestAssignments?: PieceAssignments | null;
  hostLastSeenAt?: string;
  guestLastSeenAt?: string;
}

class FakePvpStore implements PvpStore {
  rooms = new Map<string, PvpRoom>();
  players = new Map<string, RoomPlayer[]>();
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  catalogCalls = 0;
  catalogIds = [...CATALOG_IDS];
  catalogError: Error | null = null;
  joinRpcError: Error | null = null;
  private nextId = 1;

  seedRoom(input: SeedRoomInput = {}): PvpRoom {
    const code = input.code ?? "ABC234";
    const hostId = input.hostId ?? "host-1";
    const id = `room-${this.nextId++}`;
    const status = input.status ?? (input.guestId ? "ready" : "waiting");
    const room: PvpRoom = {
      id,
      code,
      display: input.display ?? "classic",
      status,
      moves: [],
      result: null,
      createdAt: NOW,
      updatedAt: NOW,
      endedAt: null,
    };
    const players: RoomPlayer[] = [
      {
        userId: hostId,
        role: "host",
        pieceAssignments: input.hostAssignments ?? null,
        joinedAt: NOW,
        lastSeenAt: input.hostLastSeenAt ?? new Date().toISOString(),
      },
    ];
    if (input.guestId) {
      players.push({
        userId: input.guestId,
        role: "guest",
        pieceAssignments: input.guestAssignments ?? null,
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
    this.catalogCalls += 1;
    if (this.catalogError) throw this.catalogError;
    return [...this.catalogIds];
  }

  async rpcCreateRoom(args: {
    code: string;
    display: RoomDisplay;
    userId: string;
    assignments: PieceAssignments | null;
  }): Promise<string> {
    this.rpcCalls.push({ name: "create_room", args });
    if (this.rooms.has(args.code)) {
      throw new PvpStoreError(
        'duplicate key value violates unique constraint "rooms_code_key"',
        "23505"
      );
    }
    const id = `room-${this.nextId++}`;
    const room: PvpRoom = {
      id,
      code: args.code,
      display: args.display,
      status: "waiting",
      moves: [],
      result: null,
      createdAt: NOW,
      updatedAt: NOW,
      endedAt: null,
    };
    this.rooms.set(args.code, room);
    this.players.set(id, [
      {
        userId: args.userId,
        role: "host",
        pieceAssignments: args.assignments,
        joinedAt: NOW,
        lastSeenAt: NOW,
      },
    ]);
    return id;
  }

  async rpcJoinRoom(args: {
    code: string;
    userId: string;
    assignments: PieceAssignments | null;
  }): Promise<string> {
    this.rpcCalls.push({ name: "join_room", args });
    if (this.joinRpcError) throw this.joinRpcError;
    const room = this.rooms.get(args.code);
    if (!room) throw new PvpStoreError("room_not_found");
    const players = this.players.get(room.id) ?? [];
    if (players.some((p) => p.userId === args.userId)) {
      throw new PvpStoreError("already_participant");
    }
    if (room.status !== "waiting") {
      throw new PvpStoreError("room_not_joinable");
    }
    if (players.some((p) => p.role === "guest")) {
      throw new PvpStoreError("room_full");
    }
    if (room.display === "classic" && args.assignments !== null) {
      throw new PvpStoreError("invalid_assignments");
    }
    if (room.display === "pokemon" && args.assignments === null) {
      throw new PvpStoreError("invalid_assignments");
    }
    players.push({
      userId: args.userId,
      role: "guest",
      pieceAssignments: args.assignments,
      joinedAt: NOW,
      lastSeenAt: NOW,
    });
    this.players.set(room.id, players);
    room.status = "ready";
    room.updatedAt = NOW;
    return room.id;
  }

  async rpcExpireStaleRoom(code: string): Promise<RoomStatus> {
    this.rpcCalls.push({ name: "expire_stale_room", args: { code } });
    const room = this.rooms.get(code);
    if (!room) throw new PvpStoreError("room_not_found");
    if (!["waiting", "ready", "playing"].includes(room.status)) {
      return room.status;
    }
    const cutoff = Date.now() - 20_000;
    const players = this.players.get(room.id) ?? [];
    const stale = players.some((p) => Date.parse(p.lastSeenAt) < cutoff);
    if (stale) {
      room.status = room.status === "playing" ? "abandoned" : "closed";
      room.endedAt = new Date().toISOString();
      room.updatedAt = room.endedAt;
    }
    return room.status;
  }
}

function makeDeps(
  store: FakePvpStore,
  overrides: Partial<PvpDeps> = {}
): PvpDeps {
  return { store, generateCode: () => "ABC234", ...overrides };
}

function codeSequence(...codes: string[]): () => string {
  let index = 0;
  return () => codes[Math.min(index++, codes.length - 1)];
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

describe("normalizeJoinCode", () => {
  it("trims and uppercases input", () => {
    expect(normalizeJoinCode("  abC234 ")).toBe("ABC234");
  });
});

describe("createRoom service", () => {
  let store: FakePvpStore;

  beforeEach(() => {
    store = new FakePvpStore();
  });

  it("creates a waiting classic room by default", async () => {
    const state = await createRoom("user-1", {}, makeDeps(store));

    expect(state.room).toMatchObject({
      code: "ABC234",
      display: "classic",
      status: "waiting",
      moves: [],
      result: null,
      endedAt: null,
    });
    expect(state.players).toHaveLength(1);
    expect(state.you).toMatchObject({
      userId: "user-1",
      role: "host",
      pieceAssignments: null,
    });
    expect(store.rpcCalls).toEqual([
      {
        name: "create_room",
        args: {
          code: "ABC234",
          display: "classic",
          userId: "user-1",
          assignments: null,
        },
      },
    ]);
    expect(store.catalogCalls).toBe(0);
  });

  it("creates a pokemon room with validated host assignments", async () => {
    const state = await createRoom(
      "user-1",
      { display: "pokemon", assignments: HOST_ASSIGNMENTS },
      makeDeps(store)
    );

    expect(state.room.display).toBe("pokemon");
    expect(state.room.status).toBe("waiting");
    expect(state.you.pieceAssignments).toEqual(HOST_ASSIGNMENTS);
    expect(store.catalogCalls).toBe(1);
    expect(store.rpcCalls[0]).toEqual({
      name: "create_room",
      args: {
        code: "ABC234",
        display: "pokemon",
        userId: "user-1",
        assignments: HOST_ASSIGNMENTS,
      },
    });
  });

  it("rejects non-null assignments for classic rooms", async () => {
    await expectPvpError(
      createRoom(
        "user-1",
        { display: "classic", assignments: HOST_ASSIGNMENTS },
        makeDeps(store)
      ),
      400,
      "invalid_assignments"
    );
    await expectPvpError(
      createRoom("user-1", { assignments: HOST_ASSIGNMENTS }, makeDeps(store)),
      400,
      "invalid_assignments"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.size).toBe(0);
  });

  it.each(["3d", 42, true, {}])(
    "rejects invalid display %j",
    async (display) => {
      await expectPvpError(
        createRoom("user-1", { display }, makeDeps(store)),
        400,
        "invalid_display"
      );
      expect(store.rpcCalls).toHaveLength(0);
    }
  );

  it.each([
    ["missing key", { p: 1, n: 2, b: 3, r: 4, q: 5 }],
    ["duplicate IDs", { ...HOST_ASSIGNMENTS, k: 1 }],
    ["unknown catalog ID", { ...HOST_ASSIGNMENTS, k: 999 }],
    ["non-number ID", { ...HOST_ASSIGNMENTS, k: "6" }],
    ["extra key", { ...HOST_ASSIGNMENTS, extra: 7 }],
    ["null", null],
    ["array", [1, 2, 3, 4, 5, 6]],
    ["string", "1,2,3,4,5,6"],
  ])(
    "rejects invalid pokemon assignments (%s)",
    async (_label, assignments) => {
      await expectPvpError(
        createRoom(
          "user-1",
          { display: "pokemon", assignments },
          makeDeps(store)
        ),
        400,
        "invalid_assignments"
      );
      expect(store.rpcCalls).toHaveLength(0);
      expect(store.rooms.size).toBe(0);
    }
  );

  it("returns 503 catalog_unavailable when the catalog cannot load", async () => {
    store.catalogError = new Error("catalog down");
    await expectPvpError(
      createRoom(
        "user-1",
        { display: "pokemon", assignments: HOST_ASSIGNMENTS },
        makeDeps(store)
      ),
      503,
      "catalog_unavailable"
    );
    await expectPvpError(
      createRoom(
        "user-1",
        { display: "pokemon", assignments: HOST_ASSIGNMENTS },
        makeDeps(store, {
          getCatalogIds: async () => {
            throw new Error("catalog loader failed");
          },
        })
      ),
      503,
      "catalog_unavailable"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("creates classic rooms even when the catalog is unavailable", async () => {
    store.catalogError = new Error("catalog down");
    const state = await createRoom(
      "user-1",
      { display: "classic" },
      makeDeps(store)
    );
    expect(state.room.display).toBe("classic");
    expect(store.catalogCalls).toBe(0);
  });

  it("retries code generation on unique code collisions", async () => {
    store.seedRoom({ code: "ABC234", hostId: "someone-else" });
    const generateCode = vi.fn(codeSequence("ABC234", "DEF567"));

    const state = await createRoom(
      "user-1",
      { display: "classic" },
      makeDeps(store, { generateCode })
    );

    expect(state.room.code).toBe("DEF567");
    expect(generateCode).toHaveBeenCalledTimes(2);
    expect(
      store.rpcCalls.filter((call) => call.name === "create_room")
    ).toHaveLength(2);
  });

  it("fails with 503 code_generation_failed after repeated collisions", async () => {
    store.seedRoom({ code: "ABC234", hostId: "someone-else" });
    const generateCode = vi.fn(() => "ABC234");

    await expectPvpError(
      createRoom("user-1", {}, makeDeps(store, { generateCode })),
      503,
      "code_generation_failed"
    );
    expect(generateCode.mock.calls.length).toBeGreaterThan(1);
    expect(store.rooms.size).toBe(1);
  });

  it("allows reusing the same Pokemon assignments in a new room", async () => {
    const generateCode = vi.fn(codeSequence("ABC234", "DEF567"));
    const deps = makeDeps(store, { generateCode });

    const first = await createRoom(
      "user-1",
      { display: "pokemon", assignments: HOST_ASSIGNMENTS },
      deps
    );
    const second = await createRoom(
      "user-1",
      { display: "pokemon", assignments: HOST_ASSIGNMENTS },
      deps
    );

    expect(first.room.code).toBe("ABC234");
    expect(second.room.code).toBe("DEF567");
    expect(second.you.pieceAssignments).toEqual(HOST_ASSIGNMENTS);
    expect(store.rooms.size).toBe(2);
  });

  it("rejects an empty actor id", async () => {
    await expectPvpError(
      createRoom("", {}, makeDeps(store)),
      400,
      "invalid_user"
    );
  });
});

describe("inspectJoinableRoom service", () => {
  let store: FakePvpStore;

  beforeEach(() => {
    store = new FakePvpStore();
  });

  it("returns only the host display for a joinable classic room", async () => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    const result = await inspectJoinableRoom(
      "guest-1",
      " abc234 ",
      makeDeps(store)
    );

    expect(result).toEqual({ display: "classic" });
    expect(Object.keys(result)).toEqual(["display"]);
    expect(store.rpcCalls).toContainEqual({
      name: "expire_stale_room",
      args: { code: "ABC234" },
    });
  });

  it("returns only the host display for a joinable pokemon room", async () => {
    store.seedRoom({
      code: "DEF567",
      display: "pokemon",
      hostId: "host-1",
      hostAssignments: HOST_ASSIGNMENTS,
    });
    const result = await inspectJoinableRoom(
      "guest-1",
      "DEF567",
      makeDeps(store)
    );
    expect(result).toEqual({ display: "pokemon" });
    expect(JSON.stringify(result)).not.toContain("host-1");
  });

  it.each([
    "",
    "   ",
    "ABC23",
    "ABC2345",
    "ABCDE1",
    "ABCDE0",
    "ABCDEI",
    "ABCDEO",
    "ABC 23",
  ])("rejects invalid code %j without mutations", async (code) => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    await expectPvpError(
      inspectJoinableRoom("guest-1", code, makeDeps(store)),
      400,
      "invalid_code"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
  });

  it("rejects an unknown code with 404", async () => {
    await expectPvpError(
      inspectJoinableRoom("guest-1", "ZZZZZZ", makeDeps(store)),
      404,
      "room_not_found"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects the host inspecting their own room without expiring it", async () => {
    store.seedRoom({
      code: "ABC234",
      hostId: "host-1",
      hostLastSeenAt: new Date(Date.now() - 60_000).toISOString(),
    });
    await expectPvpError(
      inspectJoinableRoom("host-1", "ABC234", makeDeps(store)),
      409,
      "already_participant"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
  });

  it("rejects a room that already has a guest with room_full", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "ready",
      hostId: "host-1",
      guestId: "guest-1",
    });
    await expectPvpError(
      inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
      409,
      "room_full"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects a waiting room with an orphan guest row with room_full", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "waiting",
      hostId: "host-1",
      guestId: "guest-1",
    });
    await expectPvpError(
      inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
      409,
      "room_full"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it.each(["closed", "playing", "finished", "abandoned"] as const)(
    "rejects a %s room with room_not_joinable",
    async (status) => {
      store.seedRoom({
        code: "ABC234",
        status,
        hostId: "host-1",
        guestId: status === "closed" ? undefined : "guest-1",
      });
      await expectPvpError(
        inspectJoinableRoom("guest-2", "ABC234", makeDeps(store)),
        409,
        "room_not_joinable"
      );
      expect(store.rpcCalls).toHaveLength(0);
      expect(store.rooms.get("ABC234")?.status).toBe(status);
    }
  );

  it("lazily expires a stale host and rejects the closed room", async () => {
    store.seedRoom({
      code: "ABC234",
      hostId: "host-1",
      hostLastSeenAt: new Date(Date.now() - 60_000).toISOString(),
    });
    await expectPvpError(
      inspectJoinableRoom("guest-1", "ABC234", makeDeps(store)),
      409,
      "room_not_joinable"
    );
    expect(store.rooms.get("ABC234")?.status).toBe("closed");
    expect(store.rpcCalls).toContainEqual({
      name: "expire_stale_room",
      args: { code: "ABC234" },
    });
  });
});

describe("joinRoom service", () => {
  let store: FakePvpStore;

  beforeEach(() => {
    store = new FakePvpStore();
  });

  it("joins a waiting classic room without assignments", async () => {
    store.seedRoom({ code: "ABC234", display: "classic", hostId: "host-1" });

    const state = await joinRoom(
      "guest-1",
      { code: " abc234 " },
      makeDeps(store)
    );

    expect(state.room.status).toBe("ready");
    expect(state.players).toHaveLength(2);
    expect(state.players.find((p) => p.role === "host")).toMatchObject({
      userId: "host-1",
      pieceAssignments: null,
    });
    expect(state.you).toMatchObject({
      userId: "guest-1",
      role: "guest",
      pieceAssignments: null,
    });
    expect(
      store.rpcCalls.find((call) => call.name === "join_room")?.args
    ).toEqual({ code: "ABC234", userId: "guest-1", assignments: null });
    expect(store.catalogCalls).toBe(0);
  });

  it("rejects assignments for a classic room and leaves it untouched", async () => {
    store.seedRoom({ code: "ABC234", display: "classic", hostId: "host-1" });

    await expectPvpError(
      joinRoom(
        "guest-1",
        { code: "ABC234", assignments: GUEST_ASSIGNMENTS },
        makeDeps(store)
      ),
      400,
      "invalid_assignments"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
    expect(store.players.get("room-1")).toHaveLength(1);
  });

  it("joins a pokemon room reusing host Pokemon IDs", async () => {
    store.seedRoom({
      code: "ABC234",
      display: "pokemon",
      hostId: "host-1",
      hostAssignments: HOST_ASSIGNMENTS,
    });

    const state = await joinRoom(
      "guest-1",
      { code: "ABC234", assignments: GUEST_ASSIGNMENTS },
      makeDeps(store)
    );

    expect(state.room.status).toBe("ready");
    expect(state.you.pieceAssignments).toEqual(GUEST_ASSIGNMENTS);
    const host = state.players.find((p) => p.role === "host");
    expect(host?.pieceAssignments).toEqual(HOST_ASSIGNMENTS);
    expect(store.catalogCalls).toBe(1);
    expect(
      store.rpcCalls.find((call) => call.name === "join_room")?.args
    ).toEqual({
      code: "ABC234",
      userId: "guest-1",
      assignments: GUEST_ASSIGNMENTS,
    });
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["duplicate IDs", { ...GUEST_ASSIGNMENTS, k: 1 }],
    ["unknown catalog ID", { ...GUEST_ASSIGNMENTS, k: 999 }],
    ["missing group", { p: 1, n: 2, b: 3, r: 4, q: 5 }],
  ])(
    "rejects invalid pokemon join assignments (%s)",
    async (_label, assignments) => {
      store.seedRoom({
        code: "ABC234",
        display: "pokemon",
        hostId: "host-1",
        hostAssignments: HOST_ASSIGNMENTS,
      });

      await expectPvpError(
        joinRoom(
          "guest-1",
          { code: "ABC234", assignments },
          makeDeps(store)
        ),
        400,
        "invalid_assignments"
      );
      expect(
        store.rpcCalls.filter((call) => call.name === "join_room")
      ).toHaveLength(0);
      expect(store.rooms.get("ABC234")?.status).toBe("waiting");
      expect(store.players.get("room-1")).toHaveLength(1);
    }
  );

  it("returns 503 catalog_unavailable for pokemon joins when catalog fails", async () => {
    store.seedRoom({
      code: "ABC234",
      display: "pokemon",
      hostId: "host-1",
      hostAssignments: HOST_ASSIGNMENTS,
    });
    store.catalogError = new Error("catalog down");

    await expectPvpError(
      joinRoom(
        "guest-1",
        { code: "ABC234", assignments: GUEST_ASSIGNMENTS },
        makeDeps(store)
      ),
      503,
      "catalog_unavailable"
    );
    expect(
      store.rpcCalls.filter((call) => call.name === "join_room")
    ).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
  });

  it.each(["", "   ", "ABC23", "ABCDE1", "ABCDEO"])(
    "rejects invalid join code %j",
    async (code) => {
      await expectPvpError(
        joinRoom("guest-1", { code }, makeDeps(store)),
        400,
        "invalid_code"
      );
      expect(store.rpcCalls).toHaveLength(0);
    }
  );

  it("rejects an unknown join code", async () => {
    await expectPvpError(
      joinRoom("guest-1", { code: "ZZZZZZ" }, makeDeps(store)),
      404,
      "room_not_found"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects the host joining their own room", async () => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    await expectPvpError(
      joinRoom("host-1", { code: "ABC234" }, makeDeps(store)),
      409,
      "already_participant"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("waiting");
  });

  it("rejects a third player when the room already has a guest", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "ready",
      hostId: "host-1",
      guestId: "guest-1",
    });

    await expectPvpError(
      joinRoom("guest-2", { code: "ABC234" }, makeDeps(store)),
      409,
      "room_full"
    );
    expect(store.rpcCalls).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.status).toBe("ready");
    expect(store.players.get("room-1")).toHaveLength(2);
  });

  it("rejects a guest rejoining the same room", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "ready",
      hostId: "host-1",
      guestId: "guest-1",
    });
    await expectPvpError(
      joinRoom("guest-1", { code: "ABC234" }, makeDeps(store)),
      409,
      "already_participant"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it("rejects a waiting room with an orphan guest row", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "waiting",
      hostId: "host-1",
      guestId: "guest-1",
    });
    await expectPvpError(
      joinRoom("guest-2", { code: "ABC234" }, makeDeps(store)),
      409,
      "room_full"
    );
    expect(store.rpcCalls).toHaveLength(0);
  });

  it.each(["closed", "playing", "finished", "abandoned"] as const)(
    "rejects joining a %s room",
    async (status) => {
      store.seedRoom({
        code: "ABC234",
        status,
        hostId: "host-1",
        guestId: status === "closed" ? undefined : "guest-1",
      });
      await expectPvpError(
        joinRoom("guest-2", { code: "ABC234" }, makeDeps(store)),
        409,
        "room_not_joinable"
      );
      expect(store.rpcCalls).toHaveLength(0);
      expect(store.rooms.get("ABC234")?.status).toBe(status);
    }
  );

  it("maps join RPC race errors to typed service errors", async () => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    store.joinRpcError = new PvpStoreError("room_not_joinable");
    await expectPvpError(
      joinRoom("guest-1", { code: "ABC234" }, makeDeps(store)),
      409,
      "room_not_joinable"
    );

    store.joinRpcError = new PvpStoreError("something_else");
    await expectPvpError(
      joinRoom("guest-1", { code: "ABC234" }, makeDeps(store)),
      503,
      "service_unavailable"
    );
  });
});

describe("getRoomState service", () => {
  let store: FakePvpStore;

  beforeEach(() => {
    store = new FakePvpStore();
  });

  it("returns the state for the host participant", async () => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    const state = await getRoomState("host-1", " abc234 ", makeDeps(store));

    expect(state.room.code).toBe("ABC234");
    expect(state.you).toMatchObject({ userId: "host-1", role: "host" });
    expect(state.players).toHaveLength(1);
  });

  it("returns the state for the guest participant", async () => {
    store.seedRoom({
      code: "ABC234",
      status: "ready",
      hostId: "host-1",
      guestId: "guest-1",
      guestAssignments: null,
    });
    const state = await getRoomState("guest-1", "ABC234", makeDeps(store));
    expect(state.you).toMatchObject({ userId: "guest-1", role: "guest" });
    expect(state.players).toHaveLength(2);
  });

  it("rejects non-participants with 403 not_participant", async () => {
    store.seedRoom({ code: "ABC234", hostId: "host-1" });
    await expectPvpError(
      getRoomState("stranger", "ABC234", makeDeps(store)),
      403,
      "not_participant"
    );
  });

  it("rejects unknown and malformed codes", async () => {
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
  });
});

describe("PvP room API routes", () => {
  const requireUserMock = vi.fn();
  const createRoomMock = vi.fn();
  const inspectJoinableRoomMock = vi.fn();
  const joinRoomMock = vi.fn();

  let roomsRoute: typeof import("@/app/api/rooms/route");
  let joinInspectRoute: typeof import("@/app/api/join/[code]/route");
  let joinRoute: typeof import("@/app/api/rooms/join/route");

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

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    requireUserMock.mockResolvedValue({ ok: true, user: { id: "user-1" } });
    vi.doMock("@/server/auth/require-user", () => ({
      requireUser: requireUserMock,
    }));
    vi.doMock("@/server/pvp/rooms", () => ({
      createRoom: createRoomMock,
      inspectJoinableRoom: inspectJoinableRoomMock,
      joinRoom: joinRoomMock,
      PvpServiceError,
    }));
    roomsRoute = await import("@/app/api/rooms/route");
    joinInspectRoute = await import("@/app/api/join/[code]/route");
    joinRoute = await import("@/app/api/rooms/join/route");
  });

  afterEach(() => {
    vi.doUnmock("@/server/auth/require-user");
    vi.doUnmock("@/server/pvp/rooms");
    vi.resetModules();
  });

  function unauthorizedResult() {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "unauthorized" },
        { status: 401 }
      ),
    };
  }

  it("POST /api/rooms passes through 401 and does not call the service", async () => {
    requireUserMock.mockResolvedValueOnce(unauthorizedResult());
    const response = await roomsRoute.POST(
      jsonRequest({ display: "classic" })
    );
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
    expect(createRoomMock).not.toHaveBeenCalled();
  });

  it("POST /api/rooms creates a room and returns 201 state", async () => {
    createRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await roomsRoute.POST(
      jsonRequest({ display: "pokemon", assignments: HOST_ASSIGNMENTS })
    );

    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(createRoomMock).toHaveBeenCalledWith("user-1", {
      display: "pokemon",
      assignments: HOST_ASSIGNMENTS,
    });
  });

  it("POST /api/rooms passes missing fields through for service defaults", async () => {
    createRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await roomsRoute.POST(jsonRequest({}));

    expect(response.status).toBe(201);
    expect(createRoomMock).toHaveBeenCalledWith("user-1", {
      display: undefined,
      assignments: undefined,
    });
  });

  it.each([
    ["invalid JSON", () => invalidJsonRequest()],
    ["array body", () => jsonRequest([])],
    ["null body", () => jsonRequest(null)],
    ["string body", () => jsonRequest("classic")],
  ])("POST /api/rooms rejects %s with 400", async (_label, makeReq) => {
    const response = await roomsRoute.POST(makeReq());
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_body" });
    expect(createRoomMock).not.toHaveBeenCalled();
  });

  it.each([
    [new PvpServiceError(400, "invalid_assignments"), 400],
    [new PvpServiceError(400, "invalid_display"), 400],
    [new PvpServiceError(503, "catalog_unavailable"), 503],
    [new PvpServiceError(503, "code_generation_failed"), 503],
  ])(
    "POST /api/rooms maps service errors to status %i",
    async (error, status) => {
      createRoomMock.mockRejectedValueOnce(error);
      const response = await roomsRoute.POST(jsonRequest({}));
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("POST /api/rooms maps unexpected errors to 500 internal_error", async () => {
    createRoomMock.mockRejectedValueOnce(new Error("boom"));
    const response = await roomsRoute.POST(jsonRequest({}));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });

  it("GET /api/join/[code] passes through 401", async () => {
    requireUserMock.mockResolvedValueOnce(unauthorizedResult());
    const response = await joinInspectRoute.GET({} as Request, {
      params: Promise.resolve({ code: "ABC234" }),
    });
    expect(response.status).toBe(401);
    expect(inspectJoinableRoomMock).not.toHaveBeenCalled();
  });

  it("GET /api/join/[code] awaits params and returns the display only", async () => {
    inspectJoinableRoomMock.mockResolvedValueOnce({ display: "pokemon" });
    const response = await joinInspectRoute.GET({} as Request, {
      params: Promise.resolve({ code: "abc234" }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ display: "pokemon" });
    expect(inspectJoinableRoomMock).toHaveBeenCalledWith("user-1", "abc234");
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(404, "room_not_found"), 404],
    [new PvpServiceError(409, "room_full"), 409],
    [new PvpServiceError(409, "room_not_joinable"), 409],
    [new PvpServiceError(409, "already_participant"), 409],
  ])(
    "GET /api/join/[code] maps service errors",
    async (error, status) => {
      inspectJoinableRoomMock.mockRejectedValueOnce(error);
      const response = await joinInspectRoute.GET({} as Request, {
        params: Promise.resolve({ code: "ABC234" }),
      });
      expect(response.status).toBe(status);
      await expect(response.json()).resolves.toEqual({ error: error.code });
    }
  );

  it("GET /api/join/[code] maps unexpected errors to 500", async () => {
    inspectJoinableRoomMock.mockRejectedValueOnce(new Error("boom"));
    const response = await joinInspectRoute.GET({} as Request, {
      params: Promise.resolve({ code: "ABC234" }),
    });
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });

  it("POST /api/rooms/join passes through 401", async () => {
    requireUserMock.mockResolvedValueOnce(unauthorizedResult());
    const response = await joinRoute.POST(jsonRequest({ code: "ABC234" }));
    expect(response.status).toBe(401);
    expect(joinRoomMock).not.toHaveBeenCalled();
  });

  it("POST /api/rooms/join returns 200 state", async () => {
    joinRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await joinRoute.POST(
      jsonRequest({ code: "abc234", assignments: GUEST_ASSIGNMENTS })
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(joinRoomMock).toHaveBeenCalledWith("user-1", {
      code: "abc234",
      assignments: GUEST_ASSIGNMENTS,
    });
  });

  it("POST /api/rooms/join accepts classic bodies without assignments", async () => {
    joinRoomMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await joinRoute.POST(jsonRequest({ code: "ABC234" }));
    expect(response.status).toBe(200);
    expect(joinRoomMock).toHaveBeenCalledWith("user-1", {
      code: "ABC234",
      assignments: undefined,
    });
  });

  it.each([
    ["invalid JSON", () => invalidJsonRequest()],
    ["array body", () => jsonRequest([])],
    ["null body", () => jsonRequest(null)],
  ])("POST /api/rooms/join rejects %s with 400", async (_label, makeReq) => {
    const response = await joinRoute.POST(makeReq());
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_body" });
    expect(joinRoomMock).not.toHaveBeenCalled();
  });

  it.each([
    [new PvpServiceError(400, "invalid_code"), 400],
    [new PvpServiceError(400, "invalid_assignments"), 400],
    [new PvpServiceError(404, "room_not_found"), 404],
    [new PvpServiceError(409, "already_participant"), 409],
    [new PvpServiceError(409, "room_full"), 409],
    [new PvpServiceError(409, "room_not_joinable"), 409],
    [new PvpServiceError(503, "catalog_unavailable"), 503],
  ])("POST /api/rooms/join maps service errors", async (error, status) => {
    joinRoomMock.mockRejectedValueOnce(error);
    const response = await joinRoute.POST(jsonRequest({ code: "ABC234" }));
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ error: error.code });
  });

  it("POST /api/rooms/join maps unexpected errors to 500", async () => {
    joinRoomMock.mockRejectedValueOnce(new Error("boom"));
    const response = await joinRoute.POST(jsonRequest({ code: "ABC234" }));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "internal_error",
    });
  });
});
