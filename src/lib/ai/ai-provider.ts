import { Chess } from "chess.js";

export type Difficulty = "easy" | "medium" | "hard";

 /** Choose an AI move based on difficulty level */
export function chooseAiMove(
  snapshot: {
    board: (string | undefined)[][];
    turn: "w" | "b";
    status: "ongoing" | "check" | "checkmate" | "stalemate";
  },
  difficulty: Difficulty,
  rng?: () => number
): { from: [number, number]; to: [number, number]; promotion?: string } {
  // Build a chess.js game from the snapshot
  const game = new Chess();

  // Piece type mapping for snapshot board
  const pieceMap: Record<string, string> = {
    p: "p", n: "n", b: "b", r: "r", q: "q", k: "k",
    P: "P", N: "N", B: "B", R: "R", Q: "Q", K: "K"
  };

  // Set up pieces from snapshot on a fresh board
  // Rank 8 (index 0) to rank 1 (index 7)
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = snapshot.board[r][f];
      if (piece && pieceMap[piece]) {
        const color = piece === piece.toLowerCase() ? "b" : "w";
        const type = piece.toLowerCase();
        // Algebraic square: file a-h (f=0..7), rank 8-1
        const algebraicSquare = String.fromCharCode(97 + f) + (8 - r);
        game.put({ type, color, square: algebraicSquare });
      }
    }
  }

  // Get legal moves - chess.js returns UCI format like 'e2e4'
  const legalMoves: string[] = game.moves();

  // If no legal moves (game over), return a default move
  if (!legalMoves || legalMoves.length === 0) {
    return { from: [4, 4], to: [4, 5], promotion: undefined };
  }

  let selectedMove: string;

  // Choose move based on difficulty
  if (difficulty === "easy") {
    // Easy: pick a random legal move
    const randomIndex =
      rng ? Math.floor(rng() * legalMoves.length) : Math.floor(Math.random() * legalMoves.length);
    selectedMove = legalMoves[randomIndex];
  } else if (difficulty === "medium") {
    // Medium: prefer captures (moves with 'x'), then random
    const captureMoves = legalMoves.filter(
      (move: string) => move.includes("x")
    );
    if (captureMoves.length > 0) {
      const randomIndex =
        rng ? Math.floor(rng() * captureMoves.length) : Math.floor(Math.random() * captureMoves.length);
      selectedMove = captureMoves[randomIndex];
    } else {
      const randomIndex =
        rng ? Math.floor(rng() * legalMoves.length) : Math.floor(Math.random() * legalMoves.length);
      selectedMove = legalMoves[randomIndex];
    }
  } else {
    // Hard: depth-1 minimax with simple piece-square table evaluation
    let bestMove = legalMoves[0];
    let bestScore = -Infinity;

    // Simple piece-square table (PST) - rank 0 = rank 8, rank 7 = rank 1
    const pst: Record<string, number[]> = {
      p: [0, 0, 0, 0, 0, 0, 0, 0,
        50, 50, 50, 50, 50, 50, 50, 50,
        10, 10, 20, 30, 30, 20, 10, 10,
        0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0,
        -10, -10, 0, 0, 0, 0, -10, -10,
        -20, -20, -10, -10, -10, -10, -20, -20,
        0, 0, 0, 0, 0, 0, 0, 0],
      n: [-50, -40, -30, -30, -30, -30, -40, -50,
        -40, -20, 0, 0, 0, 0, -20, -40,
        -30, 0, 10, 15, 15, 10, 0, -30,
        -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30,
        -30, 0, 10, 15, 15, 10, 0, -30,
        -40, -20, 0, 5, 5, 0, -20, -40,
        -50, -40, -30, -30, -30, -30, -40, -50],
      b: [-20, -10, 0, 0, 0, 0, 10, 20,
        -10, 0, 0, 5, 5, 0, 0, -10,
        0, 0, 10, 15, 15, 10, 0, 0,
        5, 5, 15, 20, 20, 15, 5, 5,
        0, 0, 15, 20, 20, 15, 0, 0,
        10, 10, 15, 20, 20, 15, 10, 10,
        20, 20, 15, 10, 10, 15, 20, 20,
        20, 30, 20, 10, 10, 20, 30, 20],
      r: [0, 0, 0, 5, 5, 0, 0, 0,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5,
        0, 0, 0, 0, 0, 0, 0, 0],
      q: [-20, -10, 0, 0, 0, 0, -10, -20,
        -10, 0, 0, 0, 0, 0, 0, -10,
        0, 0, 0, 0, 0, 0, 0, 0,
        5, 5, 5, 5, 5, 5, 5, 5],
      k: [-30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30,
        -20, -30, -30, -40, -40, -30, -30, -20,
        -10, -20, -20, -20, -20, -20, -20, -10,
        20, 0, 0, 0, 0, 0, 0, 20,
        20, 0, 0, 0, 0, 0, 0, 20,
        30, 40, 40, 50, 50, 40, 40, 30]
    };

    // Convert square (algebraic like 'e4') to PST index (0-63)
    // PST is stored as 64 entries: rank 8 (index 0) to rank 1 (index 63)
    // algebraic 'e4': file e=4, rank 4 -> index (8-4)*8 + 4 = 32+4 = 36
    function squareToPstIndex(alg: string): number {
      const file = alg.charCodeAt(0) - 97; // a=0, b=1, ..., h=7
      const rank = 8 - parseInt(alg.charAt(1), 10); // rank 1 -> 7, rank 8 -> 0
      return rank * 8 + file;
    }

    // Evaluate board state from the perspective of the side to move
    function evaluatePosition(g: Chess): number {
      let score = 0;

      // Material count
      for (const pieceType of ["p", "n", "b", "r", "q"] as const) {
        const whitePieces = g.pieces(pieceType);
        const blackPieces = g.pieces(pieceType as "p" | "n" | "b" | "r" | "q");
        // Simple count difference
        score += pieceValues[pieceType] * (whitePieces.length - blackPieces.length);
      }

      // Piece-square table scores
      const squares = g.squares();
      for (const square of squares) {
        const piece = g.get(square as any);
        if (!piece) continue;
        const pieceType = piece.type as keyof Record<string, number[]>;
        const colorFactor = piece.color === "w" ? 1 : -1;
        score += colorFactor * pst[pieceType][squareToPstIndex(square)];
      }

      return score;
    }

    const pieceValues: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

    // Try each legal move and score the resulting position
    for (const move of legalMoves) {
      const newGame = new Chess(game.fen());
      try {
        newGame.move(move);
        const score = evaluatePosition(newGame);
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
      } catch {
        // Invalid move, skip
      }
    }

    selectedMove = bestMove || legalMoves[Math.floor(Math.random() * legalMoves.length)];
  }

  // Convert UCI move (e.g., "e2e4") to [from, to] format
  // UCI: fromSquare + toSquare = 4 characters
  if (!selectedMove || selectedMove.length < 4) {
    // Fallback to first legal move
    selectedMove = legalMoves[0] || "e2e4";
  }

  const fromSquare = selectedMove.substring(0, 2);
  const toSquare = selectedMove.substring(2, 4);

  // Convert algebraic square to [file, rank] 0-indexed
  // Our board: row 0 = rank 8, row 7 = rank 1
  function algebraicToCoords(alg: string): [number, number] {
    const file = alg.charCodeAt(0) - 97; // a=0, b=1, ..., h=7
    // rank: '1' -> index 7 (bottom), '8' -> index 0 (top)
    // So: index = 8 - parseInt(rank, 10)
    const rankIdx = 8 - parseInt(alg.charAt(1), 10);
    return [file, rankIdx];
  }

  const [fromFile, fromRank] = algebraicToCoords(fromSquare);
  const [toFile, toRank] = algebraicToCoords(toSquare);

  // Check for promotion
  // Pawn reaching last rank: white on rank 8 (index 0), black on rank 1 (index 7)
  let promotion: string | undefined;
  const movingPiece = snapshot.board[7 - parseInt(fromSquare.charAt(1), 10)]?.[fromFile];
  const isPawn = movingPiece && movingPiece.toLowerCase() === "p";
  const whiteReachingRank8 = snapshot.turn === "w" && parseInt(fromSquare.charAt(1), 10) === 2;
  const blackReachingRank1 = snapshot.turn === "b" && parseInt(fromSquare.charAt(1), 10) === 7;

  if ((whiteReachingRank8 || blackReachingRank1) && isPawn) {
    promotion = "q"; // Promote to Queen
  }

  return { from: [fromFile, fromRank], to: [toFile, toRank], promotion };
}