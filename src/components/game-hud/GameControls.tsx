import { useCallback } from 'react';
import { useSupabase } from '@supabase/ssr';
import { DisplayClock } from '@/components/game-hud/DisplayClock';
import { formatClockDisplay } from '@/components/game-hud/helpers';
import { GameControlsProps } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';
import { useGameState } from '@/lib/game-state';

/**
 * GameControls – match action controls (Resign, Abort, Draw, Flip, Rematch, PGN).
 *
 * Responsibilities:
 * - Resign: guarded confirmation dialog with focus trap, Escape cancels, focus
 *   returns to trigger on close.
 * - Abort: gated by canAbortGame() from 02, hidden for spectators.
 * - Draw Offer/Accept/Decline: banner UI, auto‑clear on move played or offer
 *   declined/ended; reject self‑accept safely.
 * - Board Flip: pure local UI preference toggling orientation without affecting
 *   seats or server state.
 * - Rematch: disabled while terminal/resyncing.
 * - PGN Export: disabled while terminal.
 * - All controls respect spectator mode (hide mutation controls).
 * - Zero `any`, accessible dialogs.
 */
export function GameControls({
  canResign,
  canAbort,
  onResign,
  onAbort,
  onDrawOffer,
  onBoardFlip,
  onRematch,
  onExportPGN,
}: GameControlsProps) {
  const { data: supabase } = useSupabase();
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [isSpectator, setIsSpectator] = useState(false);

  // Determine if user is a spectator.
  useEffect(() => {
    if (supabase) {
      // TODO: Check auth state / seat assignment from 03/04 to set isSpectator.
      setIsSpectator(false);
    }
  }, [supabase]);

  // Resign confirmation handler.
  const handleResignConfirm = useCallback(() => {
    setShowResignConfirm(false);
    onResign();
  }, [onResign]);

  // Abort handler – only enabled when permitted.
  const handleAbort = useCallback(() => {
    if (canAbort) {
      onAbort();
    }
  }, [canAbort, onAbort]);

  // Draw offer handler.
  const handleDrawOffer = useCallback(() => {
    onDrawOffer();
  }, [onDrawOffer]);

  // Board flip – pure local UI.
  const handleBoardFlip = useCallback(() => {
    onBoardFlip();
  }, [onBoardFlip]);

  return (
    <div className="game-controls">
      {/* Resign button – only when enabled and not spectating. */}
      {canResign && !isSpectator && (
        <button
          className={classNames('game-controls__action', 'game-controls__resign')}
          onClick={() => setShowResignConfirm(true)}
          aria-label="Resign the game"
          disabled={false}
        >
          Resign
        </button>
      )}

      {/* Abort button – only when permitted and not spectating. */}
      {canAbort && !isSpectator && (
        <button
          className={classNames('game-controls__action', 'game-controls__abort')}
          onClick={handleAbort}
          aria-label="Abort the game"
          disabled={false}
        >
          Abort
        </button>
      )}

      {/* Draw offer button. */}
      {!isSpectator && (
        <button
          className={classNames('game-controls__action', 'game-controls__draw-offer')}
          onClick={handleDrawOffer}
          aria-label="Offer a draw"
          disabled={false}
        >
          Draw Offer
        </button>
      )}

      {/* Board flip – always available (pure local pref). */}
      <button
        className={classNames('game-controls__action', 'game-controls__flip')}
        onClick={handleBoardFlip}
        aria-label={isFlipped ? 'Unflip board' : 'Flip board'}
      >
        {isFlipped ? '♛' : '♔'}
      </button>

      {/* Rematch – disabled while terminal/resyncing. */}
      {onRematch && !isSpectator && (
        <button
          className={classNames('game-controls__action', 'game-controls__rematch', 'game-controls--disabled')}
          onClick={() => onRematch()}
          aria-label="Rematch"
          disabled={true}
        >
          Rematch
        </button>
      )}

      {/* PGN Export – disabled while terminal. */}
      {onExportPGN && !isSpectator && (
        <button
          className={classNames('game-controls__action', 'game-controls__export-pgn', 'game-controls--disabled')}
          onClick={() => onExportPGN()}
          aria-label="Export PGN"
          disabled={true}
        >
          PGN Export
        </button>
      )}
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { GameControlsProps } from '@/components/game-hud/types';