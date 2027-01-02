import { useCallback } from 'react';
import { Piece } from '@/components/game-hud/types';
import { DisplayClock } from '@/components/game-hud/DisplayClock';
import { formatClockDisplay } from '@/components/game-hud/helpers';
import { PieceRenderer } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';

/**
 * PlayerBar – self or opponent player strip with advisory Presence badge.
 *
 * Responsibilities:
 * - Render displayName, presenceStatus badge, captured pieces list,
 *   materialAdvantage `+N` badge, clock DisplayClockProps, isTurn, isInCheck indicators.
 * - Board flip stays strictly local (orientation toggle, no server state change).
 * - Spectator mode hides mutation controls.
 * - Presence badges are advisory only – must NOT imply forfeit, pause server clocks,
 *   or start client‑side win countdowns.
 */
export function PlayerBar({
  seat,
  displayName,
  presenceStatus,
  capturedPieces,
  materialAdvantage,
  clock,
}: PlayerBarProps) {
  const [isFlipped, setIsFlipped] = useState(false);

  const handleBoardFlip = useCallback(() => {
    setIsFlipped((prev) => !prev);
    // Pure local UI preference – does not affect seats or server state.
    // Orientation defaults to viewer's seat color ('w' for spectators).
  }, []);

  // Presence badge CSS class
  const presenceClass = {
    online: 'player-bar__presence--online',
    offline: 'player-bar__presence--offline',
    unknown: 'player-bar__presence--unknown',
  }[presenceStatus] || 'player-bar__presence--unknown';

  // Material advantage sign
  const materialSign = materialAdvantage > 0 ? '+' : '';
  const materialDisplay = `${materialSign}${materialAdvantage}`;

  // Clock display from helper (pure, framework‑agnostic)
  const { label: clockLabel, isLowTime } = formatClockDisplay(
    clock.remainingMs,
    { showTenths: clock.mode === 'standard', threshold: 30_000 }
  );

  return (
    <div className={classNames('player-bar', {
      [`player-bar--${seat}`]: seat !== 'spectator',
    })}>
      <div className="player-bar__header">
        <span className="player-bar__name">{displayName || `Player ${seat}`}</span>

        <button
          className="player-bar__flip-button"
          onClick={handleBoardFlip}
          aria-label={isFlipped ? 'Unflip board' : 'Flip board'}
          disabled={seat === 'spectator'}
        >
          {isFlipped ? '♛' : '♔'}
        </button>
      </div>

      <div className={presenceClass} role="status" aria-label={presenceStatus}>
        {presenceStatus}
      </div>

      <div className="player-bar__captured">
        {/* Captured pieces list – rendered via shared pieceRenderer in the tray */}
        <span className="player-bar__captured-text">
          {capturedPieces.length} captured
        </span>
      </div>

      <div className="player-bar__material +{materialAdvantage > 0 ? materialAdvantage : -materialAdvantage}">
        {materialDisplay}
      </div>

      <DisplayClock
        remainingMs={clock.remainingMs}
        isActive={clock.isActive}
        isRunning={clock.isRunning}
        isLowTime={isLowTime}
        label={clock.label}
        mode={clock.mode}
        orientationSlot={clock.orientationSlot}
      />
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { PlayerBarProps } from '@/components/game-hud/types';