import type { ReactNode } from 'react';
import type { PieceRenderProps, PieceRenderer } from './types';
import { ClassicPieceRenderer } from './ClassicPieceRenderer';

/**
 * Renders a chess piece using the provided renderer or falls back to ClassicPieceRenderer.
 */
export function renderPiece(props: PieceRenderProps): ReactNode {
  try {
    const result = props.pieceRenderer?.(props);
    if (result != null) {
      return result;
    }
  } catch {
    // Fall through to classic renderer on error
  }

  return <ClassicPieceRenderer {...props} />;
}

export default renderPiece;
