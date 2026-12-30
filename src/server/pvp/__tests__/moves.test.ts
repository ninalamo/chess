import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PvpServiceError,
  PvpStoreError,
  type PvpLifecycleStore,
  type PvpRoom,
  type RoomPlayer,
  type RoomState,
  type RoomStatus,
} from "@/server/pvp/rooms";
import type { MoveInput } from "@/lib/chess/types";

const NOW = "2026-12-30T10:00:00.000Z";

interface SeedRoomInput {
  code?: string;
  status?: RoomStatus;
  moves?: MoveInput[];
  hostId?: string;
  guestId?: string;
}

/** Fake store mirroring append_room_move SQL semantics (integration-tested in T-01). */
class FakeMoveStore implements PvpLifecycleStore {
  rooms = new Map<string, PvpRoom>();
  players = new Map<string, RoomPlayer[]>();
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }> = [];
  appendError: Error | null = null;
  private nextId = 1;

  seedRoom(input: SeedRoomInput = {}): PvpRoom {
    const code = input.code ?? "ABC234";
    const id = `room-${this.nextId++}`;
    const room: PvpRoom = {
      id,
      code,
      display: "classic",
      status: input.status ?? "playing",
      moves: [...(input.moves ?? [])],
      result: null,
      createdAt: NOW,
      updatedAt: NOW,
      endedAt:
        input.status === "finished" || input.status === "abandoned" || input.status === "closed"
          ? NOW
          : null,
    };
    const players: RoomPlayer[] = [
      {
        userId: input.hostId ?? "host-1",
        role: "host",
        pieceAssignments: null,
        joinedAt: NOW,
        lastSeenAt: new Date().toISOString(),
      },
    ];
    if (input.guestId !== null) {
      players.push({
        userId: input.guestId ?? "guest-1",
        role: "guest",
        pieceAssignments: null,
        joinedAt: NOW,
        lastSeenAt: new Date().toISOString(),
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
    return Array.from({ length: 151 }, (_, i) => i + 1);
  }

  async rpcCreateRoom(): Promise<string> {
    throw new PvpStoreError("not_used");
  }

  async rpcJoinRoom(): Promise<string> {
    throw new PvpStoreError("not_used");
  }

  async rpcExpireStaleRoom(code: string): Promise<RoomStatus> {
    this.rpcCalls.push({ name: "expire_stale_room", args: { code } });
    const room = this.rooms.get(code);
    if (!room) throw new PvpStoreError("room_not_found");
    if (!["waiting", "ready", "playing"].includes(room.status)) return room.status;
    const cutoff = Date.now() - 20_000;
    const players = this.players.get(room.id) ?? [];
    if (players.some((p) => Date.parse(p.lastSeenAt) < cutoff)) {
      room.status = room.status === "playing" ? "abandoned" : "closed";
      room.endedAt = new Date().toISOString();
    }
    return room.status;
  }

  async rpcStartRoom(): Promise<boolean> {
    throw new PvpStoreError("not_used");
  }

  async rpcLeaveRoom(): Promise<RoomStatus> {
    throw new PvpStoreError("not_used");
  }

  async rpcHeartbeat(): Promise<RoomStatus> {
    throw new PvpStoreError("not_used");
  }

  async rpcAppendRoomMove(args: {
    roomId: string;
    userId: string;
    move: Record<string, unknown>;
    expectedCount: number;
    nextStatus: "playing" | "finished";
    result: "w" | "b" | "draw" | null;
  }): Promise<PvpRoom> {
    this.rpcCalls.push({ name: "append_room_move", args: { ...args } });
    if (this.appendError) throw this.appendError;
    const room = [...this.rooms.values()].find((r) => r.id === args.roomId);
    if (!room) throw new PvpStoreError("room_not_found");
    if (room.status !== "playing") throw new PvpStoreError("game_over");
    const players = this.players.get(room.id) ?? [];
    const actor = players.find((p) => p.userId === args.userId);
    if (!actor) throw new PvpStoreError("not_participant");
    const count = room.moves.length;
    if (args.expectedCount !== count) throw new PvpStoreError("stale_state");
    const expectedRole = count % 2 === 0 ? "host" : "guest";
    if (actor.role !== expectedRole) throw new PvpStoreError("not_your_turn");
    if (args.nextStatus === "finished" && args.result === null) {
      throw new PvpStoreError("invalid_result");
    }
    if (args.nextStatus === "playing" && args.result !== null) {
      throw new PvpStoreError("invalid_result");
    }
    room.moves = [...room.moves, args.move];
    room.status = args.nextStatus;
    if (args.nextStatus === "finished") {
      room.result = args.result;
      room.endedAt = new Date().toISOString();
    }
    return { ...room, moves: [...room.moves] };
  }

  appendCalls() {
    return this.rpcCalls.filter((c) => c.name === "append_room_move");
  }
}

function makeDeps(store: FakeMoveStore) {
  return { store };
}

async function expectError(
  action: Promise<unknown>,
  status: number,
  code: string,
): Promise<void> {
  const error = await action.then(
    () => null,
    (err: unknown) => err,
  );
  expect(error).toMatchObject({ status, code });
}

const E2E4: MoveInput = { from: [4, 1], to: [4, 3] };
const E7E5: MoveInput = { from: [4, 6], to: [4, 4] };

describe("submitRoomMove service", () => {
  let store: FakeMoveStore;
  let submitRoomMove: typeof import("@/server/pvp/moves").submitRoomMove;

  beforeEach(async () => {
    store = new FakeMoveStore();
    ({ submitRoomMove } = await import("@/server/pvp/moves"));
  });

  it("lets White (host) move first and Black (guest) second", async () => {
    store.seedRoom();
    const afterWhite = await submitRoomMove("host-1", "abc234", E2E4, makeDeps(store));
    expect(afterWhite.room.moves).toHaveLength(1);
    expect(afterWhite.room.status).toBe("playing");
    expect(store.appendCalls()).toContainEqual({
      name: "append_room_move",
      args: {
        roomId: afterWhite.room.id,
        userId: "host-1",
        move: E2E4,
        expectedCount: 0,
        nextStatus: "playing",
        result: null,
      },
    });

    const afterBlack = await submitRoomMove("guest-1", "ABC234", E7E5, makeDeps(store));
    expect(afterBlack.room.moves).toHaveLength(2);
  });

  it("out-of-turn moves are rejected before any RPC (AC-17)", async () => {
    store.seedRoom();
    await expectError(
      submitRoomMove("guest-1", "ABC234", E7E5, makeDeps(store)),
      409,
      "not_your_turn",
    );
    expect(store.appendCalls()).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.moves).toHaveLength(0);
  });

  it("rejects moving an opponent piece (AC-17)", async () => {
    store.seedRoom();
    await expectError(
      submitRoomMove("host-1", "ABC234", E7E5, makeDeps(store)),
      422,
      "illegal_move",
    );
    expect(store.appendCalls()).toHaveLength(0);
  });

  it("rejects illegal pawn jumps (AC-18)", async () => {
    store.seedRoom();
    await expectError(
      submitRoomMove("host-1", "ABC234", { from: [4, 1], to: [4, 5] }, makeDeps(store)),
      422,
      "illegal_move",
    );
    expect(store.appendCalls()).toHaveLength(0);
  });

  it("rejects moves that leave the own king in check, e.g. a pinned piece (AC-18)", async () => {
    store.seedRoom({
      moves: [
        { from: [3, 1], to: [3, 3] }, // d4
        { from: [3, 6], to: [3, 4] }, // d5
        { from: [1, 0], to: [2, 2] }, // Nc3
        { from: [4, 6], to: [4, 5] }, // e6
        { from: [4, 1], to: [4, 3] }, // e4
        { from: [5, 7], to: [1, 3] }, // Bb4 pins Nc3 against Ke1
      ],
    });
    await expectError(
      submitRoomMove("host-1", "ABC234", { from: [2, 2], to: [0, 3] }, makeDeps(store)),
      422,
      "illegal_move",
    );
    expect(store.appendCalls()).toHaveLength(0);
    expect(store.rooms.get("ABC234")?.moves).toHaveLength(6);
  });

  it("requires a promotion piece on the last rank, then promotes (AC-23)", async () => {
    // 1. a4 b5 2. axb5 a6 3. bxa6 Nc6 4. a7 Rb8 — pawn ready to promote on a8.
    const seedMoves: MoveInput[] = [
      { from: [0, 1], to: [0, 3] }, // a4
      { from: [1, 6], to: [1, 4] }, // b5
      { from: [0, 3], to: [1, 4] }, // axb5
      { from: [0, 6], to: [0, 5] }, // a6
      { from: [1, 4], to: [0, 5] }, // bxa6
      { from: [1, 7], to: [2, 5] }, // Nc6
      { from: [0, 5], to: [0, 6] }, // a7
      { from: [0, 7], to: [1, 7] }, // Rb8
    ];
    store.seedRoom({ moves: seedMoves });

    await expectError(
      submitRoomMove("host-1", "ABC234", { from: [0, 6], to: [0, 7] }, makeDeps(store)),
      422,
      "invalid_promotion",
    );
    expect(store.appendCalls()).toHaveLength(0);

    const promoted = await submitRoomMove(
      "host-1",
      "ABC234",
      { from: [0, 6], to: [0, 7], promotion: "q" },
      makeDeps(store),
    );
    expect(promoted.room.moves).toHaveLength(9);
    expect(store.appendCalls()[0]?.args).toMatchObject({
      nextStatus: "playing",
      result: null,
      expectedCount: 8,
    });
  });

  it("maps checkmate to finished with the mover as winner (AC-19)", async () => {
    store.seedRoom({
      moves: [
        { from: [5, 1], to: [5, 2] }, // f3
        { from: [4, 6], to: [4, 4] }, // e5
        { from: [6, 1], to: [6, 3] }, // g4
      ],
    });
    const state = await submitRoomMove(
      "guest-1",
      "ABC234",
      { from: [3, 7], to: [7, 3] }, // Qh4#
      makeDeps(store),
    );
    expect(state.room.status).toBe("finished");
    expect(state.room.result).toBe("b");
    expect(state.room.endedAt).not.toBeNull();
    expect(store.appendCalls()[0]?.args).toMatchObject({
      nextStatus: "finished",
      result: "b",
      expectedCount: 3,
    });
  });

  it("maps threefold repetition to a draw finish (AC-20)", async () => {
    store.seedRoom({
      moves: [
        { from: [6, 0], to: [5, 2] }, // Nf3
        { from: [6, 7], to: [5, 5] }, // Nf6
        { from: [5, 2], to: [6, 0] }, // Ng1
        { from: [5, 5], to: [6, 7] }, // Ng8
        { from: [6, 0], to: [5, 2] }, // Nf3
        { from: [6, 7], to: [5, 5] }, // Nf6
        { from: [5, 2], to: [6, 0] }, // Ng1
      ],
    });
    const state = await submitRoomMove(
      "guest-1",
      "ABC234",
      { from: [5, 5], to: [6, 7] }, // Ng8 completes the third repetition
      makeDeps(store),
    );
    expect(state.room.status).toBe("finished");
    expect(state.room.result).toBe("draw");
  });

  it("rejects a double-submit of the same move without a second append", async () => {
    store.seedRoom();
    await submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store));
    await expectError(
      submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store)),
      409,
      "not_your_turn",
    );
    expect(store.appendCalls()).toHaveLength(1);
    expect(store.rooms.get("ABC234")?.moves).toHaveLength(1);
  });

  it("maps RPC stale_state conflicts to 409", async () => {
    store.seedRoom();
    store.appendError = new PvpStoreError("stale_state");
    await expectError(
      submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store)),
      409,
      "stale_state",
    );
  });

  it("maps generic RPC failures to 503", async () => {
    store.seedRoom();
    store.appendError = new Error("database down");
    await expectError(
      submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store)),
      503,
      "service_unavailable",
    );
  });

  it("rejects non-participants (403) without calling append", async () => {
    store.seedRoom();
    await expectError(
      submitRoomMove("outsider", "ABC234", E2E4, makeDeps(store)),
      403,
      "not_participant",
    );
    expect(store.appendCalls()).toHaveLength(0);
  });

  it("rejects moves in waiting rooms as room_not_ready (AC-24)", async () => {
    store.seedRoom({ status: "waiting" });
    await expectError(
      submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store)),
      409,
      "room_not_ready",
    );
    expect(store.appendCalls()).toHaveLength(0);
  });

  it.each(["finished", "abandoned", "closed"] as const)(
    "rejects moves in a %s room as game_over (AC-24)",
    async (status) => {
      store.seedRoom({ status });
      await expectError(
        submitRoomMove("host-1", "ABC234", E2E4, makeDeps(store)),
        409,
        "game_over",
      );
      expect(store.appendCalls()).toHaveLength(0);
    },
  );

  it.each([
    ["null", null],
    ["string", "e4"],
    ["missing to", { from: [4, 1] }],
    ["negative coordinate", { from: [-1, 1], to: [4, 3] }],
    ["coordinate out of range", { from: [4, 1], to: [4, 8] }],
    ["bad promotion", { from: [4, 1], to: [4, 3], promotion: "x" }],
    ["king promotion", { from: [4, 1], to: [4, 3], promotion: "k" }],
  ])("rejects malformed move payloads: %s", async (_label, rawMove) => {
    store.seedRoom();
    await expectError(
      submitRoomMove("host-1", "ABC234", rawMove, makeDeps(store)),
      400,
      "invalid_move",
    );
    expect(store.appendCalls()).toHaveLength(0);
  });

  it("rejects malformed and unknown codes", async () => {
    store.seedRoom();
    await expectError(
      submitRoomMove("host-1", "bad", E2E4, makeDeps(store)),
      400,
      "invalid_code",
    );
    await expectError(
      submitRoomMove("host-1", "ZZZZZZ", E2E4, makeDeps(store)),
      404,
      "room_not_found",
    );
  });
});

