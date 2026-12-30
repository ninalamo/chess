import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "@/lib/pvp/room-api-client";

type Handler = (payload: unknown) => void;

class FakeChannel {
  handlers: Array<{ event: string; filter: Record<string, unknown>; cb: Handler }> = [];
  presenceStateData: Record<string, Array<Record<string, unknown>>> = {};
  track = vi.fn(async (state: unknown) => {
    void state;
    return { error: null };
  });

  on(event: string, filter: Record<string, unknown>, cb: Handler) {
    this.handlers.push({ event, filter, cb });
    return this;
  }

  subscribe(cb?: (status: string) => void) {
    cb?.("SUBSCRIBED");
    return this;
  }

  presenceState() {
    return this.presenceStateData;
  }

  emitPresence() {
    for (const handler of this.handlers.filter((h) => h.event === "presence")) {
      handler.cb({});
    }
  }

  emitPostgres(table: string) {
    for (const handler of this.handlers.filter(
      (h) => h.event === "postgres_changes" && h.filter.table === table,
    )) {
      handler.cb({});
    }
  }
}

const mocks = vi.hoisted(() => ({
  getRoomState: vi.fn(),
  startRoom: vi.fn(),
  leaveRoom: vi.fn(),
  heartbeat: vi.fn(),
  ensureAnonymousSession: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
}));

vi.mock("@/lib/pvp/room-api-client", () => ({
  getRoomState: mocks.getRoomState,
  startRoom: mocks.startRoom,
  leaveRoom: mocks.leaveRoom,
  heartbeat: mocks.heartbeat,
  PvpApiError: class PvpApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string) {
      super(code);
      this.name = "PvpApiError";
      this.status = status;
      this.code = code;
    }
  },
}));

vi.mock("@/lib/supabase/browser", () => ({
  ensureAnonymousSession: mocks.ensureAnonymousSession,
  getBrowserSupabaseClient: () => ({
    channel: mocks.channel,
    removeChannel: mocks.removeChannel,
  }),
}));

import { usePvpRoom } from "@/lib/pvp/use-pvp-room";
import { PvpApiError } from "@/lib/pvp/room-api-client";

const NOW = "2026-12-30T10:00:00.000Z";

