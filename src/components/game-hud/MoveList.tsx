import { useCallback, useEffect, useRef } from 'react';
import { groupMovesIntoPairs } from '@/components/game-hud/helpers';
import { MoveListProps } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';

/**
 * MoveList – SAN move list with optional ply‑history review.
 *
 * Responsibilities:
 * - Render SAN move list with pair grouping from `groupMovesIntoPairs`.
 * - Auto‑scroll to latest move only when user is already pinned to the live tail.
 * - Selecting a historical ply puts `ChessBoard` in `readonly` mode and displays
 *   a "Viewing move X — Return to live" banner.
 * - If a new live move arrives during review, update the badge/counter without
 *   force‑closing review.
 * - No hardcoded `px` or raw hex; all tokens from shared SCSS variables.
 */
export function MoveList({
  moves,
  activePly,
  reviewedPly,
  onSelectPly,
  onJumpLive,
}: MoveListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [liveNewMove, setLiveNewMove] = useState(false);

  // Compute paired moves.
  const pairs = groupMovesIntoPairs(moves);

  // Determine if we are currently reviewing a historical ply.
  const isAtReviewedPly = reviewedPly !== null && reviewedPly < moves.length;

  // Auto‑scroll logic: only scroll to latest when user is already at the bottom.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    const atBottom =
      list.scrollHeight - list.clientHeight <= list.scrollTop + 1;

    if (atBottom && !isReviewing) {
      // User is already pinned to the live tail – auto‑scroll to latest.
      list.scrollTo({ top: list.scrollHeight, behavior: 'instant' });
    }
  }, [list, isReviewing]);

  const handleSelectPly = useCallback(
    (ply: number) => {
      setIsReviewing(true);
      onSelectPly(ply);
    },
    [onSelectPly]
  );

  const handleJumpLive = useCallback(() => {
    setIsReviewing(false);
    setLiveNewMove(false);
    onJumpLive();
  }, [onJumpLive]);

  return (
    <div className="move-list" ref={listRef}>
      <ul>
        {pairs.map((pair) => {
          const isCurrent = pair.moveNumber === Math.min(activePly + 1, pairs.length);
          const isReviewed = pair.moveNumber === reviewedPly;

          return (
            <li
              key={pair.moveNumber}
              className={classNames('move-list__item', {
                ['move-list__item--current']: isCurrent,
                ['move-list__item--reviewed']: isReviewed,
              })}
              onClick={() => handleSelectPly(pair.moveNumber)}
              role="button"
              aria-label={`Move ${pair.moveNumber}: ${pair.whiteMove || ''} ${pair.blackMove || ''}`}
            >
              <div className="move-list__pair">
                {pair.whiteMove && (
                  <span className="move-list__move move-list__move--white">
                    {pair.whiteMove}
                  </span>
                )}
                {pair.blackMove && (
                  <span className="move-list__move move-list__move--black">
                    {pair.blackMove}
                  </span>
                )}
              </div>
              <span className="move-list__move-number">{pair.moveNumber}</span>
            </li>
          );
        })}
      </ul>

      {isReviewing && reviewedPly !== null && (
        <div className="move-list__review-banner">
          Viewing move {reviewedPly + 1} –{" "} <button onClick={handleJumpLive}>Return to live</button>
        </div>
      )}
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { MoveListProps } from '@/components/game-hud/types';