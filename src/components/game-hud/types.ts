export type ViewerRole = 'white' | 'black' | 'spectator';

export interface GameRoomClientProps {
  readonly snapshot: BoardSnapshot;               // canonical FEN + move history
  readonly orderedMoves: Move[];                  // SAN-encoded, chronologically sorted
  readonly viewerRole: ViewerRole;
  readonly whiteDisplayName: string | null;
  readonly blackDisplayName: string | null;
  readonly timeControl: string;                   // e.g. 'blitz', 'bullet', 'rapid', 'untimed'
  readonly pendingDrawOffer: boolean | null;
  readonly serverNowMs?: number;                  // optional skew offset
  readonly pieceRenderer?: PieceRenderer;         // optional Phase-2 seam
  readonly showRoleBadges?: boolean;              // optional Phase-2 seam
}

export interface DisplayClockProps {
  readonly remainingMs: number;
  readonly isActive: boolean;                      // whose turn it is
  readonly isRunning: boolean;                     // clock ticking?
  readonly isLowTime: boolean;                     // < threshold
  readonly label: 'white' | 'black' | 'white-time' | 'black-time';
  readonly mode: 'standard' | 'tabular';
  readonly orientationSlot: 'left' | 'right';
}

export interface PlayerBarProps {
  readonly seat: 'white' | 'black';
  readonly displayName: string | null;
  readonly presenceStatus: 'online' | 'offline' | 'unknown';
  readonly capturedPieces: Piece[];
  readonly materialAdvantage: number;             // net delta P=1 N=3 B=3 R=5 Q=9
  readonly clock: DisplayClockProps;
  readonly isTurn: boolean;
  readonly isInCheck: boolean;
}

export interface MoveListPair {
  readonly moveNumber: number;
  readonly whiteMove: string | null;              // SAN
  readonly blackMove: string | null;              // SAN (may be null if game < that ply)
}

export interface MoveListProps {
  readonly moves: Move[];
  readonly activePly: number;                     // index into orderedMoves
  readonly reviewedPly: number | null;            // null = live, otherwise historical
  readonly onSelectPly: (ply: number) => void;
  readonly onJumpLive: () => void;
}

export interface CapturedPiecesProps {
  readonly color: 'white' | 'black';
  readonly pieces: Piece[];
  readonly materialAdvantage: number;
  readonly pieceRenderer?: PieceRenderer;
  readonly showRoleBadges?: boolean;
}

export interface GameControlsProps {
  readonly canResign: boolean;
  readonly canAbort: boolean;
  readonly onResign: () => void;
  readonly onAbort: () => void;
  readonly onDrawOffer: () => void;
  readonly onBoardFlip: () => void;
  readonly onRematch?: () => void;
  readonly onExportPGN?: () => void;
}

export interface DrawOfferBannerProps {
  readonly isOffered: boolean;
  readonly from: 'white' | 'black';
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}

export interface GameOverBannerProps {
  readonly reason: UnifiedTerminationReason;
  readonly onRematch?: () => void;
  readonly onExportPGN?: () => void;
  readonly onReturnToLobby: () => void;
}

export interface ConnectionBannerProps {
  readonly state: 'live' | 'reconnecting' | 'resyncing' | 'unauthorized';
  readonly onRetrySync: () => void;
}

/** Pure helper signatures - framework-agnostic, no React imports, zero `any` */
export function formatClockDisplay(
  remainingMs: number,
  options?: { showTenths?: boolean; threshold?: number }
): { label: string; isLowTime: boolean; coarseAriaLabel: string };

export function groupMovesIntoPairs(moves: Move[]): { moveNumber: number; whiteMove: string | null; blackMove: string | null }[];

export function computeCapturedAndMaterial(
  moves: Move[],
  boardSnapshot?: BoardSnapshot
): { whiteCaptured: Piece[]; blackCaptured: Piece[]; materialAdvantage: number };

export function resolveDisplayedSnapshot(
  canonicalSnapshot: BoardSnapshot,
  moves: Move[],
  reviewedPly: number | null
): BoardSnapshot;

export function createMoveIdempotencyTracker(): {
  readonly key: string;
  readonly recordAttempt: (key: string) => void;
  readonly consume: (key: string) => boolean; // returns true if consumed (accepted or definitively rejected)
};

