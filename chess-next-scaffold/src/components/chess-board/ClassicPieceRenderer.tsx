import type { PieceRenderProps } from './types';

/**
 * Classic SVG chess piece renderer (CBurnett-derived style).
 * Pieces occupy ~90% of the square via viewBox scaling.
 * Uses CSS custom properties for fill/stroke so SCSS tokens drive colors.
 */
export function ClassicPieceRenderer({ piece, isSelected, isDragging }: PieceRenderProps) {
  const isWhite = piece === piece.toUpperCase();

  // Distinct SVG paths per piece type (24x24 viewBox)
  const paths: Record<string, string> = {
    K: 'M12 2L14 6H18L15 10L17 16H7L9 10L6 6H10L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    Q: 'M7 4L9 2H15L17 4L19 6L17 8L15 6V10L17 12V16L19 18V20H5V18L7 16V12L9 10V6L7 8L5 6L7 4ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    B: 'M12 2L15 6L13 8L15 10L13 12V16L17 20H7L11 16V12L9 10L11 8L9 6L12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    R: 'M6 2H18V4H17V8H18V10H6V8H7V4H6V2ZM7 10H17L18 20H6L7 10ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    N: 'M7 2L14 2L18 6L16 10L14 12V16H18V20H6V18L8 16V12L6 10L4 8L7 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
    P: 'M12 2C10.34 2 9 3.34 9 5C9 6.22 9.67 7.28 10.61 7.94C9.44 8.78 8.5 10.17 8.5 11.75C8.5 13.57 9.93 15 11.75 15H12.25C14.07 15 15.5 13.57 15.5 11.75C15.5 10.17 14.56 8.78 13.39 7.94C14.33 7.28 15 6.22 15 5C15 3.34 13.66 2 12 2ZM12 18C13.1 18 14 18.9 14 20C14 21.1 13.1 22 12 22C10.9 22 10 21.1 10 20C10 18.9 10.9 18 12 18Z',
  };

  const pieceKey = piece.toUpperCase();
  const fill = isWhite ? 'var(--chess-piece-fill, #ffffff)' : 'var(--chess-piece-fill, #000000)';
  const stroke = isWhite ? 'var(--chess-piece-stroke, #000000)' : 'var(--chess-piece-stroke, #ffffff)';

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
      <path d={paths[pieceKey] || paths.P} fill={fill} stroke={stroke} strokeWidth="1" />
    </svg>
  );
}

export default ClassicPieceRenderer;
