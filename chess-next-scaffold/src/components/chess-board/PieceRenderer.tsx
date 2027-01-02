import type { ReactNode } from 'react';
import type { PieceRenderProps, PieceRenderer } from './types';
import { ClassicPieceRenderer } from './ClassicPieceRenderer';

type RenderPieceInput = PieceRenderProps & { readonly pieceRenderer?: PieceRenderer };

/**
 * Renders a chess piece using the provided renderer or falls back to ClassicPieceRenderer.
 * A custom renderer that returns null or throws is treated as unavailable and falls back to
 * the classic SVG piece so a square is never silently blank.
 */
export function renderPiece(props: RenderPieceInput): ReactNode {
  const { pieceRenderer, ...renderProps } = props;

  try {
    const result = pieceRenderer?.(renderProps);
    if (result != null) {
      return result;
    }
  } catch {
    // Fall through to classic renderer on error
  }

  return <ClassicPieceRenderer {...renderProps} />;
}

export default renderPiece;
