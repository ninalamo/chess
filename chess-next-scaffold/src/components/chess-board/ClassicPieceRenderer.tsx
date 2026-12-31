import type { PieceRenderProps } from './types';

/**
 * Classic SVG chess piece renderer (CBurnett-derived style).
 * Pieces occupy ~90% of the square via viewBox scaling.
 */
export function ClassicPieceRenderer({ piece, isSelected, isDragging }: PieceRenderProps) {
  const isWhite = piece === piece.toUpperCase();
  const fill = isWhite ? '#ffffff' : '#000000';
  const stroke = isWhite ? '#000000' : '#ffffff';

  const paths: Record<string, string> = {
    K: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    Q: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    B: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    R: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    N: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    P: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
  };

  return (
    <svg
      viewBox="0 0 24 24"
      style={{
        width: '90%',
        height: '90%',
        transform: isDragging ? 'scale(1.1)' : undefined,
        transition: 'transform 150ms ease-in-out',
      }}
    >
      <path d={paths[piece] || paths.P} fill={fill} stroke={stroke} strokeWidth="1" />
    </svg>
  );
}

export default ClassicPieceRenderer;
