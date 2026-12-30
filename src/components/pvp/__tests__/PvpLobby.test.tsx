import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "@/lib/pvp/room-api-client";

const mocks = vi.hoisted(() => ({
  usePvpRoom: vi.fn(),
  push: vi.fn(),
}));

// Deliberately NO useParams in this mock: if PvpLobby (or the page
// pattern it replaces) regresses to useParams(), rendering fails here.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/pvp/use-pvp-room", () => ({
  usePvpRoom: mocks.usePvpRoom,
}));

import { PvpLobby } from "@/components/pvp/PvpLobby";

const NOW = "2026-12-30T10:00:00.000Z";

function makeState(
  status: RoomState["room"]["status"],
  role: "host" | "guest" = "host",
): RoomState {
  const you = {
    userId: role === "host" ? "user-1" : "user-2",
    role,
    pieceAssignments: null,
    joinedAt: NOW,
    lastSeenAt: NOW,
  };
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
      endedAt: status === "closed" ? NOW : null,
    },
    players: [
      { ...you, userId: "user-1", role: "host" as const },
      ...(role === "guest" ? [] : []),
      ...(status === "waiting"
        ? []
        : [{ ...you, userId: "user-2", role: "guest" as const }]),
    ],
    you,
  };
}

function hookValue(overrides: Record<string, unknown> = {}) {
  return {
    state: makeState("waiting"),
    loading: false,
    error: null,
    isHost: true,
    canStart: false,
    canLeave: true,
    start: vi.fn(async () => {}),
    leave: vi.fn(async () => {}),
    refresh: vi.fn(async () => {}),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.usePvpRoom.mockReturnValue(hookValue());
});

describe("PvpLobby", () => {
  it("shows the join code and disables Start while waiting for a guest", () => {
    render(<PvpLobby code="ABC234" />);

    expect(mocks.usePvpRoom).toHaveBeenCalledWith({ code: "ABC234", scope: "lobby" });
    expect(screen.getByTestId("room-code")).toHaveTextContent("ABC234");
    expect(screen.getByRole("button", { name: "Start Game" })).toBeDisabled();
    expect(screen.getByText(/waiting for a guest/i)).toBeInTheDocument();
  });

  it("enables Start for the host once ready and calls start", async () => {
    const start = vi.fn(async () => {});
    mocks.usePvpRoom.mockReturnValue(
      hookValue({ state: makeState("ready"), canStart: true, start }),
    );
    const user = userEvent.setup();
    render(<PvpLobby code="ABC234" />);

    const startButton = screen.getByRole("button", { name: "Start Game" });
    expect(startButton).toBeEnabled();
    await user.click(startButton);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("shows waiting-for-host to the guest with no Start button", () => {
    mocks.usePvpRoom.mockReturnValue(
      hookValue({ state: makeState("ready", "guest"), isHost: false, canStart: false }),
    );
    render(<PvpLobby code="ABC234" />);

    expect(screen.queryByRole("button", { name: "Start Game" })).not.toBeInTheDocument();
    expect(screen.getByText(/waiting for the host/i)).toBeInTheDocument();
  });

  it("navigates to the game page once status is playing", () => {
    mocks.usePvpRoom.mockReturnValue(hookValue({ state: makeState("playing") }));

    render(<PvpLobby code="ABC234" />);

    expect(mocks.push).toHaveBeenCalledWith("/pvp/ABC234/game");
  });

  it("shows a closed notice with no game link or Start button", () => {
    mocks.usePvpRoom.mockReturnValue(hookValue({ state: makeState("closed") }));

    render(<PvpLobby code="ABC234" />);

    expect(screen.getByText(/room is closed/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start Game" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /game/i })).not.toBeInTheDocument();
  });

  it("shows load errors with a working Retry", async () => {
    const refresh = vi.fn(async () => {});
    mocks.usePvpRoom.mockReturnValue(
      hookValue({ state: null, error: "room_not_found", canLeave: false, refresh }),
    );
    const user = userEvent.setup();
    render(<PvpLobby code="ABC234" />);

    expect(screen.getByRole("alert")).toHaveTextContent(/not found/i);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("calls leave and returns home from the Leave button", async () => {
    const leave = vi.fn(async () => {});
    mocks.usePvpRoom.mockReturnValue(hookValue({ leave }));
    const user = userEvent.setup();
    render(<PvpLobby code="ABC234" />);

    await user.click(screen.getByRole("button", { name: "Leave room" }));

    expect(leave).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledWith("/");
  });
});
