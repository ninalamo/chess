import { ReactNode } from "react";

export type Piece =
  | "p" | "n" | "b" | "r" | "q" | "k";

export type ViewerColor = "w" | "b";

export interface SquareProps {
  square: [number, number]; // [file, rank] 0-indexed
  piece?: Piece;
  viewerColor: ViewerColor;
  isSelected?: boolean;
  onSelect?: (square: [number, number]) => void;
  onMove?: (from: [number, number], to: [number, number]) => void;
  canMove?: boolean;
  isPromotion?: boolean;
}

export const ChessBoard: React.FC<SquareProps> = ({
  squares,
  viewerColor,
  onSelect,
  onMove,
  canMove,
  isPromotion,
}): ReactNode => {
  // Rank 8 (index 0) to rank 1 (index 7)
  // File a-h (index 0-7) to rank 1-8
  const renderSquare = (
    file: number,
    rank: number
  ): ReactNode => {
    const square: [number, number] = [file, rank];
    const piece = squares?.[rank]?.[file];

    const color = piece
      ? piece === piece.toLowerCase()
        ? "b"
        : "w"
      : null;

    // Determine if this square is light or dark
    const isLight = (file + rank) % 2 === 0;

    const handleClick = () => {
      if (!canMove) return;
      onSelect?.(square);
    };

    const handleMoveClick = () => {
      if (!canMove || !onMove) return;
      onMove(file, rank);
    };

    return (
      <div
        key={square[0] + "-" + square[1]}
        className="w-8 h-8 flex items-center justify-center select-none"
        style={{
          width: "1/8",
          border: isLight ? "2px solid #e0e0e0" : "2px solid #a0a0a0",
          backgroundColor: isLight ? "#f0f0f0" : "#d0d0d0",
        }}
        onClick={handleClick}
      >
        {piece && (
          <span
            className="text-2xl"
            style={{
              color: color === "w" ? "#000" : "#fff",
            }}
          >
            {piece}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="chess-board">
      {Array.from({ length: 8 }, (_, rank) => (
        <div key={rank} className="rank">
          {Array.from({ length: 8 }, (_, file) => renderSquare(file, rank))}
        </div>
      ))}
      {Array.from({ length: 8 }, (_, file) => (
        <div key={file} className="file">
          {String.fromCharCode(97 + file)}
        </div>
      ))}
    </div>
  );
};

export default ChessBoard;