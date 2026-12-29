import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Chess as ChessInstance } from "chess.js";

import type { ChessBoardProps } from "@/components/chess/ChessBoard";
import type { GameSnapshot, MoveInput } from "@/lib/chess/types";
import type { PieceAssignments, PokemonCatalog } from "@/lib/pokemon/types";

import { AiGame } from "@/components/game/AiGame";

interface MockProvider {
  chooseMove: (snapshot: GameSnapshot) => MoveInput | null;
  name?: string;
}

interface MockHookOptions {
  difficulty?: string;
  provider?: MockProvider;
}

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

const catalogMock = vi.hoisted(() => ({
  current: {
    status: "ready" as "loading" | "ready" | "error" | "empty",
    catalog: null as PokemonCatalog | null,
    error: null as string | null,
    retry: vi.fn(),
  },
}));
vi.mock("@/components/providers/PokemonCatalogProvider", () => ({
  usePokemonCatalog: () => catalogMock.current,
}));

const boardPropsLog = vi.hoisted(() => [] as ChessBoardProps[]);
vi.mock("@/components/chess/ChessBoard", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/chess/ChessBoard")>();
  return {
    ...actual,
    ChessBoard: (props: ChessBoardProps) => {
      boardPropsLog.push(props);
      return actual.ChessBoard(props);
    },
  };
});

const hookState = vi.hoisted(() => ({
  calls: [] as MockHookOptions[],
  latestSubmit: null as null | ((
    input: MoveInput
  ) => { success: boolean; snapshot: GameSnapshot }),
}));

vi.mock("@/lib/game/use-ai-game", async () => {
  const React = await import("react");
  const { Chess } = await import("chess.js");

  const algebraic = (square: [number, number]): string =>
    String.fromCharCode(97 + square[0]) + (square[1] + 1);

  const toSnapshot = (chess: ChessInstance): GameSnapshot => {
    const board = chess.board().map((row) =>
      row.map((square) => {
        if (!square) return undefined;
        return square.color === "w"
          ? square.type.toUpperCase()
          : square.type;
      })
    ) as unknown as GameSnapshot["board"];

    const turn = chess.turn() as "w" | "b";
    let status: GameSnapshot["status"] = "ongoing";
    if (chess.isCheckmate()) {
      status = "checkmate";
    } else if (chess.isStalemate()) {
      status = "stalemate";
    } else if (chess.inCheck()) {
      status = "check";
    }

    let result: GameSnapshot["result"] = undefined;
    if (chess.isCheckmate()) {
      result = turn === "w" ? "b" : "w";
    } else if (chess.isStalemate() || chess.isDraw()) {
      result = "draw";
    }

    return { board, turn, status, result };
  };

  return {
    useAiGame: (options: MockHookOptions = {}) => {
      hookState.calls.push(options);
      const chessRef = React.useRef<ChessInstance | null>(null);
      if (!chessRef.current) chessRef.current = new Chess();

      const [snapshot, setSnapshot] = React.useState<GameSnapshot>(() =>
        toSnapshot(chessRef.current as ChessInstance)
      );

      const applyAlgebraicMove = (
        chess: ChessInstance,
        move: { from: [number, number]; to: [number, number]; promotion?: string }
      ): boolean => {
        try {
          const payload: Record<string, unknown> = {
            from: algebraic(move.from),
            to: algebraic(move.to),
          };
          if (move.promotion) payload.promotion = move.promotion;
          chess.move(payload);
          return true;
        } catch {
          return false;
        }
      };

      const submitHumanMove = (input: MoveInput) => {
        const chess = chessRef.current as ChessInstance;
        if (!applyAlgebraicMove(chess, input)) {
          return { success: false, snapshot };
        }

        const provider = options.provider;
        if (
          provider?.chooseMove &&
          chess.turn() === "b" &&
          !chess.isGameOver()
        ) {
          const aiMove = provider.chooseMove(toSnapshot(chess));
          if (aiMove) applyAlgebraicMove(chess, aiMove);
        }

        const next = toSnapshot(chess);
        setSnapshot(next);
        return { success: true, snapshot: next };
      };

      hookState.latestSubmit = submitHumanMove;

      return {
        snapshot,
        submitHumanMove,
        difficulty: options.difficulty,
        setDifficulty: () => {},
      };
    },
  };
});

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

const F3: MoveInput = { from: [5, 1], to: [5, 2] };
const G4: MoveInput = { from: [6, 1], to: [6, 3] };

interface ScriptedProvider {
  name: string;
  chooseMove: (snapshot: GameSnapshot) => MoveInput | null;
}

