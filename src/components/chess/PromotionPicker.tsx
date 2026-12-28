import { ReactNode, useState } from "react";

export type Piece = "p" | "n" | "b" | "r" | "q" | "k";

export type PromotionPiece = "q" | "r" | "b" | "n";

export interface PromotionProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (piece: PromotionPiece) => void;
  promotedPiece?: PromotionPiece;
}

export const PromotionPicker: React.FC<PromotionProps> = ({
  isOpen,
  onClose,
  onSelect,
  promotedPiece,
}): ReactNode => {
  if (!isOpen) return null;

  const [selected, setSelected] = useState<PromotionPiece | undefined>(undefined);

  const handleSelect = (piece: PromotionPiece) => {
    setSelected(piece);
    onSelect(piece);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center"
    >
      <div
        className="bg-white rounded-lg p-6 shadow-xl max-w-md w-full transform scale-100"
      >
        <h2 className="text-xl font-bold mb-4 text-center">
          Promote Pawn
        </h2>

        <div className="space-y-3">
          <button
            onClick={() => handleSelect("q")}
            className="w-full rounded-md border px-4 py-2 text-center"
            style={{
              backgroundColor:
                selected === "q" ? "#4a90e2" : "transparent",
              color: selected === "q" ? "#fff" : "#000",
              fontWeight: selected === "q" ? "bold" : "normal",
            }}
          >
            Queen
          </button>

          <button
            onClick={() => handleSelect("r")}
            className="w-full rounded-md border px-4 py-2 text-center"
            style={{
              backgroundColor: selected === "r" ? "#4a90e2" : "transparent",
              color: selected === "r" ? "#fff" : "#000",
              fontWeight: selected === "r" ? "bold" : "normal",
            }}
          >
            Rook
          </button>

          <button
            onClick={() => handleSelect("b")}
            className="w-full rounded-md border px-4 py-2 text-center"
            style={{
              backgroundColor: selected === "b" ? "#4a90e2" : "transparent",
              color: selected === "b" ? "#fff" : "#000",
              fontWeight: selected === "b" ? "bold" : "normal",
            }}
          >
            Bishop
          </button>

          <button
            onClick={() => handleSelect("n")}
            className="w-full rounded-md border px-4 py-2 text-center"
            style={{
              backgroundColor: selected === "n" ? "#4a90e2" : "transparent",
              color: selected === "n" ? "#fff" : "#000",
              fontWeight: selected === "n" ? "bold" : "normal",
            }}
          >
            Knight
          </button>
        </div>
      </div>
    </div>
  );
};

export default PromotionPicker;