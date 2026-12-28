import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { Difficulty } from "@/lib/ai/ai-provider";
import { GameSnapshot, GameStatus, MoveInput } from "@/lib/chess/types";

export function useAiGame(
  options: {
    difficulty?: Difficulty;
    provider?: {
      chooseMove: (snapshot: GameSnapshot) => MoveInput | null;
      name?: string;
    };
  } = {}
) {
  const { difficulty: optionDifficulty, provider: optionProvider } = options;
  const [snapshot, setSnapshot] = useState<GameSnapshot>({
    board: Array(8)
      .fill(null)
      .map(() => Array(8).fill(undefined) as any),
    turn: "w" as const,
    status: "ongoing" as const,
    lastMove: undefined,
    result: undefined,
  });
  const [difficulty, setDifficulty] = useState<Difficulty | undefined>(
    optionDifficulty
  );
  const [aiMoveApplied, setAiMoveApplied] = useState(false);

  // Load any persisted AI setup difficulty from sessionStorage
  useEffect(() => {
    // difficulty state managed by parent / sessionStorage; hook just tracks it
  }, [optionDifficulty]);

  // Reset AI move applied flag on snapshot changes (StrictMode guard)
  useEffect(() => {
    setAiMoveApplied(false);
  }, [snapshot]);

  // Human move submission
  const submitHumanMove = (input: MoveInput): {
    success: boolean;
    error?: "out-of-turn" | "game-over" | "illegal-move" | "promotion-required";
    snapshot: GameSnapshot;
  } => {
    // 1. Whose turn is it?
    if (snapshot.turn !== "w") {
      return {
        success: false,
        error: "out-of-turn",
        snapshot,
      };
    }

    // 2. Game over check
    if (snapshot.status !== "ongoing") {
      return {
        success: false,
        error: "game-over",
        snapshot,
      };
    }

    // 3. Apply move via chess.js
    const chess = new Chess();
    // Convert our internal format to chess.js algebraic
    // Rank: 0-7 -> 1-8 (rank 0 = rank 1 for white)
    const fromAlgebraic = String.fromCharCode(97 + input.from[0]) + (input.from[1] + 1);
    const toAlgebraic = String.fromCharCode(97 + input.to[0]) + (input.to[1] + 1);

    const result = chess.move(fromAlgebraic + toAlgebraic);
    if (!result) {
      return {
        success: false,
        error: "illegal-move",
        snapshot,
      };
    }

    // 4. Determine new status
    const turn: "w" | "b" = chess.turn(); // after move, it's the other player's turn
    const newStatus: GameStatus =
      chess.isCheckmate() ? "checkmate" :
      chess.isStalemate() ? "stalemate" :
      chess.isDrawByFiftyMoves() ? "draw-by-fifty-moves" :
      chess.isDrawByInsufficientMaterial() ? "draw-by-insufficient-material" :
      "ongoing";

    // 5. Return updated snapshot
    const snapshot: GameSnapshot = {
      board: [], // Would convert chess.js board to Piece[][]
      turn: turn,
      status: newStatus,
      lastMove: input,
      result:
        newStatus === "checkmate" ? (turn === "w" ? "b" : "w") : undefined,
    };

    return { success: true, snapshot };
  };

  // AI move automation: when it's Black's turn and game is ongoing, auto-apply exactly once
  useEffect(() => {
    // StrictMode guard: only act if aiMoveApplied is false (not already processed)
    if (aiMoveApplied) return;

    // Only auto-move when it's Black's turn and game is ongoing
    if (snapshot.turn === "b" && snapshot.status === "ongoing") {
      setAiMoveApplied(true); // Mark as processed to prevent double-invocation

      // Invoke the provider if available
      if (optionProvider?.chooseMove) {
        const move = optionProvider.chooseMove(snapshot);
        if (move) {
          // Apply the AI move
          const chess = new Chess();
          const fromAlgebraic = String.fromCharCode(97 + move.from[0]) + (move.from[1] + 1);
          const toAlgebraic = String.fromCharCode(97 + move.to[0]) + (move.to[1] + 1);
          chess.move(fromAlgebraic + toAlgebraic);

          const isCheckmate = chess.isCheckmate();
          const newStatus = isCheckmate ? "checkmate" : "ongoing";

          setSnapshot({
            board: [],
            turn: "w" as const, // After Black's move, it's White's turn
            status: newStatus,
            lastMove: move,
            result: isCheckmate ? (chess.turn() === "w" ? "b" : "w") : undefined,
          });
        }
      } else {
        // Default AI: simple legal move selection
        const chess = new Chess();
        const legalMoves = chess.moves();

        if (legalMoves && legalMoves.length > 0) {
          // Take first legal move as default
          const firstMove = legalMoves[0]; // UCI format like "e2e4"
          // Parse UCI to our format
          if (firstMove.length >= 4) {
            setSnapshot({
              board: [],
              turn: "w" as const,
              status: "ongoing",
              lastMove: { from: [firstMove.charCodeAt(0) - 97, parseInt(firstMove.charAt(1), 10) - 1], to: [firstMove.charCodeAt(2) - 97, parseInt(firstMove.charAt(3), 10) - 1] },
              result: undefined,
            });
          }
        }
      }
    }
  }, [snapshot, optionProvider, aiMoveApplied]);

  return {
    snapshot,
    submitHumanMove,
    difficulty,
    setDifficulty,
  };
}