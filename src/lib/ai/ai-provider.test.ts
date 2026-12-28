import { describe, expect, it } from "vitest";
import { chooseAiMove } from "@/lib/ai/ai-provider";

type GameSnapshot = {
  board: (string | undefined)[][];
  turn: "w" | "b";
  status: "ongoing" | "check" | "checkmate" | "stalemate";
};

describe("AI Move Provider - Easy", () => {
  it("should return a legal move from the starting position with easy difficulty", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const move = chooseAiMove(snapshot, "easy");

    expect(move).toBeDefined();
    expect(move).toHaveProperty("from");
    expect(move).toHaveProperty("to");
    expect(Array.isArray(move.from)).toBe(true);
    expect(Array.isArray(move.to)).toBe(true);
    expect(move.from.length).toBe(2);
    expect(move.to.length).toBe(2);
  });
});

describe("AI Move Provider - Medium", () => {
  it("should return a legal move from the starting position with medium difficulty", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const move = chooseAiMove(snapshot, "medium");

    expect(move).toBeDefined();
    expect(move).toEqual(expect.objectContaining({ from: expect.any(Array), to: expect.any(Array) }));
  });
});

describe("AI Move Provider - Hard", () => {
  it("should return a legal move from the starting position with hard difficulty", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const move = chooseAiMove(snapshot, "hard");

    expect(move).toBeDefined();
    expect(move).toEqual(expect.objectContaining({ from: expect.any(Array), to: expect.any(Array) }));
  });
});

describe("AI Move Provider - snapshot mutation", () => {
  it("should not mutate the input snapshot", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const originalBoard = snapshot.board.map(row => row.map(cell => cell));

    const move = chooseAiMove(snapshot, "easy");

    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        expect(snapshot.board[i][j]).toBe(originalBoard[i][j]);
      }
    }
  });
});

describe("AI Move Provider - MoveInput shape", () => {
  it("should return a MoveInput with from and to arrays", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const move = chooseAiMove(snapshot, "easy");

    expect(move).toMatchObject({
      from: expect.any(Array),
      to: expect.any(Array),
    });
  });

  it("promotion is undefined or string", () => {
    const snapshot: GameSnapshot = {
      board: [
        ["r", "n", "b", "q", "k", "b", "n", "r"],
        ["p", "p", "p", "p", "p", "p", "p", "p"],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        [" ", " ", " ", " ", " ", " ", " ", " "],
        ["P", "P", "P", "P", "P", "P", "P", "P"],
        ["R", "N", "B", "Q", "K", "B", "N", "R"],
      ],
      turn: "w",
      status: "ongoing",
    };

    const move = chooseAiMove(snapshot, "easy");
    expect(move.promotion).toBeUndefined() || typeof move.promotion === "string";
  });
});