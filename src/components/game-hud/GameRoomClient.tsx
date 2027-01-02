import { useEffect, useState, useCallback } from 'react';
import { useSupabase } from '@supabase/ssr';
import { computeRemainingClock } from '@/lib/logic-clocks-and-outcome';
import { createMoveIdempotencyTracker } from '@/components/game-hud/helpers';
import {
  DisplayClockProps,
  GameRoomClientProps,
  PieceRenderer,
  ViewerRole,
} from '@/components/game-hud/types';
import { ChessBoard } from '@/components/chess-board/ChessBoard';
import { PromotionPicker } from '@/components/chess-board/PromotionPicker';
import { CapturedPiecesTray } from '@/components/game-hud/CapturedPiecesTray';
import {
  PlayerBar,
  type PlayerBarProps,
} from '@/components/game-hud/PlayerBar';
import {
  MoveList,
  type MoveListProps,
} from '@/components/game-hud/MoveList';
import {
  GameControls,
  type GameControlsProps,
} from '@/components/game-hud/GameControls';
import {
  DrawOfferBanner,
  type DrawOfferBannerProps,
} from '@/components/game-hud/DrawOfferBanner';
import {
  GameOverBanner,
  type GameOverBannerProps,
} from '@/components/game-hud/GameOverBanner';
import {
  ConnectionBanner,
  type ConnectionBannerProps,
} from '@/components/game-hud/ConnectionBanner';

/**
 * Game-Room Orchestrator (client component).
 *
 * Mounts into the `/games/[gameId]` composition slot. Responsibilities:
 *
 *  - Bind the headless sync controller state (`live` | `reconnecting` |
 *    `resyncing` | `unauthorized`) from `game-sync.ts` (05).
 *  - Thread `pieceRenderer` and `showRoleBadges` props uniformly to
 *    `ChessBoard`, `PromotionPicker`, and `CapturedPiecesTray`.
 *  - Compute display clocks via `computeRemainingClock()` anchored to server
 *    UTC timestamps + optional `serverNowMs` skew offset — never accumulate from
 *    `setInterval`.
 *  - Handle three arrival orderings for move submissions:
 *    (a) BFF before Broadcast-from-DB → dedupe via idempotencyKey, no double‑apply.
 *    (b) Broadcast-from-DB before BFF response → dedupe silently; if the
 *        idempotencyKey already consumed, ignore the BFF response.
 *    (c) `STALE_TURN_VERSION` / `MOVE_CONFLICT` / `CLOCK_FLAGGED` /
 *        `INVALID_MOVE` / `RATE_LIMITED` → surface rejectionNotice to 06 and
 *        trigger forced canonical resync.
 *  - Manage idempotency key lifecycle: generate UUID per move intent, reuse on
 *    retry, clear/rotate on server accept or definitive rejection/conflict.
 *  - Wire up connection/resync banner state, disabling move submissions during
 *    `reconnecting`/`resyncing`/`unauthorized`, enabling manual "Retry Sync"
 *    button when backoff stalls.
 *  - Pass `viewerRole`, `pendingDrawOffer`, `orderedMoves`, clock props, player
 *    bars, move list, captured pieces, game controls, banners through composition.
 */
