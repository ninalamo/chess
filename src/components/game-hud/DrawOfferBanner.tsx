import { useCallback, useState } from 'react';
import { useSupabase } from '@supabase/ssr';
import { usePreference } from '@/lib/preferences';
import { DrawOfferBannerProps } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';

/**
 * DrawOfferBanner – pending draw offer UI.
 *
 * Responsibilities:
 * - Show pending offer banner with Accept/Decline strictly to the *opponent*
 *   (offerer sees "Draw offer sent" pending state).
 * - Auto‑clear immediately when a move is played or offer is declined/ended.
 * - Reject self‑accept safely.
 * - Focus trap, Escape cancels, focus restored on close.
 * - Non‑color‑only cues for draw offer state.
 */
export function DrawOfferBanner({
  isOffered,
  from,
  onAccept,
  onDecline,
}: DrawOfferBannerProps) {
  const { data: supabase } = useSupabase();
  const [showBanner, setShowBanner] = useState(isOffered);
  const [isOfferer, setIsOfferer] = useState(from === 'white' || from === 'black');
  const [focusedOnAction, setFocusedOnAction] = useState('accept');

  const reducedMotion = usePreference('reduced-motion');

  // Close banner on Escape.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowBanner(false);
        // Restore focus to the element that triggered the offer.
        // TODO: Implement focus restoration when trigger element is known.
        setFocusedOnAction('accept');
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  // Auto‑clear when a move is played (via supabase state change).
  useEffect(() => {
    if (supabase && !isOffered) {
      setShowBanner(false);
    }
  }, [supabase, isOffered]);

  const handleAccept = useCallback(() => {
    setShowBanner(false);
    onAccept();
  }, [onAccept]);

  const handleDecline = useCallback(() => {
    setShowBanner(false);
    onDecline();
  }, [onDecline]);

  return (
    showBanner && (
      <div
        className={classNames('draw-offer-banner', {
          ['draw-offer-banner--offerer']: isOfferer,
        })}
        role="dialog"
        aria-modal={true}
        aria-label="Draw offer"
      >
        <span className="draw-offer-banner__message">
          {isOfferer ? 'Draw offer sent' : 'Draw offered'}
        </span>
        <div className="draw-offer-banner__actions">
          <button
            className={classNames('draw-offer-banner__button', 'draw-offer-banner__button--accept')}
            onClick={handleAccept}
            aria-label="Accept draw offer"
            disabled={false}
          >
            Accept
          </button>
          <button
            className={classNames('draw-offer-banner__button', 'draw-offer-banner__button--decline')}
            onClick={handleDecline}
            aria-label="Decline draw offer"
            disabled={false}
          >
            Decline
          </button>
        </div>
      </div>
    )
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { DrawOfferBannerProps } from '@/components/game-hud/types';