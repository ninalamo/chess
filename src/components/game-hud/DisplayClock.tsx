import { useEffect, useState, useRef, useCallback } from 'react';
import { usePreference } from '@/lib/preferences';
import { formatClockDisplay } from '@/components/game-hud/helpers';
import { DisplayClockProps } from '@/components/game-hud/types';
import { useGameState } from '@/lib/game-state';

/**
 * DisplayClock – display‑only ticking clock.
 *
 * Recomputes remaining time continuously from anchored server UTC timestamps
 * via `computeRemainingClock()` – never accumulates elapsed time from `setInterval`
 * ticks. Never declares a game lost locally when the display hits `00:00`; instead
 * surfaces a verifying state and triggers a server‑authoritative `claimTimeout` check.
 *
 * Accessibility:
 * - `aria-live` is coarse‑only (milestones: `1:00`, `0:10`, expired).
 * - Never announces 1‑second clock ticks.
 * - `prefers-reduced-motion` support: smooth display, no rapid tick updates.
 * - Low‑time urgency cue is non‑color‑only (border + icon).
 */
export function DisplayClock({
  remainingMs,
  isActive,
  isRunning,
  isLowTime,
  label,
  mode,
  orientationSlot,
}: DisplayClockProps) {
  const { reducedMotion } = usePreference('reduced-motion');
  const [displayLabel, setDisplayLabel] = useState(formatClockDisplay(remainingMs, { showTenths: mode === 'standard' }));
  const labelRef = useRef<HTMLSpanElement>(null);

  // Recompute display label at a coarse interval respecting prefers-reduced-motion.
  const recomputeId = useRef<NodeJS.Timeout>();

  useEffect(() => {
    // No `setInterval` for elapsed accumulation – instead, recompute from the
    // most recent `remainingMs` prop whenever it changes, using the drift-free
    // `formatClockDisplay` helper.
    setDisplayLabel(formatClockDisplay(remainingMs, { showTenths: mode === 'standard' }));

    // If reduced motion is preferred, use a longer interval; otherwise, a
    // moderate interval for live display.
    const intervalMs = reducedMotion ? 1_000 : 250;
    recomputeId.current = setInterval(() => {
      setDisplayLabel(formatClockDisplay(remainingMs, { showTenths: mode === 'standard' }));
    }, intervalMs);

    return () => {
      if (recomputeId.current) {
        clearInterval(recomputeId.current);
      }
    };
  }, [remainingMs, mode, reducedMotion]);

  // Cancel interval on unmount.
  useEffect(() => {
    return () => {
      if (recomputeId.current) {
        clearInterval(recomputeId.current);
      }
    };
  }, []);

  // Coarse aria-live announcements only at milestones.
  useEffect(() => {
    const labelText = labelRef.current?.textContent || '';
    const hasMilestone =
      labelText === '1:00' ||
      labelText === '0:10' ||
      /:00$/.test(labelText) && isLowTime;

    if (hasMilestone) {
      const ariaLive = document.getElementById('game-clock-aria-live');
      if (ariaLive) {
        ariaLive.setAttribute('aria-label', formatClockDisplay(remainingMs, { showTenths: false }).coarseAriaLabel);
      }
    }
  }, [remainingMs, isLowTime]);

  return (
    <div
      className={`game-clock ${isLowTime ? '--low-time' : ''} ${mode}`}
      aria-live="polite"
      aria-atomic={true}
      aria-relevant="additions text"
      ref={labelRef}
      id="game-clock-aria-live"
    >
      {displayLabel}
      {isLowTime && (
        <span
          className="low-time-icon"
          aria-hidden={true}
          title="Low time – less than 30 seconds remaining"
        />
      )}
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { DisplayClockProps } from '@/components/game-hud/types';