describe("POST /api/rooms/[code]/move route", () => {
  const requireUserMock = vi.fn();
  const submitRoomMoveMock = vi.fn();
  let moveRoute: typeof import("@/app/api/rooms/[code]/move/route");
  let PvpMoveError: typeof import("@/server/pvp/moves").PvpMoveError;

  const SAMPLE_STATE: RoomState = {
    room: {
      id: "room-1",
      code: "ABC234",
      display: "classic",
      status: "playing",
      moves: [E2E4],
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

  function jsonRequest(body: unknown): Request {
    return { json: async () => body } as unknown as Request;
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

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    requireUserMock.mockResolvedValue({ ok: true, user: { id: "user-1" } });
    vi.doMock("@/server/auth/require-user", () => ({ requireUser: requireUserMock }));

    const realMoves = await vi.importActual<typeof import("@/server/pvp/moves")>(
      "@/server/pvp/moves",
    );
    PvpMoveError = realMoves.PvpMoveError;
    vi.doMock("@/server/pvp/moves", () => ({
      submitRoomMove: submitRoomMoveMock,
      PvpMoveError: realMoves.PvpMoveError,
    }));
    // Capture the top-level class identity so instanceof checks in the
    // route match the errors this test constructs after resetModules.
    vi.doMock("@/server/pvp/rooms", () => ({ PvpServiceError }));

    moveRoute = await import("@/app/api/rooms/[code]/move/route");
  });

  afterEach(() => {
    vi.doUnmock("@/server/auth/require-user");
    vi.doUnmock("@/server/pvp/moves");
    vi.doUnmock("@/server/pvp/rooms");
    vi.resetModules();
  });

  it("awaits params, passes the raw move through, and returns state", async () => {
    submitRoomMoveMock.mockResolvedValueOnce(SAMPLE_STATE);
    const response = await moveRoute.POST(jsonRequest({ move: E2E4 }), context());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(SAMPLE_STATE);
    expect(submitRoomMoveMock).toHaveBeenCalledWith("user-1", "abc234", E2E4);
  });

  it("passes through 401 without calling the service", async () => {
    requireUserMock.mockImplementation(async () => ({
      ok: false,
      response: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    }));
    const response = await moveRoute.POST(jsonRequest({ move: E2E4 }), context());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
    expect(submitRoomMoveMock).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid JSON", () => invalidJsonRequest()],
    ["array body", () => jsonRequest([])],
    ["null body", () => jsonRequest(null)],
  ])("rejects %s with invalid_body", async (_label, makeReq) => {
    const response = await moveRoute.POST(makeReq(), context());
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_body" });
    expect(submitRoomMoveMock).not.toHaveBeenCalled();
  });

  it.each([
    [() => new PvpMoveError(400, "invalid_move"), 400, "invalid_move"],
    [() => new PvpMoveError(422, "illegal_move"), 422, "illegal_move"],
    [() => new PvpMoveError(422, "invalid_promotion"), 422, "invalid_promotion"],
    [() => new PvpMoveError(409, "not_your_turn"), 409, "not_your_turn"],
    [() => new PvpMoveError(409, "stale_state"), 409, "stale_state"],
    [() => new PvpMoveError(409, "game_over"), 409, "game_over"],
    [() => new PvpServiceError(403, "not_participant"), 403, "not_participant"],
    [() => new PvpServiceError(404, "room_not_found"), 404, "room_not_found"],
  ])("maps service errors to %i %s", async (makeError, status, code) => {
    submitRoomMoveMock.mockRejectedValueOnce(makeError());
    const response = await moveRoute.POST(jsonRequest({ move: E2E4 }), context());
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ error: code });
  });

  it("maps unexpected errors to 500", async () => {
    submitRoomMoveMock.mockRejectedValueOnce(new Error("boom"));
    const response = await moveRoute.POST(jsonRequest({ move: E2E4 }), context());
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "internal_error" });
  });
});
