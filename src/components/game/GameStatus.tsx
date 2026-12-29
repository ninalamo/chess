import type { ReactNode } from "react";

export type GameStatus =
  | "ongoing"
  | "check"
  | "checkmate"
  | "stalemate"
  | "draw-by-fifty-moves"
  | "draw-by-insufficient-material";

export interface GameStatusProps {
  status: GameStatus;
  check?: boolean;
  winner?: "w" | "b";
  drawReason?:
    | "stalemate"
    | "threefold"
    | "fifty-move"
    | "insufficient-material";
  viewerColor: "w" | "b";
  onMove?: "w" | "b";
}

function getStatusMessage(
  status: GameStatus,
  winner: GameStatusProps["winner"],
  drawReason: GameStatusProps["drawReason"],
  viewerColor: GameStatusProps["viewerColor"]
): string {
  switch (status) {
    case "checkmate":
      return winner === viewerColor
        ? "Checkmate! You win."
        : "Checkmate! You lose.";
    case "stalemate":
      return "Stalemate - draw.";
    case "draw-by-fifty-moves":
      return "Draw by fifty-move rule.";
    case "draw-by-insufficient-material":
      return "Draw by insufficient material.";
    case "check":
      return "Check!";
    default:
      if (drawReason === "threefold") return "Draw by threefold repetition.";
      if (drawReason === "fifty-move") return "Draw by fifty-move rule.";
      if (drawReason === "insufficient-material") {
        return "Draw by insufficient material.";
      }
      return "";
  }
}

export const GameStatus: React.FC<GameStatusProps> = ({
  status,
  check,
  winner,
  drawReason,
  viewerColor,
  onMove,
}): ReactNode => {
  const displayMessage = getStatusMessage(status, winner, drawReason, viewerColor);

  return (
    <div className="game-status p-4 text-center">
      <h3 className="font-medium mb-2">{displayMessage || "Chess Game"}</h3>
      <p className="text-sm text-zinc-600">
        {status}
        {check ? " — Check" : ""}
        {onMove ? ` ${onMove.toUpperCase()} to move` : ""}
      </p>
    </div>
  );
};
