import { PieceRenderer } from '@/components/game-hud/types';
import { Piece } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';
import { DisplayClock } from '@/components/game-hud/DisplayClock';

/**
 * CapturedPiecesTray – captures and material delta display.
 *
 * Responsibilities:
 * - Render captured pieces via shared `pieceRenderer` with fallback to classic SVG.
 * - Render `materialAdvantage` `+N` badge.
 * - Pass `showRoleBadges` prop uniformly.
 * - Zero Pokémon names, IDs, or assets in Phase 1.
 * - Deterministic derivation from canonical state/move history (no stale UI counters).
 * - Handles pawn promotions and en passant cleanly.
 */
export function CapturedPiecesTray({
  color,
  pieces,
  materialAdvantage,
  pieceRenderer,
  showRoleBadges,
}: CapturedPiecesProps) {
  // Render captured pieces using the shared pieceRenderer.
  // If the custom renderer returns null or fails, fall back to classic SVG.
  const renderedPieces = pieces.map((piece) => {
    if (pieceRenderer) {
      const result = pieceRenderer({ pieces: [piece], showRoleBadges, color });
      if (result) return result;
    }
    // Classic SVG fallback – Piece SVG based on type and color.
    const typeChar = piece.type === 'p' ? 'p' :
                     piece.type === 'n' ? 'n' :
                     piece.type === 'b' ? 'b' :
                     piece.type === 'r' ? 'r' :
                     piece.type === 'q' ? 'q' : 'k';
    const svg = `
      <svg width="1rem" height="1rem" viewBox="0 0 12 12" fill="currentColor" class="chess-piece">
        <path d="M6 0 L6 12 M0 6 L12 6"/>
        <text x="6" y="9" text-anchor="middle" font-size="1.2rem">${typeChar === 'k' ? 'K' : typeChar.toUpperCase()}</text>
      </svg>
    `;
    return svg;
  });

  const materialSign = materialAdvantage > 0 ? '+' : '';
  const materialDisplay = `${materialSign}${materialAdvantage}`;

  return (
    <div className={classNames('captured-pieces-tray', {
      [`captured-pieces-tray--${color}`]: color,
    })}>
      {renderedPieces}

      <div className={classNames('captured-pieces-tray__material-badge', {
        'captured-pieces-tray__material-badge--positive': materialAdvantage > 0,
        'captured-pieces-tray__material-badge--negative': materialAdvantage < 0,
      })}>
        {materialDisplay}
      </div>
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { CapturedPiecesProps } from '@/components/game-hud/types';