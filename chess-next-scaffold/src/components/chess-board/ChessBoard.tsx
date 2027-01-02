'use client';

import React, { useState, useRef, useCallback, useLayoutEffect, useEffect } from 'react';
import './_variables.scss';
import './ChessBoard.scss';
import type { BoardOrientation, ChessBoardProps } from './types';
import { renderPiece } from './PieceRenderer';
import { getLegalMovesFromSquare, isPromotionMove } from '../../__mocks__/logic-chess-core';
import PromotionPicker from './PromotionPicker';

// --- Constants ---

const THRESHOLD_PX = 10; // Pointer distance threshold to initiate drag (px)

// --- Helpers ---

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/** Parses a FEN string into a map of square → piece (e.g., { e4: 'P' }). */
function fenToPieceMap(fen: string): Record<string, string> {
  const [fenBoard = ''] = fen.trim().split(/\s+/);
  const map: Record<string, string> = {};
  let rankIdx = 0;
  let fileIdx = 0;

  for (const ch of fenBoard) {
    if (ch === '/') {
      rankIdx++;
      fileIdx = 0;
      if (rankIdx >= 8) break;
      continue;
    }
    if (ch >= '1' && ch <= '8') {
      fileIdx += Number(ch);
      continue;
    }
    if (rankIdx >= 8 || fileIdx >= 8) continue;
    map[`${FILES[fileIdx]}${RANKS[rankIdx]}`] = ch;
    fileIdx++;
  }

  return map;
}

function getOrderedSquares(orientation: BoardOrientation): { file: string; rank: string }[] {
  const files: string[] = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const ranks: string[] = orientation === 'w' ? [...RANKS] : [...RANKS].reverse();
  return ranks.flatMap((rank) => files.map((file) => ({ file, rank })));
}

function getFileLabels(orientation: BoardOrientation): string[] {
  return orientation === 'w' ? [...FILES] : [...FILES].reverse();
}

function getRankLabels(orientation: BoardOrientation): string[] {
  return orientation === 'w' ? [...RANKS] : [...RANKS].reverse();
}

/** Checks if a piece is white (uppercase). */
function isWhitePiece(piece: string): boolean {
  return piece === piece.toUpperCase();
}

// --- Component ---

