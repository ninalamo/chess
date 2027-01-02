import type { ReactNode } from 'react';

export type BoardOrientation = 'w' | 'b';

export type BoardInteractionMode = 'interactive' | 'readonly' | 'preview';

export interface PieceRenderProps {
  readonly piece: string; // e.g., 'K', 'k', 'Q', 'q', etc. (uppercase = white, lowercase = black)
  readonly square: string; // e.g., 'e4', 'd7'
  readonly isSelected: boolean;
  readonly isDragging: boolean;
  readonly showRoleBadge: boolean;
  readonly pieceRenderer?: PieceRenderer;
}

export type PieceRenderer = (props: PieceRenderProps) => ReactNode;

export type LastMoveHighlight = {
  readonly from: string;
  readonly to: string;
} | null;

export interface MoveRejectionNotice {
  readonly id: string;
  readonly message: string;
  readonly code?: string | null;
}

export interface ChessBoardProps {
  /** FEN string representing the board state */
  readonly fen: string;
  /** Board orientation (white or black perspective) */
  readonly orientation: BoardOrientation;
  /** Whether the board is interactive, readonly, or preview-only */
  readonly interactionMode?: BoardInteractionMode;
  /** Optional aria-label for the board container */
  readonly ariaLabel?: string;
  /** Callback when a move is attempted (from/to squares) */
  readonly onMoveAttempt?: (move: { from: string; to: string }) => void;
  /** Custom piece renderer (falls back to ClassicPieceRenderer if null/throws) */
  readonly pieceRenderer?: PieceRenderer;
  /** Highlighted last move from/to squares */
  readonly lastMove?: LastMoveHighlight;
  /** Server/parent rejection notice after optimistic move attempt */
  readonly rejectionNotice?: MoveRejectionNotice;
  /** Initial pending move for testing / SSR hydration (optional) */
  readonly pendingMove?: { from: string; to: string } | null;
}

export interface PromotionPickerProps {
  readonly color: 'w' | 'b';
  readonly targetSquare: string;
  readonly pieceRenderer?: PieceRenderer;
  readonly onSelect: (promotion: 'q' | 'r' | 'b' | 'n') => void;
  readonly onCancel: () => void;
}