/** Stateless deterministic Black provider: 1...e5 then 2...Qh4# (Fool's mate). */
function makeScriptedProvider(): ScriptedProvider {
  return {
    name: "scripted-test-ai",
    chooseMove: (snapshot: GameSnapshot): MoveInput | null => {
      // After 1. f3 the black pawn is still on e7 (row 1 = rank 7, file 4 = e)
      if (snapshot.board[1]?.[4] === "p") {
        return { from: [4, 6], to: [4, 4] }; // e7-e5
      }
      return { from: [3, 7], to: [7, 3] }; // d8-h4
    },
  };
}

function storeSetup(
  difficulty: string,
  display: "classic" | "pokemon",
  assignments: PieceAssignments | null
): void {
  sessionStorage.setItem(
    "aiSetup",
    JSON.stringify({ difficulty, display, assignments })
  );
}

function setCatalogReady(): void {
  catalogMock.current = {
    status: "ready",
    catalog: CATALOG,
    error: null,
    retry: vi.fn(),
  };
}

function latestBoardProps(): ChessBoardProps {
  return boardPropsLog[boardPropsLog.length - 1];
}

async function playFoolsMate(): Promise<void> {
  await act(async () => {
    hookState.latestSubmit?.(F3);
  });
  await act(async () => {
    hookState.latestSubmit?.(G4);
  });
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
  boardPropsLog.length = 0;
  hookState.calls = [];
  hookState.latestSubmit = null;
});

describe("AiGame themed Pokemon display", () => {
  it("renders Pokemon sprites with side chips and generic side markers", async () => {
    setCatalogReady();
    storeSetup("medium", "pokemon", HUMAN_ASSIGNMENTS);

    const { container } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );
    expect(
      container.querySelectorAll(".chess-board [data-side]").length
    ).toBe(32);
    expect(container.querySelectorAll(".chess-board .text-2xl").length).toBe(0);

    const whiteStripLabel = screen.getByText("White");
    const blackStripLabel = screen.getByText("Black");
    expect(whiteStripLabel.closest("div")?.querySelector("img")).toBeNull();
    expect(blackStripLabel.closest("div")?.querySelector("img")).toBeNull();

    const props = latestBoardProps();
    expect(props.display).toBe("pokemon");
    expect(props.catalog).toBe(CATALOG.pokemon);
    expect(props.pieceAssignments?.w).toEqual(HUMAN_ASSIGNMENTS);
  });

  it("assigns the AI six distinct catalog IDs disjoint from the human's six and shows no assignment controls", async () => {
    setCatalogReady();
    storeSetup("medium", "pokemon", HUMAN_ASSIGNMENTS);

    const { container } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );

    const props = latestBoardProps();
    const aiAssignments = props.pieceAssignments?.b as PieceAssignments;
    const humanIds = new Set(Object.values(HUMAN_ASSIGNMENTS));
    const aiIds = Object.values(aiAssignments);

    expect(aiIds).toHaveLength(6);
    expect(new Set(aiIds).size).toBe(6);
    for (const id of aiIds) {
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(151);
      expect(humanIds.has(id)).toBe(false);
    }

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/piece assignments/i)).toBeNull();
    expect(screen.queryByText(/select pokemon/i)).toBeNull();
  });

  it("computes the AI assignments once and keeps them stable across re-renders and turns", async () => {
    setCatalogReady();
    storeSetup("medium", "pokemon", HUMAN_ASSIGNMENTS);

    const { container, rerender } = render(<AiGame />);

    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );
    const initialAi = {
      ...(latestBoardProps().pieceAssignments?.b as PieceAssignments),
    };

    rerender(<AiGame />);
    expect(latestBoardProps().pieceAssignments?.b).toEqual(initialAi);

    await act(async () => {
      hookState.latestSubmit?.(F3);
    });
    expect(latestBoardProps().pieceAssignments?.b).toEqual(initialAi);
  });

  it("shows the result with a locked board when a themed game finishes", async () => {
    setCatalogReady();
    storeSetup("hard", "pokemon", HUMAN_ASSIGNMENTS);
    const provider = makeScriptedProvider();

    const { container } = render(<AiGame provider={provider} />);

    await waitFor(() =>
      expect(container.querySelectorAll("img").length).toBe(32)
    );

    await playFoolsMate();

    expect(
      await screen.findByText("Checkmate! You lose.")
    ).toBeInTheDocument();
    const props = latestBoardProps();
    expect(props.canMove).toBe(false);
    expect(props.display).toBe("pokemon");
    expect(container.querySelectorAll("img").length).toBe(32);
  });

  it("allows the same Pokemon to be assigned again in a new setup after a finished game (AC-26)", async () => {
    setCatalogReady();
    const provider = makeScriptedProvider();
    storeSetup("medium", "pokemon", HUMAN_ASSIGNMENTS);

    const first = render(<AiGame provider={provider} />);
    await waitFor(() =>
      expect(first.container.querySelectorAll("img").length).toBe(32)
    );
    await playFoolsMate();
    expect(
      await screen.findByText("Checkmate! You lose.")
    ).toBeInTheDocument();
    expect(first.container.querySelectorAll("img").length).toBe(32);
    first.unmount();

    storeSetup("medium", "pokemon", HUMAN_ASSIGNMENTS);
    boardPropsLog.length = 0;

    const second = render(<AiGame provider={provider} />);
    await waitFor(() =>
      expect(second.container.querySelectorAll("img").length).toBe(32)
    );

    expect(second.container.querySelector(".chess-board")).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(routerMock.replace).not.toHaveBeenCalled();

    const props = latestBoardProps();
    expect(props.pieceAssignments?.w).toEqual(HUMAN_ASSIGNMENTS);
    const humanIds = new Set(Object.values(HUMAN_ASSIGNMENTS));
    for (const id of Object.values(props.pieceAssignments?.b as PieceAssignments)) {
      expect(humanIds.has(id)).toBe(false);
    }
  });
});