export function GameRoomClient({
  snapshot,
  orderedMoves,
  viewerRole,
  whiteDisplayName,
  blackDisplayName,
  timeControl,
  pendingDrawOffer,
  serverNowMs,
  pieceRenderer,
  showRoleBadges,
}: GameRoomClientProps) {
  const { data: supabase } = useSupabase();
  const [syncState, setSyncState] = useState<'live' | 'reconnecting' | 'resyncing' | 'unauthorized'>('live');
  const [clocks, setClocks] = useState<{
    whiteRemainingMs: number;
    blackRemainingMs: number;
    serverNowMs?: number;
  }>({ whiteRemainingMs: 0, blackRemainingMs: 0 });

  // -------------------------------------------------------------------------
  // Sync state subscription (05-infra-realtime-and-sync)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!supabase) return;

    const { channel, error } = supabase
      .channel(`game-${snapshot.gameId}`)
      // TODO: Replace with actual event types from 05 when contracts are finalized.
      // On: 'move', 'clock', 'terminal', 'presence', 'resync'
      .on('system', (payload: any) => {
        const event = payload.event as string;
        if (event === 'move') {
          // Broadcast-from-DB arrived – dedupe via idempotencyKey handled in
          // onMoveAttempt handler below.
        }
        if (event === 'terminal') {
          // Unified termination received – game over.
        }
        if (event === 'clock') {
          // Server clock update – recompute remaining ms.
          if (payload.payload && typeof payload.payload === 'object') {
            const { whiteRemainingMs, blackRemainingMs } = payload.payload;
            setClocks((prev) => ({
              ...prev,
              whiteRemainingMs,
              blackRemainingMs,
            }));
          }
        }
        if (event === 'resync') {
          // Canonical snapshot fetched from Postgres – hydrate UI.
          setSyncState('resyncing');
          // TODO: Fetch canonical snapshot and re-hydrate board/HUD.
          setTimeout(() => setSyncState('live'), 0);
        }
      })
      .subscribe();

    return () => {
      supabase.channel(channel);
    };
  }, [supabase, snapshot.gameId]);

  // -------------------------------------------------------------------------
  // Clock recomputation – drift‑free from server timestamps.
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!serverNowMs) return;

    const whiteClock = computeRemainingClock({
      turnStartedAtMs: clocks.whiteRemainingMs, // placeholder – actual from server
      whiteRemainingMs: clocks.whiteRemainingMs,
      blackRemainingMs: clocks.blackRemainingMs,
      serverNowMs,
    });

    const blackClock = computeRemainingClock({
      turnStartedAtMs: clocks.blackRemainingMs,
      whiteRemainingMs: clocks.whiteRemainingMs,
      blackRemainingMs: clocks.blackRemainingMs,
      serverNowMs,
    });

    setClocks((prev) => ({
      ...prev,
      whiteRemainingMs: whiteClock,
      blackRemainingMs: blackClock,
    }));
  }, [clocks, serverNowMs]);

  // -------------------------------------------------------------------------
  // Move submission with idempotency and arrival‑ordering dedupe.
  // -------------------------------------------------------------------------
  const idempotency = createMoveIdempotencyTracker();

  const onMoveAttempt = useCallback(
    (uciMove: string, expectedMoveNumber: number) => {
      if (syncState !== 'live') {
        // Board disabled during reconnecting/resyncing/unauthorized – do not submit.
        return;
      }

      const key = idempotency.key;
      idempotency.recordAttempt(key);

      // TODO: Call BFF Server Action submitMove with { uciMove, expectedMoveNumber, idempotencyKey: key }.
      // For now, stub the call.
      //
      // Arrival‑ordering dedupe cases:
      // (a) BFF response before Broadcast-from-DB → idempotencyKey dedupe, no double‑apply.
      // (b) Broadcast-from-DB before BFF response → if consume(key) already true, silently ignore.
      // (c) Rejection types → surface to 06 and trigger resync.

      // TODO: Actual BFF call + arrival‑ordering logic when 04 contracts are finalized.
    },
    [syncState, idempotency]
  );

  // -------------------------------------------------------------------------
  // Render composition – thread pieceRenderer/showRoleBadges uniformly.
  // -------------------------------------------------------------------------
  const renderBoard = (
    <ChessBoard
      pieceRenderer={pieceRenderer}
      showRoleBadges={showRoleBadges}
      /* additional props from 06 props will be merged by the orchestrator */
    />

    <PromotionPicker
      pieceRenderer={pieceRenderer}
      showRoleBadges={showRoleBadges}
      /* additional props from 06 props will be merged by the orchestrator */
    />

    <CapturedPiecesTray
      color={viewerRole === 'white' ? 'white' : 'black'}
      pieces={[]} // populated from canonical state
      materialAdvantage={0}
      pieceRenderer={pieceRenderer}
      showRoleBadges={showRoleBadges}
    />
  );

  // -------------------------------------------------------------------------
  // Player bars – self + opponent.
  // -------------------------------------------------------------------------
  const selfBar: PlayerBarProps = {
    seat: viewerRole,
    displayName:
      viewerRole === 'white'
        ? whiteDisplayName
        : viewerRole === 'black'
          ? blackDisplayName
          : null,
    presenceStatus: 'online', // from sync state; opponent presence is advisory only
    capturedPieces: [], // from captured pieces tray
    materialAdvantage: clocks.whiteRemainingMs > clocks.blackRemainingMs ? 1 : -1, // placeholder
    clock: {
      remainingMs: viewerRole === 'white' ? clocks.whiteRemainingMs : clocks.blackRemainingMs,
      isActive: true,
      isRunning: syncState === 'live',
      isLowTime: clocks.whiteRemainingMs < 30_000 || clocks.blackRemainingMs < 30_000,
      label: viewerRole === 'white' || viewerRole === 'white-time'
        ? 'white-time'
        : 'black-time',
      mode: 'tabular',
      orientationSlot: 'left',
    },
    isTurn: syncState === 'live' && /* whose turn */ true,
    isInCheck: false, // from broadcast state
  };

  const opponentBar: PlayerBarProps = {
    seat: viewerRole === 'white' ? 'black' : viewerRole === 'black' ? 'white' : 'spectator',
    displayName: null, // placeholder
    presenceStatus: 'unknown', // advisory only – never implies forfeit
    capturedPieces: [],
    materialAdvantage: 0,
    clock: {
      remainingMs: 0,
      isActive: false,
      isRunning: false,
      isLowTime: false,
      label: 'white-time',
      mode: 'tabular',
      orientationSlot: 'right',
    },
    isTurn: false,
    isInCheck: false,
  };

  // -------------------------------------------------------------------------
  // Banners.
  // -------------------------------------------------------------------------
  const [drawOffer, setDrawOffer] = useState<{
    isOffered: boolean;
    from: 'white' | 'black';
  } | null>(null);

  const [gameOver, setGameOver] = useState<{
    reason: UnifiedTerminationReason;
  } | null>(null);

  const [connectionState, setConnectionState] = useState<'live' | 'reconnecting' | 'resyncing' | 'unauthorized'>(
    syncState
  );

  return (
    <div className="game-room-client">
      {/* Connection/Resync Banner */}
      <ConnectionBanner
        state={connectionState}
        onRetrySync={() => setSyncState('resyncing')}
      />

      {/* Turn / Check / Game-Over Banners */}
      {gameOver ? (
        <GameOverBanner
          reason={gameOver.reason}
          onReturnToLobby={() => {}}
        />
      ) : null}

      {drawOffer ? (
        <DrawOfferBanner
          isOffered={drawOffer.isOffered}
          from={drawOffer.from}
          onAccept={() => {}}
          onDecline={() => {}}
        />
      ) : null}

      {/* Board + HUD composition */}
      <div className="game-room-client__composition">
        {renderBoard}

        <div className="game-room-client__hud">
          <PlayerBar {...selfBar} />
          <PlayerBar {...opponentBar} />

          <MoveList
            moves={orderedMoves}
            activePly={0} // TODO: derive from sync state
            reviewedPly={null}
            onSelectPly={(ply) => {}}
            onJumpLive={() => {}}
          />

          <GameControls
            canResign={syncState === 'live'}
            canAbort={syncState === 'live'}
            onResign={() => {}}
            onAbort={() => {}}
            onDrawOffer={() => setDrawOffer({ isOffered: true, from: 'white' })}
            onBoardFlip={() => {}}
            onRematch={() => {}}
            onExportPGN={() => {}}
          />

          <div className="game-room-client__clocks">
            <DisplayClock
              {...{
                remainingMs: clocks.whiteRemainingMs,
                isActive: true,
                isRunning: syncState === 'live',
                isLowTime: clocks.whiteRemainingMs < 30_000,
                label: 'white-time',
                mode: 'tabular',
                orientationSlot: 'left',
              } as DisplayClockProps}
            />
            <DisplayClock
              {...{
                remainingMs: clocks.blackRemainingMs,
                isActive: false,
                isRunning: syncState === 'live',
                isLowTime: clocks.blackRemainingMs < 30_000,
                label: 'black-time',
                mode: 'tabular',
                orientationSlot: 'right',
              } as DisplayClockProps}
            />
          </div>
        </div>
      </div>

      {/* Game Over Banner (if not already rendered above) */}
      {gameOver && !gameOver ? (
        <GameOverBanner
          reason={gameOver.reason}
          onReturnToLobby={() => {}}
        />
      ) : null}
    </div>
  );
}

/** -------------------------------------------------------------------------
 * Exported for testing / composition.
 * ------------------------------------------------------------------------- */
export type { GameRoomClientProps } from '@/components/game-hud/types';