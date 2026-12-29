import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Piece } from "@/components/chess/ChessBoard";
import type { GameSnapshot } from "@/lib/chess/types";
import type { PieceAssignments, PokemonCatalog } from "@/lib/pokemon/types";

import { AiGame } from "@/components/game/AiGame";

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

const catalogMock = vi.hoisted(() => ({
  current: {
    status: "empty" as "loading" | "ready" | "error" | "empty",
    catalog: null as PokemonCatalog | null,
    error: null as string | null,
    retry: vi.fn(),
  },
}));
vi.mock("@/components/providers/PokemonCatalogProvider", () => ({
  usePokemonCatalog: () => catalogMock.current,
}));

const hookState = vi.hoisted(() => ({
  calls: [] as Array<Record<string, unknown>>,
  snapshot: null as unknown as GameSnapshot,
  submitted: [] as unknown[],
}));
vi.mock("@/lib/game/use-ai-game", () => ({
  useAiGame: (options: Record<string, unknown> = {}) => {
    hookState.calls.push(options);
    return {
      snapshot: hookState.snapshot,
      submitHumanMove: (input: unknown) => {
        hookState.submitted.push(input);
        return { success: true, snapshot: hookState.snapshot };
      },
      difficulty: options.difficulty,
      setDifficulty: () => {},
    };
  },
}));

const CATALOG: PokemonCatalog = {
  pokemon: Array.from({ length: 151 }, (_, index) => ({
    id: index + 1,
    name: `Pokemon ${index + 1}`,
    spriteUrl: `/pokemon/${index + 1}.png`,
  })),
};

const HUMAN_ASSIGNMENTS: PieceAssignments = {
  p: 1,
  n: 2,
  b: 3,
  r: 4,
  q: 5,
  k: 6,
};

function standardBoard(): Piece[][] {
  const empty = Array(8).fill(undefined);
  return [
    ["r", "n", "b", "q", "k", "b", "n", "r"],
    ["p", "p", "p", "p", "p", "p", "p", "p"],
    [...empty],
    [...empty],
    [...empty],
    [...empty],
    ["P", "P", "P", "P", "P", "P", "P", "P"],
    ["R", "N", "B", "Q", "K", "B", "N", "R"],
  ] as unknown as Piece[][];
}

function makeSnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    board: standardBoard(),
    turn: "w",
    status: "ongoing",
    result: undefined,
    ...overrides,
  };
}

function storeSetup(setup: Record<string, unknown>): void {
  sessionStorage.setItem("aiSetup", JSON.stringify(setup));
}

beforeEach(() => {
  sessionStorage.clear();
  routerMock.replace.mockReset();
  routerMock.push.mockReset();
  catalogMock.current = {
    status: "ready",
    catalog: CATALOG,
    error: null,
    retry: vi.fn(),
  };
  hookState.calls = [];
  hookState.submitted = [];
  hookState.snapshot = makeSnapshot();
});

describe("AiGame setup handoff", () => {
  it("redirects to setup and renders no board when no one-shot setup exists", async () => {
    const { container } = render(<AiGame />);

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
    expect(container.querySelector(".chess-board")).toBeNull();
  });

  it("redirects to setup when the stored difficulty is invalid", async () => {
    storeSetup({ difficulty: "impossible", display: "classic", assignments: null });

    const { container } = render(<AiGame />);

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
    expect(container.querySelector(".chess-board")).toBeNull();
    expect(sessionStorage.getItem("aiSetup")).toBeNull();
  });

  it("reads and removes the one-shot setup, passing only difficulty to useAiGame", async () => {
    storeSetup({ difficulty: "medium", display: "classic", assignments: null });

    const { container } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelector(".chess-board")).not.toBeNull()
    );
    expect(sessionStorage.getItem("aiSetup")).toBeNull();

    const lastCall = hookState.calls[hookState.calls.length - 1];
    expect(lastCall.difficulty).toBe("medium");
    expect(lastCall).not.toHaveProperty("display");
    expect(lastCall).not.toHaveProperty("assignments");
    expect(lastCall).not.toHaveProperty("pieceAssignments");
  });
});

describe("AiGame classic display", () => {
  it("renders classic glyphs without waiting for the Pokemon catalog", async () => {
    catalogMock.current = {
      status: "error",
      catalog: null,
      error: "Catalog unavailable.",
      retry: vi.fn(),
    };
    storeSetup({ difficulty: "easy", display: "classic", assignments: null });

    const { container } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelector(".chess-board")).not.toBeNull()
    );
    expect(container.querySelectorAll("img").length).toBe(0);
    expect(container.querySelectorAll(".chess-board .text-2xl").length).toBe(32);
    expect(screen.queryByText(/catalog/i)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("AiGame Pokemon catalog gating", () => {
  it("shows a loading state and starts no game while the catalog is loading", async () => {
    catalogMock.current = {
      status: "loading",
      catalog: null,
      error: null,
      retry: vi.fn(),
    };
    storeSetup({
      difficulty: "medium",
      display: "pokemon",
      assignments: HUMAN_ASSIGNMENTS,
    });

    const { container } = render(<AiGame />);

    expect(await screen.findByRole("status")).toHaveTextContent(
      /loading pokemon catalog/i
    );
    expect(container.querySelector(".chess-board")).toBeNull();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("shows a catalog error with retry before starting and starts once ready", async () => {
    const retry = vi.fn();
    catalogMock.current = {
      status: "error",
      catalog: null,
      error: "Catalog unavailable. Please try again later.",
      retry,
    };
    storeSetup({
      difficulty: "medium",
      display: "pokemon",
      assignments: HUMAN_ASSIGNMENTS,
    });

    const { container, rerender } = render(<AiGame />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Catalog unavailable. Please try again later."
    );
    expect(container.querySelector(".chess-board")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(retry).toHaveBeenCalledTimes(1);

    catalogMock.current = {
      status: "ready",
      catalog: CATALOG,
      error: null,
      retry,
    };
    rerender(<AiGame />);
    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );
  });
});

describe("AiGame Pokemon setup validation", () => {
  it.each([
    [
      "missing assignments",
      null,
      /assignments are required/i,
    ],
    [
      "a missing piece group",
      { p: 1, n: 2, b: 3, r: 4, q: 5 },
      /Missing assignment for piece group: k/i,
    ],
    [
      "duplicate Pokemon",
      { p: 1, n: 1, b: 3, r: 4, q: 5, k: 6 },
      /distinct Pokemon/i,
    ],
    [
      "an unknown catalog ID",
      { p: 999, n: 2, b: 3, r: 4, q: 5, k: 6 },
      /not found in Pokemon catalog/i,
    ],
  ])(
    "rejects a stored setup with %s and returns to setup with an error",
    async (_label, assignments, message) => {
      storeSetup({
        difficulty: "medium",
        display: "pokemon",
        assignments,
      });

      const { container } = render(<AiGame />);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(message);
      await waitFor(() =>
        expect(routerMock.replace).toHaveBeenCalledWith(
          "/?error=invalid-pokemon-assignments"
        )
      );
      expect(container.querySelector(".chess-board")).toBeNull();
    }
  );
});

describe("AiGame in-game controls", () => {
  it("renders no display or assignment controls during a Pokemon game", async () => {
    storeSetup({
      difficulty: "medium",
      display: "pokemon",
      assignments: HUMAN_ASSIGNMENTS,
    });

    const { container } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText(/piece assignments/i)).toBeNull();
    expect(screen.queryByText(/select pokemon/i)).toBeNull();
  });
});
