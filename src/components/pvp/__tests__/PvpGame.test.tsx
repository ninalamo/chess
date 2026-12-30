import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PvpGame } from "@/components/pvp/PvpGame";
import { usePvpRoom } from "@/lib/pvp/use-pvp-room";
import { usePvpGame } from "@/lib/pvp/use-pvp-game";

// Mock usePvpRoom
vi.mock("@/lib/pvp/use-pvp-room", () => ({
  usePvpRoom: vi.fn(),
}));

// Mock usePvpGame
vi.mock("@/lib/pvp/use-pvp-game", () => ({
  usePvpGame: vi.fn(),
}));

describe("PvpGame", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading when no room state", async () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: true,
      error: null,
      isHost: false,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: true,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    // Should show loading state
    const loadingText = await screen.findByRole("status", {
      text: /loading/i,
    });
    expect(loadingText).toBeInTheDocument();
  });

  it("redirects host when lobby is waiting", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: { id: "room-1", code: "ABC234", display: "classic", status: "waiting", moves: [], result: null, createdAt: "2026-12-30T10:00:00.000Z", updatedAt: "2026-12-30T10:00:00.000Z", endedAt: null },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: true,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    // Host should be redirected to lobby
    const backButton = screen.getByRole("button", { name: /back to home/i });
    expect(backButton).toBeInTheDocument();
  });

  it("shows error when room not found", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: "room_not_found",
      isHost: false,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    const errorText = screen.getByRole("alert", {
      name: /could not load this game/i,
    });
    expect(errorText).toBeInTheDocument();
  });

  it("shows game result when finished", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: {
          id: "room-1",
          code: "ABC234",
          display: "classic",
          status: "finished",
          moves: [],
          result: "w",
          createdAt: "2026-12-30T10:00:00.000Z",
          updatedAt: "2026-12-30T10:00:00.000Z",
          endedAt: "2026-12-30T10:00:00.000Z",
        },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: "w",
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    const resultText = screen.getByText("White wins");
    expect(resultText).toBeInTheDocument();
  });

  it("shows abandoned notice", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: {
          id: "room-1",
          code: "ABC234",
          display: "classic",
          status: "abandoned",
          moves: [],
          result: null,
          createdAt: "2026-12-30T10:00:00.000Z",
          updatedAt: "2026-12-30T10:00:00.000Z",
          endedAt: "2026-12-30T10:00:00.000Z",
        },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    const abandonedText = screen.getByText("This game has ended.");
    expect(abandonedText).toBeInTheDocument();
  });

  it("shows closed room notice", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: {
          id: "room-1",
          code: "ABC234",
          display: "classic",
          status: "closed",
          moves: [],
          result: null,
          createdAt: "2026-12-30T10:00:00.000Z",
          updatedAt: "2026-12-30T10:00:00.000Z",
          endedAt: null,
        },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    const closedText = screen.getByText("This room is closed.");
    expect(closedText).toBeInTheDocument();
  });

  it("disables moves when game is finished", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: {
          id: "room-1",
          code: "ABC234",
          display: "classic",
          status: "finished",
          moves: [],
          result: "w",
          createdAt: "2026-12-30T10:00:00.000Z",
          updatedAt: "2026-12-30T10:00:00.000Z",
          endedAt: "2026-12-30T10:00:00.000Z",
        },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: false,
      canLeave: false,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: "w",
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    // Submit move should not be callable when game is finished
    // The component should prevent move submission
    const submitButton = screen.getByRole("button", {
      name: /make a move/i,
    });
    // When game is finished, move input should be disabled
    expect(submitButton).toBeDisabled();
  });

  it("shows player strip with generic markers", () => {
    ;(usePvpRoom as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        room: {
          id: "room-1",
          code: "ABC234",
          display: "classic",
          status: "playing",
          moves: [],
          result: null,
          createdAt: "2026-12-30T10:00:00.000Z",
          updatedAt: "2026-12-30T10:00:00.000Z",
          endedAt: null,
        },
        players: [
          { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
          { userId: "user-2", role: "guest", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
        ],
        you: { userId: "user-1", role: "host", pieceAssignments: null, joinedAt: "2026-12-30T10:00:00.000Z", lastSeenAt: "2026-12-30T10:00:00.000Z" },
      },
      loading: false,
      error: null,
      isHost: true,
      canStart: true,
      canLeave: true,
      start: vi.fn(),
      leave: vi.fn(),
      refresh: vi.fn(),
    });

    ;(usePvpGame as ReturnType<typeof vi.fn>).mockReturnValue({
      state: null,
      loading: false,
      error: null,
      turn: "w",
      result: null,
      submitMove: vi.fn(),
    });

    render(<PvpGame code="ABC234" />);

    const playerStrip = screen.getByRole("row");
    expect(playerStrip).toBeInTheDocument();
  });
});