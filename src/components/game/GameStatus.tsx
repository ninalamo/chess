import { ReactNode, useState } from "react";

export type GameStatus = "ongoing" | "check" | "checkmate" | "stalemate" | "draw-by-fifty-moves" | "draw-by-insufficient-material";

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

export const GameStatus: React.FC<GameStatusProps> = ({
  status,
  check,
  winner,
  drawReason,
  viewerColor,
  onMove,
}): ReactNode => {
  const [displayMessage, setDisplayMessage] = useState("");

  // Determine what to display based on game state
  useStateEffect(() => {
    switch (status) {
      case "checkmate":
        setDisplayMessage(
          winner === viewerColor
            ? "Checkmate! You win."
            : "Checkmate! You lose."
        );
        break;
      case "stalemate":
        setDisplayMessage("Stalemate - draw.");
        break;
      case "draw-by-fifty-moves":
        setDisplayMessage("Draw by fifty-move rule.");
        break;
      case "draw-by-insufficient-material":
        setDisplayMessage("Draw by insufficient material.");
        break;
      case "check":
        setDisplayMessage("Check!");
        break;
      default:
        setDisplayMessage("");
    }
  }, [status, check, winner, viewerColor]);

  return (
    <div className="game-status p-4 text-center">
      <h3 className="font-medium mb-2">
        {displayMessage || "Chess Game"}
      </h3>
      <p className="text-sm text-zinc-600">
        {status} {check ? "— Check" : ""}{" "}
        {winner ? `${winner.toUpperCase()} to move` : ""}
      </p>
    </div>
  );
};

// Hook for useStateEffect - this is a simplified version
// In real usage, import from react directly
function useStateEffect(effect: Function, deps: any[]) {
  React.useEffect(effect, deps);
}