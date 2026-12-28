import { ReactNode, useEffect, useState } from "react";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { GameStatus } from "@/components/game/GameStatus";
import { useAiGame } from "@/lib/game/use-ai-game";
import { useParams } from "next/navigation";

export type Difficulty = "easy" | "medium" | "hard";

export interface AiGameProps {
  code?: string;
}

export const AiGame: React.FC<AiGameProps> = ({ code }) => {
  const { snapshot, submitHumanMove, difficulty, setDifficulty } = useAiGame();
  const [gameCode, setGameCode] = useState(code || "");

  // Load code from params on mount
  useEffect(() => {
    const params = new URLSearchParams();
    // In full implementation, use useParams from next/navigation
    setGameCode(params.get("code") || "");
  }, []);

  // Handle human move
  const handleMove = (input: any) => {
    const { success, error, snapshot: newSnapshot } = submitHumanMove(input);
    if (success) {
      // Snapshot updated automatically
    }
  };

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-900">
      <div className="max-w-2xl mx-auto p-6">
        <h1 className="text-2xl font-semibold mb-4">
          {gameCode ? `Game ${gameCode}` : "AI Game"}
        </h1>

        <GameStatus
          status={snapshot.status}
          check={snapshot.status === "check"}
          winner={undefined}
          drawReason={undefined}
          viewerColor={snapshot.turn === "w" ? "w" : "b"}
          onMove={snapshot.turn}
        />

        <ChessBoard
          squares={snapshot.board}
          viewerColor={snapshot.turn === "w" ? "w" : "b"}
          onSelect={() => {}}
          onMove={() => {}}
          canMove={true}
        />
      </div>
    </div>
  );
};