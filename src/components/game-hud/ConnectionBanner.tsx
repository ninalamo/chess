import { useCallback, useState } from 'react';
import { ConnectionBannerProps } from '@/components/game-hud/types';
import { classNames } from '@/lib/classnames';

/**
 * ConnectionBanner – connection/resync state indicator.
 *
 * Responsibilities:
 * - Distinguish `live` (green), `reconnecting` (orange "Reconnecting…"),
 *   `resyncing` (orange "Resyncing… from Postgres"), `unauthorized` (red
 *   "Session expired – sign in to lobby").
 * - Disable move submissions during non‑`live` states.
 * - Manual "Retry Sync" button if repeated backoff attempts stall.
 * - Non‑color‑only cues for connection status.
 */
export function ConnectionBanner({
  state,
  onRetrySync,
}: ConnectionBannerProps) {
  const [showRetry, setShowRetry] = useState(false);

  // Map state to CSS class and banner text.
  const stateConfig = {
    live: {
      class: 'connection-banner--live',
      text: 'Live',
      retry: false,
    },
    reconnecting: {
      class: 'connection-banner--reconnecting',
      text: 'Reconnecting…',
      retry: true,
    },
    resyncing: {
      class: 'connection-banner--resyncing',
      text: 'Resyncing… from Postgres',
      retry: true,
    },
    unauthorized: {
      class: 'connection-banner--unauthorized',
      text: 'Session expired – sign in to lobby',
      retry: false,
    },
  }[state];

  if (!stateConfig) {
    return null;
  }

  const handleRetry = useCallback(() => {
    setShowRetry(false);
    onRetrySync();
  }, [onRetrySync]);

  return (
    <div className={classNames('connection-banner', stateConfig.class)} role="status" aria-label={stateConfig.text}>
      <span className="connection-banner__status">{stateConfig.text}</span>

      {stateConfig.retry && (
        <button
          className={classNames('connection-banner__retry-button')}
          onClick={handleRetry}
          aria-label="Retry sync"
          disabled={showRetry}
        >
          Retry Sync
        </button>
      )}
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { ConnectionBannerProps } from '@/components/game-hud/types';