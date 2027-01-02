import { useCallback } from 'react';
import { UnifiedTerminationReason } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';
import { useSupabase } from '@supabase/ssr';
import { GameOverBannerProps } from '@/components/game-hud/types';

/**
 * GameOverBanner – terminal game result display.
 *
 * Responsibilities:
 * - Render tailored headline and explanation for every `UnifiedTerminationReason`
 *   (`checkmate`, `stalemate`, `insufficient_material`, `threefold_repetition`,
 *   `fifty_move_rule`, `timeout`, `resignation`, `draw_agreement`, `aborted`,
 *   `abandonment`).
 * - `aborted` is visually distinct from win/loss/draw (`.--aborted` variant).
 * - Include `Return to Lobby` + `New Game` (Rematch & PGN export deferred until `04`).
 * - Navigation back to `/`.
 * - All termination reasons render clearly with non‑color‑only cues where appropriate.
 */
export function GameOverBanner({
  reason,
  onRematch,
  onExportPGN,
  onReturnToLobby,
}: GameOverBannerProps) {
  // Map termination reasons to human‑readable headlines and explanations.
  const terminationData: Record<UnifiedTerminationReason, { headline: string; explanation: string }> = {
    checkmate: {
      headline: 'Checkmate',
      explanation: 'The king is in check and cannot escape. Game over.',
    },
    stalemate: {
      headline: 'Stalemate',
      explanation: 'The player to move has no legal move and is not in check. Draw.',
    },
    insufficient_material: {
      headline: 'Insufficient material',
      explanation: 'Neither side has enough material to checkmate. Draw.',
    },
    threefold_repetition: {
      headline: 'Threefold repetition',
      explanation: 'The same position has occurred three times. Draw.',
    },
    'fifty_move_rule': {
      headline: 'Fifty‑move rule',
      explanation: 'No capture or pawn move has been made in the last 50 moves. Draw.',
    },
    timeout: {
      headline: 'Timeout',
      explanation: 'A player\'s time has expired. Game over.',
    },
    resignation: {
      headline: 'Resignation',
      explanation: 'A player has resigned. Game over.',
    },
    draw_agreement: {
      headline: 'Draw agreement',
      explanation: 'Both players have agreed to a draw. Draw.',
    },
    aborted: {
      headline: 'Aborted',
      explanation: 'The game was aborted before a natural conclusion.',
      // Visually distinct – handled via `.--aborted` variant in CSS.
    },
    abandonment: {
      headline: 'Abandonment',
      explanation: 'The game was abandoned by one or more players.',
    },
  };

  const data = terminationData[reason];
  const isAborted = reason === 'aborted';

  const handleRematch = useCallback(() => {
    onRematch?.();
  }, [onRematch]);

  const handleExportPGN = useCallback(() => {
    onExportPGN?.();
  }, [onExportPGN]);

  const handleReturnToLobby = useCallback(() => {
    onReturnToLobby?.();
  }, [onReturnToLobby]);

  return (
    <div
      className={classNames('game-over-banner', {
        ['game-over-banner--aborted']: isAborted,
      })}
      role="dialog"
      aria-modal={true}
      aria-label="Game over"
    >
      <div className="game-over-banner__header">{data?.headline}</div>

      <div className="game-over-banner__reason">{data?.explanation}</div>

      <div className="game-over-banner__actions">
        <button
          className={classNames('game-over-banner__button', 'game-over-banner__button--rematch')}
          onClick={handleRematch}
          aria-label="Rematch"
          disabled={!onRematch}
        >
          New Game
        </button>
        <button
          className={classNames('game-over-banner__button', 'game-over-banner__button--export-pgn')}
          onClick={handleExportPGN}
          aria-label="Export PGN"
          disabled={!onExportPGN}
        >
          PGN Export
        </button>
        <button
          className={classNames('game-over-banner__button', 'game-over-banner__button--return-lobby')}
          onClick={handleReturnToLobby}
          aria-label="Return to lobby"
        >
          Return to Lobby
        </button>
      </div>
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { GameOverBannerProps } from '@/components/game-hud/types';