function makeState(status: RoomState["room"]["status"] = "ready"): RoomState {
  return {
    room: {
      id: "room-1",
      code: "ABC234",
      display: "classic",
      status,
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
      {
        userId: "user-2",
        role: "guest",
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
}

let fakeChannel: FakeChannel;

beforeEach(() => {
  vi.clearAllMocks();
  fakeChannel = new FakeChannel();
  mocks.channel.mockImplementation(() => fakeChannel);
  mocks.removeChannel.mockResolvedValue({ error: null });
  mocks.ensureAnonymousSession.mockResolvedValue({
    access_token: "token-123",
    user: { id: "user-1" },
  });
  mocks.getRoomState.mockResolvedValue(makeState());
  mocks.heartbeat.mockResolvedValue(makeState());
  mocks.leaveRoom.mockResolvedValue(makeState("closed"));
  mocks.startRoom.mockResolvedValue(makeState("playing"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("usePvpRoom", () => {
  it("loads authoritative state, derives host/start flags, and subscribes with presence tracking", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));

    await waitFor(() => expect(result.current.state).not.toBeNull());
    expect(result.current.state?.room.status).toBe("ready");
    expect(result.current.isHost).toBe(true);
    expect(result.current.canStart).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(mocks.getRoomState).toHaveBeenCalledWith("ABC234");

    expect(mocks.channel).toHaveBeenCalledWith(
      "lobby:room-1",
      expect.objectContaining({
        config: expect.objectContaining({
          presence: expect.objectContaining({ key: "user-1" }),
        }),
      }),
    );
    const tables = fakeChannel.handlers
      .filter((h) => h.event === "postgres_changes")
      .map((h) => h.filter.table);
    expect(tables).toEqual(expect.arrayContaining(["rooms", "room_players"]));
    await waitFor(() => expect(fakeChannel.track).toHaveBeenCalledWith({ user_id: "user-1" }));
  });

  it("refetches authoritative state on a Postgres change", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    mocks.getRoomState.mockResolvedValueOnce(makeState("playing"));
    act(() => fakeChannel.emitPostgres("rooms"));

    await waitFor(() => expect(result.current.state?.room.status).toBe("playing"));
    expect(result.current.canStart).toBe(false);
    expect(mocks.getRoomState).toHaveBeenCalledTimes(2);
  });

  it("heartbeats every 5s and applies the returned state", async () => {
    vi.useFakeTimers();
    mocks.heartbeat.mockResolvedValue(makeState("closed"));
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));

    await vi.waitFor(() => expect(result.current.state).not.toBeNull());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });

    expect(mocks.heartbeat).toHaveBeenCalledWith("ABC234");
    expect(result.current.state?.room.status).toBe("closed");
  });

  it("sends a keepalive self-leave on pagehide", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });

    await waitFor(() =>
      expect(mocks.leaveRoom).toHaveBeenCalledWith("ABC234", {
        target: "self",
        keepalive: true,
      }),
    );
  });

  it("never sends leave on unmount, but removes the channel", async () => {
    const { result, unmount } = renderHook(() =>
      usePvpRoom({ code: "ABC234", scope: "lobby" }),
    );
    await waitFor(() => expect(result.current.state).not.toBeNull());

    unmount();

    expect(mocks.leaveRoom).not.toHaveBeenCalled();
    expect(mocks.removeChannel).toHaveBeenCalledWith(fakeChannel);
  });

  it("calls opponent-target lobby leave when a previously observed opponent disappears", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    fakeChannel.presenceStateData = {
      "user-1": [{ user_id: "user-1" }],
      "user-2": [{ user_id: "user-2" }],
    };
    act(() => fakeChannel.emitPresence());
    fakeChannel.presenceStateData = { "user-1": [{ user_id: "user-1" }] };
    act(() => fakeChannel.emitPresence());

    await waitFor(() =>
      expect(mocks.leaveRoom).toHaveBeenCalledWith("ABC234", {
        target: "opponent",
        scope: "lobby",
      }),
    );
  });

  it("ignores presence-leave on the initial sync when no opponent was observed", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.state).not.toBeNull());

    fakeChannel.presenceStateData = { "user-1": [{ user_id: "user-1" }] };
    act(() => fakeChannel.emitPresence());
    await act(async () => {});

    expect(mocks.leaveRoom).not.toHaveBeenCalled();
  });

  it("ignores lobby presence-leave once the room is playing", async () => {
    mocks.getRoomState.mockResolvedValue(makeState("playing"));
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.state?.room.status).toBe("playing"));

    fakeChannel.presenceStateData = {
      "user-1": [{ user_id: "user-1" }],
      "user-2": [{ user_id: "user-2" }],
    };
    act(() => fakeChannel.emitPresence());
    fakeChannel.presenceStateData = { "user-1": [{ user_id: "user-1" }] };
    act(() => fakeChannel.emitPresence());
    await act(async () => {});

    expect(mocks.leaveRoom).not.toHaveBeenCalled();
  });

  it("start() calls the API and applies the returned state; no-ops when not allowed", async () => {
    const { result } = renderHook(() => usePvpRoom({ code: "ABC234", scope: "lobby" }));
    await waitFor(() => expect(result.current.canStart).toBe(true));

    await act(async () => {
      await result.current.start();
    });
    expect(mocks.startRoom).toHaveBeenCalledWith("ABC234");
    expect(result.current.state?.room.status).toBe("playing");

    await act(async () => {
      await result.current.start();
    });
    expect(mocks.startRoom).toHaveBeenCalledTimes(1);
  });

  it("surfaces load errors instead of state", async () => {
    mocks.getRoomState.mockRejectedValueOnce(new PvpApiError(404, "room_not_found"));
    const { result } = renderHook(() => usePvpRoom({ code: "ZZZZZZ", scope: "lobby" }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.state).toBeNull();
    expect(result.current.error).toContain("room_not_found");
  });
});