describe("AiGame rule invariance (AC-5)", () => {
  it("produces identical snapshots, turns, and result in classic and Pokemon displays for the same move sequence", async () => {
    const provider = makeScriptedProvider();

    interface CapturedState {
      squares: unknown;
      canMove: unknown;
      statusText: string;
    }

    const capture = (container: HTMLElement): CapturedState => ({
      squares: latestBoardProps().squares,
      canMove: latestBoardProps().canMove,
      statusText: container.querySelector(".game-status")?.textContent ?? "",
    });

    // Classic run — catalog is deliberately unavailable to prove classic never consults it
    catalogMock.current = {
      status: "error",
      catalog: null,
      error: "Catalog down",
      retry: vi.fn(),
    };
    storeSetup("hard", "classic", null);
    boardPropsLog.length = 0;

    const classic = render(<AiGame provider={provider} />);
    await waitFor(() =>
      expect(classic.container.querySelector(".chess-board")).not.toBeNull()
    );
    expect(classic.container.querySelectorAll("img").length).toBe(0);
    expect(classic.container.querySelectorAll(".chess-board .text-2xl").length).toBe(32);

    const classicStates: CapturedState[] = [capture(classic.container)];
    await act(async () => {
      hookState.latestSubmit?.(F3);
    });
    classicStates.push(capture(classic.container));
    await act(async () => {
      hookState.latestSubmit?.(G4);
    });
    classicStates.push(capture(classic.container));
    expect(
      await screen.findByText("Checkmate! You lose.")
    ).toBeInTheDocument();
    classic.unmount();

    // Pokemon run — identical provider and move sequence
    setCatalogReady();
    storeSetup("hard", "pokemon", HUMAN_ASSIGNMENTS);
    boardPropsLog.length = 0;

    const pokemon = render(<AiGame provider={provider} />);
    await waitFor(() =>
      expect(pokemon.container.querySelectorAll("img").length).toBe(32)
    );

    const pokemonStates: CapturedState[] = [capture(pokemon.container)];
    await act(async () => {
      hookState.latestSubmit?.(F3);
    });
    pokemonStates.push(capture(pokemon.container));
    await act(async () => {
      hookState.latestSubmit?.(G4);
    });
    pokemonStates.push(capture(pokemon.container));
    expect(
      await screen.findByText("Checkmate! You lose.")
    ).toBeInTheDocument();

    expect(pokemonStates).toEqual(classicStates);
    const finalState = pokemonStates[pokemonStates.length - 1];
    expect(finalState.statusText).toContain("Checkmate! You lose.");
    expect(finalState.canMove).toBe(false);

    // useAiGame never receives display, assignment, or catalog state
    expect(hookState.calls.length).toBeGreaterThan(0);
    for (const call of hookState.calls) {
      expect(call).not.toHaveProperty("display");
      expect(call).not.toHaveProperty("assignments");
      expect(call).not.toHaveProperty("pieceAssignments");
      expect(call).not.toHaveProperty("catalog");
    }

    const callsWithConfiguredDifficulty = hookState.calls.filter(
      (call) => call.difficulty === "hard"
    );
    expect(callsWithConfiguredDifficulty.length).toBeGreaterThan(0);
    for (const call of callsWithConfiguredDifficulty) {
      expect(call.provider).toBe(provider);
    }
  });
});
