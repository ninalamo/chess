import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "@/lib/pvp/room-api-client";

const mocks = vi.hoisted(() => ({
  createRoom: vi.fn(),
  inspectJoinCode: vi.fn(),
  joinRoom: vi.fn(),
  push: vi.fn(),
  catalog: {
    status: "ready" as string,
    catalog: {
      pokemon: Array.from({ length: 151 }, (_, i) => ({
        id: i + 1,
        name: `Pokemon ${i + 1}`,
        spriteUrl: "",
      })),
    } as { pokemon: Array<{ id: number; name: string; spriteUrl: string }> } | null,
    error: null as string | null,
    retry: vi.fn(),
  },
}));

vi.mock("@/lib/pvp/room-api-client", () => ({
  createRoom: mocks.createRoom,
  inspectJoinCode: mocks.inspectJoinCode,
  joinRoom: mocks.joinRoom,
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/components/providers/PokemonCatalogProvider", () => ({
  usePokemonCatalog: () => mocks.catalog,
}));

import { GameSetup } from "@/components/setup/GameSetup";
import { PvpApiError } from "@/lib/pvp/room-api-client";

function makeState(code = "ABC234"): RoomState {
  return {
    room: {
      id: "room-1",
      code,
      display: "classic",
      status: "waiting",
      moves: [],
      result: null,
      createdAt: "2026-12-30T10:00:00.000Z",
      updatedAt: "2026-12-30T10:00:00.000Z",
      endedAt: null,
    },
    players: [],
    you: {
      userId: "user-1",
      role: "host",
      pieceAssignments: null,
      joinedAt: "2026-12-30T10:00:00.000Z",
      lastSeenAt: "2026-12-30T10:00:00.000Z",
    },
  };
}

