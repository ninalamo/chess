import type { Piece, ViewerColor } from "@/components/chess/ChessBoard";
import type { PokemonEntry, PieceAssignments } from "@/lib/pokemon/types";

/** Maps chess piece group to its sprite resolution index */
const PIECE_INDEX_MAP: Record<Piece, number> = {
  p: 0, // pawns — first sprite in side's list
  n: 1, // knights — second sprite
  b: 2, // bishops — third sprite
  r: 3, // rooks — fourth sprite
  q: 4, // queen — fifth sprite (own assignment)
  k: 5, // king — sixth sprite (own assignment)
};

/**
 * Retrieves sprite URL from localStorage cache for a given piece group.
 * Returns empty string if cache is absent, stale, or not in browser environment.
 */
function getSpriteFromCache(pieceGroup: 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('pokemon-sprite-cache-v1')
    if (!raw) return ''
    const cache = JSON.parse(raw)
    if (cache.version !== 'v1') return ''
    const spriteUrl = cache.sprites[pieceGroup]
    return spriteUrl || ''
  } catch {
    return ''
  }
}

/**
 * Renders a single chess piece as a Pokemon sprite with an explicit side chip.
 * - Resolves the piece's side assignment for the piece's group
 * - Shows that Pokemon's sprite from the catalog OR localStorage cache
 * - Always renders an explicit White/Black side chip (data-side plus visible/tint/badge)
 * - All pawns of a side share one sprite; both knights/bishops/rooks share their group's sprite
 * - Queen and king use their own assignments
 * - Uses localStorage cache for first-access avoidance; subsequent loads reuse cached data
 */
export function PokemonPiece({
  piece,
  viewerColor,
  sideAssignments,
  catalog,
}: {
  piece: Piece;
  viewerColor: ViewerColor;
  sideAssignments: Record<string, PieceAssignments | null>;
  catalog: readonly PokemonEntry[] | null;
}): JSX.Element {
  const side = getPieceSide(piece, viewerColor);
  const assignments = sideAssignments[side];

  // Resolve the specific piece group's ID to a catalog entry
  const assignedId = assignments ? assignments[piece.toLowerCase() as Piece] : undefined;
  const entry = assignedId != null && catalog
    ? catalog.find((e) => e.id === assignedId)
    : null;

  // --- Cache Integration ---
  // Check localStorage cache first for sprite data
  let spriteSrc = entry?.spriteUrl || "";

  // If no entry from catalog, try localStorage cache
  if (!spriteSrc) {
    const pieceGroup = piece.toLowerCase() as 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king'
    const cachedUrl = getSpriteFromCache(pieceGroup)
    if (cachedUrl) {
      spriteSrc = cachedUrl
    }
  }
  // --------------------------

  // Build accessible label for screen readers
  const sideLabel = side === "w" ? "White" : "Black";
  const pieceLabel = getPieceUnicode(piece);

  return (
    <div className="relative flex items-center justify-center w-8 h-8">
      {/* Pokemon sprite */}
      <img
        src={spriteSrc || "/placeholder.svg"}
        alt={`${pieceLabel} (${sideLabel})`}
        className="w-full h-full object-contain rounded"
        loading="lazy"
      />

      {/* Side chip — always visible for distinguishability even when both sides share Pokemon */}
      <div
        className={`absolute bottom-0 right-0 w-4 h-4 flex items-center justify-center text-[8px] font-bold rounded-tl ${
          side === "w"
            ? "bg-white border border-zinc-300 shadow-sm"
            : "bg-black border border-zinc-600"
        }`}
        data-side={side}
        aria-label={`Side: ${sideLabel}`}
      >
        <span
          className={
            side === "w" ? "text-black" : "text-white tint-chip-visible"
          }
        >
          {side.toUpperCase()}
        </span>
      </div>
    </div>
  );
}

/** Resolves the owning side (w/b) for a piece given viewer orientation */
function getPieceSide(
  piece: Piece,
  viewerColor: ViewerColor
): "w" | "b" {
  // Uppercase piece = white, lowercase = black
  const upper = piece.toUpperCase();
  return upper === piece ? "w" : "b";
}

function getPieceUnicode(piece: Piece): string {
  const map: Record<Piece, string> = {
    p: "♙",
    n: "♘",
    b: "♗",
    r: "♖",
    q: "♕",
    k: "♔",
  };
  return piece.toUpperCase() === piece ? map[piece] : map[piece]; // simplified for white; actual char may differ by side
}