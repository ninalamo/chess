import { GameStatus } from "@/components/game/GameStatus";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { useAiGame } from "@/lib/game/use-ai-game";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

export default function AiGamePage() {
  const { code } = useParams();
  const [snapshot, submitHumanMove, difficulty, setDifficulty] = useAiGame();

  useEffect(() => {
    // Ensure aiMoveApplied flag is reset on mount
  }, []);

  if (!code) {
    // Redirect to home if no code
    // In a full implementation, use redirect from next/navigation
    return null;
  }

  // Handle human move
  const handleMove = (input: any) => {
    const { success, error, snapshot: newSnapshot } = submitHumanMove(input);
    if (success) {
      // Snapshot updated automatically by hook
    }
  };

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-900">
      <div className="max-w-2xl mx-auto p-6">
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
          onSelect={/* handle piece selection */}
          onMove={handleMove}
          canMove={snapshot.status === "ongoing"}
          isPromotion={false}
        />

        {/* AI move indicator */}
        {snapshot.turn === "b" && snapshot.status === "ongoing" && (
          <div className="mt-4 text-center text-zinc-600 dark:text-zinc-400">
            AI thinking...
          </div>
        )}
      </div>
    </div>
  );
}