export function ChessBoard({ fen, orientation, interactionMode = 'interactive', ariaLabel, lastMove, rejectionNotice, pieceRenderer: customRenderer, pendingMove, onMoveAttempt }: ChessBoardProps) {
  const squares = getOrderedSquares(orientation);
  const fileLabels = getFileLabels(orientation);
  const rankLabels = getRankLabels(orientation);
  const pieceMap = fen ? fenToPieceMap(fen) : {};

  // Interaction state (T-03)
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<Set<string>>(new Set());

  // --- Drag-and-drop state (T-04) ---
  const dragGhostRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragSourceSquare, setDragSourceSquare] = useState<string | null>(null);
  const [pointerPosition, setPointerPosition] = useState<{ x: number; y: number } | null>(null);
  const [dragStartDistance, setDragStartDistance] = useState(0);
  const interactionDisabled = isDragging && dragSourceSquare !== null;

  // --- Pawn promotion picker state (T-05) ---
  const [showPromotionPicker, setShowPromotionPicker] = useState(false);
  const promotionTargetSquareRef = useRef<string | null>(null);

  // --- Optimistic move preview / rollback state (T-06) ---
  const [isMovePending, setIsMovePending] = useState(pendingMove ? true : false);
  const [rollbackFlashActive, setRollbackFlashActive] = useState(false);
  const pendingMoveRef = useRef<{ from: string; to: string } | null>(pendingMove ?? null);

  // Sync ref if pendingMove prop changes (for test/SSR)
  useEffect(() => {
    if (pendingMove) {
      pendingMoveRef.current = pendingMove;
      setIsMovePending(true);
    }
  }, [pendingMove]);

  // --- Accessibility announcer (T-07) ---
  const [announcementText, setAnnouncementText] = useState<string | null>(null);

  /** Announce a message via aria-live polite region. */
  function announce(message: string): void {
    setAnnouncementText(message);
  }
  /** Handles square click for selection and move targeting. */
  function handleSquareClick(square: string): void {
    if (interactionMode !== 'interactive') return;
    // Block input while optimistic move is pending
    if (isMovePending) return;

    // Guard: clicking outside a square (empty string) should do nothing
    if (!square) return;

    // If clicking the same square, clear selection
    if (selectedSquare === square) {
      setSelectedSquare(null);
      setLegalMoves(new Set());
      announce(`${square} deselected`);
      return;
    }

    const clickedPiece = pieceMap[square];

    // If we have a selected piece and click a legal target, attempt the move
    // (promotion targets open the picker instead of emitting immediately)
    if (selectedSquare && legalMoves.has(square)) {
      handleMoveAttempt(selectedSquare, square);
      return;
    }

    // If clicking own piece, select it and show legal moves
    if (clickedPiece) {
      const isWhite = isWhitePiece(clickedPiece);
      // For now, allow selecting any piece (turn gating comes later)
      setSelectedSquare(square);
      const moves = getLegalMovesFromSquare(square);
      setLegalMoves(new Set(moves.map((m: { to: string }) => m.to)));
      // Announce the selected square
      const role = getPieceRole(clickedPiece);
      const color = isWhite ? 'White' : 'Black';
      announce(`${square}: ${color} ${role}`);
      return;
    }

    // Clicking empty square or opponent piece without a selection — clear
    setSelectedSquare(null);
    setLegalMoves(new Set());

    // If no prior selection, also allow selecting the empty square for keyboard navigation
    // This is necessary for interactive boards where you may click to start a drag from any square
    if (!selectedSquare) {
      setSelectedSquare(square);
    }
  }

  /** Emits an optimistic move attempt from one square to another. */
  function handleMoveAttempt(from: string, to: string): void {
    if (interactionMode !== 'interactive') return;

    // Duplicate submission lock
    if (isMovePending) return;

    // Check for pawn promotion — prefer the logic core, with a local fallback for the UI mock
    const piece = from ? pieceMap[from] : null;
    const fromMoves = getLegalMovesFromSquare(from);
    const moveInfo = fromMoves.find((m: { to: string }) => m.to === to);
    const isPromotion =
      isPromotionMove(from, to) || moveInfo?.isPromotion === true || isPawnPromotion(piece ?? '', from, to);

    if (isPromotion) {
      setShowPromotionPicker(true);
      promotionTargetSquareRef.current = to;
      return;
    }

    // Optimistic forward: save pending state
    setIsMovePending(true);
    pendingMoveRef.current = { from, to };

    // Emit the move attempt and clear the current selection
    setSelectedSquare(null);
    setLegalMoves(new Set());
    onMoveAttempt?.({ from, to });
  }

  /** Checks if a move is a pawn promotion. */
  function isPawnPromotion(piece: string, from: string | null, to: string): boolean {
    const isPawn = piece.toUpperCase() === 'P';
    if (!isPawn) return false;
    if (!from) return false;

    // Promotion on rank 1 (black) or rank 8 (white)
    const fromRank = parseInt(from.slice(-1), 10);
    const toRank = parseInt(to.slice(-1), 10);

    const isWhite = piece === piece.toUpperCase();
    const targetRank = isWhite ? 8 : 1;

    return toRank === targetRank && (fromRank !== targetRank || true);
  }

  /** Handle promotion selection. */
  const handlePromotionSelect = useCallback(
    (promotion: 'q' | 'r' | 'b' | 'n') => {
      setShowPromotionPicker(false);
      // TODO: emit onMoveAttempt({ from, to, promotion }) — wired in later plan
      setSelectedSquare(null);
      setLegalMoves(new Set());
    },
    [],
  );

  /** Handle promotion cancellation. */
  const handlePromotionCancel = useCallback(() => {
    setShowPromotionPicker(false);
    promotionTargetSquareRef.current = null;
  }, []);

  // --- Optimistic move rollback (T-06) ---
  useEffect(() => {
    if (!rejectionNotice || !pendingMoveRef.current) return;

    // Clear pending state first, then flash after a microtask to ensure re-render happens
    setIsMovePending(false);
    setSelectedSquare(null);
    setLegalMoves(new Set());

    // Flash rollback indicator on squares involved in the rejected move
    requestAnimationFrame(() => {
      setRollbackFlashActive(true);
      pendingMoveRef.current = null;
      setTimeout(() => setRollbackFlashActive(false), 600);
    });
  }, [rejectionNotice]);

  /** Checks if a square is a legal move target. */
  function isLegalTarget(square: string): boolean {
    return legalMoves.has(square);
  }

  /** Checks if a square is the selected square. */
  function isSelected(square: string): boolean {
    return selectedSquare === square;
  }

  // --- Pointer event state tracking (T-04) ---
  const pointerDownRef = useRef<{ x: number; y: number; square: string } | null>(null);

  /** Gets the square name at a given screen coordinate via elementFromPoint. */
  function getSquareAtCoords(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y);
    if (!el || !(el instanceof HTMLElement)) return null;
    return (el.closest('[data-square]') as HTMLElement | null)?.dataset.square ?? null;
  }

  /** Applies touch-action style to prevent scroll during drag. */
  function setTouchAction(action: string): void {
    document.documentElement.style.setProperty('--touch-action', action);
  }

  /** Handles pointer down on a square — prepares for possible drag. */
  const handleSquarePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, square: string) => {
      if (interactionMode !== 'interactive') return;
      // Prevent interaction while already dragging another piece
      if (isDragging) return;

      pointerDownRef.current = { x: e.clientX, y: e.clientY, square };
    },
    [interactionMode, isDragging],
  );

  /** Handles pointer move during an active drag. */
  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!dragSourceSquare || !pointerDownRef.current) return;

      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      setDragStartDistance(distance);
      setPointerPosition({ x: e.clientX, y: e.clientY });

      // Threshold exceeded — officially drag mode
      if (distance > THRESHOLD_PX && !isDragging) {
        setIsDragging(true);
        setTouchAction('none');
        document.addEventListener('pointercancel', handlePointerCancel, { once: true });
      }
    },
    [dragSourceSquare, isDragging],
  );

  /** Handles pointer cancel (touch end, system interruption). */
  const handlePointerCancel = useCallback(() => {
    setTouchAction('');
    setIsDragging(false);
    setDragSourceSquare(null);
    setPointerPosition(null);
    setDragStartDistance(0);
    pointerDownRef.current = null;
    document.removeEventListener('pointermove', handlePointerMove);
  }, [handlePointerMove]);

  /** Handles pointer up — attempt move or reset. */
  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragSourceSquare || !pointerDownRef.current) return;

      setTouchAction('');

      // If threshold was crossed, treat as drag drop
      if (isDragging && dragStartDistance > THRESHOLD_PX) {
        const targetSquare = getSquareAtCoords(e.clientX, e.clientY);

        if (targetSquare !== dragSourceSquare) {
          // Only attempt valid moves from the mock core
          const legalTarget = [...legalMoves].includes(targetSquare ?? '');
          if (legalTarget && targetSquare) {
            handleMoveAttempt(dragSourceSquare, targetSquare);
          }
        }

        // Clean up drag state regardless of outcome
        setIsDragging(false);
        setDragSourceSquare(null);
        setPointerPosition(null);
        setDragStartDistance(0);
        pointerDownRef.current = null;
        document.removeEventListener('pointermove', handlePointerMove);
        return;
      }

      // Below threshold — treat as click (handled by onClick)
      setIsDragging(false);
      setDragSourceSquare(null);
      setPointerPosition(null);
      setDragStartDistance(0);
      pointerDownRef.current = null;
    },
    [dragSourceSquare, isDragging, dragStartDistance, legalMoves, handleMoveAttempt, handlePointerMove],
  );

  /** Handles clicks on board areas not inside a square (empty space). */
  const handleBoardClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // If dragging, ignore clicks — drag handles the outcome
      if (isDragging) return;

      // Only handle clicks that are NOT directly on a square element
      // This prevents double-handling when clicking squares (which have their own onClick)
      if ((e.target as HTMLElement)?.closest('[data-square]')) return;

      const targetSquare = e.currentTarget.dataset?.square ?? '';
      handleSquareClick(targetSquare);
    },
    [isDragging],
  );

  /** Cleanup effect for global pointer listeners during drag. */
  useLayoutEffect(() => {
    if (!isDragging) return;
    document.addEventListener('pointermove', handlePointerMove);
    return () => {
      document.removeEventListener('pointermove', handlePointerMove);
    };
  }, [isDragging, handlePointerMove]);

  // --- Keyboard arrow navigation (T-07) ---

  /** Get the grid coords for a square name. */
  function getSquareGridIndex(square: string): { row: number; col: number } | null {
    const file = square.slice(0, 1);
    const rank = parseInt(square.slice(1), 10);
    return {
      col: file.charCodeAt(0) - 'a'.charCodeAt(0),
      row: 8 - rank,
    };
  }

  /** Handle keyboard events on the grid container. */
  const handleGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!selectedSquare || interactionMode !== 'interactive') return;

      const currentCoords = getSquareGridIndex(selectedSquare);
      if (!currentCoords) return;

      let nextRow = currentCoords.row;
      let nextCol = currentCoords.col;

      switch (e.key) {
        case 'ArrowUp':
          nextRow -= 1;
          break;
        case 'ArrowDown':
          nextRow += 1;
          break;
        case 'ArrowLeft':
          nextCol -= 1;
          break;
        case 'ArrowRight':
          nextCol += 1;
          break;
        case 'Enter':
        case ' ': {
          e.preventDefault();
          const activeEl = document.activeElement as HTMLElement | null;
          if (activeEl?.hasAttribute('data-square')) {
            const activeSquare = activeEl.dataset.square;
            if (activeSquare) {
              handleSquareClick(activeSquare);
            }
          }
          return;
        }
        case 'Escape':
          setSelectedSquare(null);
          setLegalMoves(new Set());
          announce('Selection cleared');
          return;
        default:
          return;
      }

      e.preventDefault();

      // Clamp within board boundaries
      if (nextRow < 0 || nextRow > 7 || nextCol < 0 || nextCol > 7) return;

      const files = orientation === 'w' ? FILES : [...FILES].reverse();
      const newRank = 8 - nextRow;
      const newFile = files[nextCol];
      const nextSquare = `${newFile}${newRank}`;

      setSelectedSquare(nextSquare);
      const moves = getLegalMovesFromSquare(nextSquare);
      setLegalMoves(new Set(moves.map((m: { to: string }) => m.to)));

      // Announce the square
      const piece = pieceMap[nextSquare];
      if (piece) {
        announce(`${nextSquare}: ${isWhitePiece(piece) ? 'White' : 'Black'} ${getPieceRole(piece).toLowerCase()}`);
      } else {
        announce(`${nextSquare}: empty`);
      }
    },
    [selectedSquare, interactionMode, orientation, pieceMap, handleSquareClick, announce],
  );

  /** Map a piece character to its role name. */
  function getPieceRole(piece: string): string {
    const roles: Record<string, string> = {
      K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn',
    };
    return roles[piece.toUpperCase()] || 'Unknown';
  }

  return (
    <div
      className="chess-board"
      role="grid"
      aria-label={ariaLabel || 'Chess board'}
      style={{
        '--board-square-size': 'var(--chess-board-square-size, 5rem)',
        '--chess-piece-fill': 'var(--chess-piece-fill, #ffffff)',
        '--chess-piece-stroke': 'var(--chess-piece-stroke, #000000)',
        '--touch-action': isDragging ? 'none' : 'auto',
      } as React.CSSProperties}
      onClick={handleBoardClick}
    >
      {/* Rank labels (left column) */}
      <div className="chess-board__rank-labels">
        {rankLabels.map((label) => (
          <div key={label} className="chess-board__rank-label" aria-hidden="true">
            {label}
          </div>
        ))}
      </div>

      {/* Board grid */}
      <div
        className="chess-board__grid"
        style={{ '--square-size': 'var(--chess-board-square-size, 5rem)' } as React.CSSProperties}
        onKeyDown={handleGridKeyDown}
      >
        {squares.map(({ file, rank }) => {
          const isLight = (FILES.indexOf(file) + parseInt(rank)) % 2 === 0;
          const squareName = `${file}${rank}`;
          const bgClass = isLight ? 'chess-board__square--light' : 'chess-board__square--dark';
          const selected = isSelected(squareName);
          const legalTarget = isLegalTarget(squareName);
          const isDragOrigin = !interactionDisabled && isDragging && dragSourceSquare === squareName;

          // T-06: rollback flash and last-move highlight on squares
          const isInLastMove = lastMove && ((lastMove.from === squareName) || (lastMove.to === squareName));
          const rollbackFlashClass = rollbackFlashActive && pendingMoveRef.current && (pendingMoveRef.current.from === squareName || pendingMoveRef.current.to === squareName)
            ? ' chess-board__square--rollback-flash'
            : '';

          // T-07: enhanced aria-label with piece type, color, check status
          const cellPiece = pieceMap[squareName];
          const cellRole = cellPiece ? getPieceRole(cellPiece) : '';
          const cellColor = cellPiece && isWhitePiece(cellPiece) ? 'white' : 'black';
          const isKingInCheck = lastMove && (lastMove.from === squareName || lastMove.to === squareName);

          const ariaLabelParts: string[] = [squareName];
          if (cellRole) ariaLabelParts.push(`${cellColor} ${cellRole}`);
          if (selected) ariaLabelParts.push('selected');
          if (legalTarget && !cellPiece) ariaLabelParts.push('empty legal move target');
          if (legalTarget && cellPiece) ariaLabelParts.push('legal capture target');
          if (isKingInCheck) ariaLabelParts.push('king in check');

          return (
            <div
              key={squareName}
              className={`chess-board__square ${bgClass}${selected ? ' chess-board__square--selected' : ''}${legalTarget && !cellPiece ? ' chess-board__square--legal-target' : ''}${isDragOrigin ? ' chess-board__square--drag-origin' : ''}${rollbackFlashClass}${isInLastMove ? ' chess-board__square--last-move' : ''}`}
              role="gridcell"
              aria-label={ariaLabelParts.join(', ')}
              tabIndex={interactionMode === 'interactive' ? 0 : undefined}
              data-square={squareName}
              onClick={() => handleSquareClick(squareName)}
              onPointerDown={(e) => {
                handleSquarePointerDown(e, squareName);
                // Capture pointer to track across element boundaries
                if (interactionMode === 'interactive' && (!isDragging || dragSourceSquare !== null)) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onPointerUp={handlePointerUp}
              style={{
                pointerEvents: interactionDisabled && !isSelected(squareName) && squareName !== dragSourceSquare ? 'none' : undefined,
              }}
            >
              {/* Legal move indicator (dot or capture ring) */}
              {legalTarget && !pieceMap[squareName] && (
                <div className="chess-board__legal-dot" aria-hidden="true" />
              )}
              {legalTarget && pieceMap[squareName] && (
                <div className="chess-board__capture-ring" aria-hidden="true" />
              )}

              {/* Piece rendering — T-02 */}
              {pieceMap[squareName] ? (
                <div className="chess-board__piece-slot">
                  {customRenderer
                    ? customRenderer({ piece: pieceMap[squareName], square: squareName, isSelected: selected, isDragging: false, showRoleBadge: false })
                    : renderPiece({ piece: pieceMap[squareName], square: squareName, isSelected: selected, isDragging: false, showRoleBadge: false })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* File labels (bottom row) */}
      <div className="chess-board__file-labels">
        {fileLabels.map((label) => (
          <div key={label} className="chess-board__file-label" aria-hidden="true">
            {label}
          </div>
        ))}
      </div>

      {/* T-07: screen-reader announcements */}
      <div className="chess-board__sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcementText ?? ''}
      </div>

      {/* Drag ghost — only visible when threshold exceeded */}
      {isDragging && dragSourceSquare && pieceMap[dragSourceSquare] && dragStartDistance > THRESHOLD_PX && pointerPosition ? (
        <div
          ref={dragGhostRef}
          className="chess-board__drag-ghost"
          data-square={dragSourceSquare}
          style={{
            position: 'fixed',
            pointerEvents: 'none',
            zIndex: 100,
            left: `${pointerPosition.x - 24}px`,
            top: `${pointerPosition.y - 24}px`,
          }}
        >
          {renderPiece({
            piece: pieceMap[dragSourceSquare],
            square: dragSourceSquare,
            isSelected: true,
            isDragging: true,
            showRoleBadge: false,
          })}
        </div>
      ) : null}

      {/* Pawn promotion picker (T-05) */}
      {showPromotionPicker && selectedSquare && promotionTargetSquareRef.current ? (
        <PromotionPicker
          color={orientation}
          targetSquare={promotionTargetSquareRef.current}
          pieceRenderer={(props) => renderPiece(props)}
          onSelect={handlePromotionSelect}
          onCancel={handlePromotionCancel}
        />
      ) : null}
    </div>
  );
}

export default ChessBoard;