async function renderPvpSetup() {
  const user = userEvent.setup();
  render(<GameSetup onStart={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Online PvP" }));
  return {
    user,
    createRegion: screen.getByRole("region", { name: "Create a PvP room" }),
    joinRegion: screen.getByRole("region", { name: "Join a PvP room" }),
  };
}

async function pickSix(
  user: ReturnType<typeof userEvent.setup>,
  region: HTMLElement,
  ids: number[],
) {
  const labels = ["Pawns", "Knights", "Bishops", "Rooks", "Queen", "King"];
  for (let i = 0; i < 6; i += 1) {
    await user.click(within(region).getByRole("button", { name: new RegExp(`^${labels[i]}`) }));
    await user.click(within(region).getByRole("button", { name: `Pokemon ${ids[i]}` }));
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.catalog.status = "ready";
  mocks.catalog.error = null;
  mocks.catalog.catalog = {
    pokemon: Array.from({ length: 151 }, (_, i) => ({
      id: i + 1,
      name: `Pokemon ${i + 1}`,
      spriteUrl: "",
    })),
  };
  mocks.createRoom.mockResolvedValue(makeState());
  mocks.inspectJoinCode.mockResolvedValue({ display: "classic" });
  mocks.joinRoom.mockResolvedValue(makeState());
});

describe("PvpCreateForm (AC-1, AC-6, AC-25)", () => {
  it("creates a classic room without catalog and navigates to the lobby", async () => {
    mocks.catalog.status = "loading";
    mocks.catalog.catalog = null;
    const { user, createRegion } = await renderPvpSetup();

    const createButton = within(createRegion).getByRole("button", { name: "Create Room" });
    expect(createButton).toBeEnabled();
    await user.click(createButton);

    expect(mocks.createRoom).toHaveBeenCalledWith({ display: "classic" });
    expect(mocks.push).toHaveBeenCalledWith("/pvp/ABC234");
  });

  it("blocks Pokemon create while assignments are incomplete", async () => {
    const { user, createRegion } = await renderPvpSetup();

    await user.click(within(createRegion).getByRole("button", { name: "Pokemon" }));

    expect(within(createRegion).getByRole("button", { name: "Create Room" })).toBeDisabled();
    expect(screen.getByText(/assign a distinct pokémon to each of the six/i)).toBeInTheDocument();
  });

  it("creates a Pokemon room with six distinct assignments picked slot-first", async () => {
    const { user, createRegion } = await renderPvpSetup();

    await user.click(within(createRegion).getByRole("button", { name: "Pokemon" }));
    await pickSix(user, createRegion, [7, 8, 9, 10, 11, 12]);

    const createButton = within(createRegion).getByRole("button", { name: "Create Room" });
    expect(createButton).toBeEnabled();
    await user.click(createButton);

    expect(mocks.createRoom).toHaveBeenCalledWith({
      display: "pokemon",
      assignments: { p: 7, n: 8, b: 9, r: 10, q: 11, k: 12 },
    });
    expect(mocks.push).toHaveBeenCalledWith("/pvp/ABC234");
  });

  it("shows API errors inline and stays on setup (no navigation)", async () => {
    mocks.createRoom.mockRejectedValueOnce(new PvpApiError(503, "service_unavailable"));
    const { user, createRegion } = await renderPvpSetup();

    await user.click(within(createRegion).getByRole("button", { name: "Create Room" }));

    expect(await within(createRegion).findByRole("alert")).toHaveTextContent(/could not create/i);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("guards against double submits while creating", async () => {
    let resolveCreate!: (state: RoomState) => void;
    mocks.createRoom.mockImplementationOnce(
      () => new Promise<RoomState>((resolve) => { resolveCreate = resolve; }),
    );
    const { user, createRegion } = await renderPvpSetup();
    const createButton = within(createRegion).getByRole("button", { name: "Create Room" });

    await user.click(createButton);
    await user.click(createButton);
    expect(mocks.createRoom).toHaveBeenCalledTimes(1);

    resolveCreate(makeState());
  });
});

describe("PvpJoinForm (AC-4, AC-7, AC-10, AC-11, AC-25)", () => {
  it("rejects an empty join code without calling inspect", async () => {
    const { user, joinRegion } = await renderPvpSetup();

    await user.click(within(joinRegion).getByRole("button", { name: "Continue" }));

    expect(await within(joinRegion).findByRole("alert")).toHaveTextContent(/enter a join code/i);
    expect(mocks.inspectJoinCode).not.toHaveBeenCalled();
  });

  it("joins a classic room with no Pokemon picker", async () => {
    const { user, joinRegion } = await renderPvpSetup();

    await user.type(within(joinRegion).getByPlaceholderText(/join code/i), " abc234 ");
    await user.click(within(joinRegion).getByRole("button", { name: "Continue" }));

    expect(mocks.inspectJoinCode).toHaveBeenCalledWith("abc234");
    expect(within(joinRegion).queryByText("Piece Assignments")).not.toBeInTheDocument();

    await user.click(await within(joinRegion).findByRole("button", { name: "Join" }));
    expect(mocks.joinRoom).toHaveBeenCalledWith({ code: "abc234" });
    expect(mocks.push).toHaveBeenCalledWith("/pvp/ABC234");
  });

  it("shows inspect errors inline, keeps the input usable, and does not join", async () => {
    mocks.inspectJoinCode.mockRejectedValueOnce(new PvpApiError(404, "room_not_found"));
    const { user, joinRegion } = await renderPvpSetup();
    const input = within(joinRegion).getByPlaceholderText(/join code/i);

    await user.type(input, "ZZZZZZ");
    await user.click(within(joinRegion).getByRole("button", { name: "Continue" }));

    expect(await within(joinRegion).findByRole("alert")).toBeInTheDocument();
    expect(input).toBeEnabled();
    expect(mocks.joinRoom).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("lets a Pokemon guest reuse the host's six Pokemon and joins with them", async () => {
    mocks.inspectJoinCode.mockResolvedValueOnce({ display: "pokemon" });
    const { user, joinRegion } = await renderPvpSetup();

    await user.type(within(joinRegion).getByPlaceholderText(/join code/i), "ABC234");
    await user.click(within(joinRegion).getByRole("button", { name: "Continue" }));

    const joinButton = await within(joinRegion).findByRole("button", { name: "Join" });
    expect(joinButton).toBeDisabled();

    await pickSix(user, joinRegion, [1, 2, 3, 4, 5, 6]);
    expect(joinButton).toBeEnabled();

    await user.click(joinButton);
    expect(mocks.joinRoom).toHaveBeenCalledWith({
      code: "ABC234",
      assignments: { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 },
    });
    expect(mocks.push).toHaveBeenCalledWith("/pvp/ABC234");
  });
});

describe("mode switching", () => {
  it("resets unsaved join input when switching away and back", async () => {
    const { user, joinRegion } = await renderPvpSetup();
    const input = within(joinRegion).getByPlaceholderText(/join code/i);

    await user.type(input, "ABC234");
    await user.click(screen.getByRole("button", { name: "Versus AI" }));
    await user.click(screen.getByRole("button", { name: "Online PvP" }));

    expect(screen.getByPlaceholderText(/join code/i)).toHaveValue("");
  });
});
