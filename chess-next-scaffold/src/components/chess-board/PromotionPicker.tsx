'use client';

import type { PromotionPickerProps } from './types';
import { renderPiece } from './PieceRenderer';
import { useCallback, useEffect, useRef, useState } from 'react';

const PIECE_ORDER = ['q', 'r', 'b', 'n'] as const;

/** Accessible pawn promotion picker. */
export function PromotionPicker({
  color,
  targetSquare,
  pieceRenderer,
  showRoleBadges = false,
  onSelect,
  onCancel,
}: PromotionPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);

  /** Clamp picker position inside board bounds. */
  useEffect(() => {
    const boardEl = containerRef.current?.closest('.chess-board');
    if (!boardEl || typeof window === 'undefined') return;
    const boardRect = boardEl.getBoundingClientRect();
    // Communicate clamped position via inline style
    (containerRef.current as HTMLDivElement).style.left = `${boardRect.width / 2}px`;
    (containerRef.current as HTMLDivElement).style.top = `${boardRect.height / 4}px`;
  }, []);

  /** Keyboard handler for the picker overlay. */
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect(PIECE_ORDER[focusedIndex]);
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedIndex((i) => Math.min(i + 1, PIECE_ORDER.length - 1));
        buttonsRef.current[focusedIndex]?.focus();
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedIndex((i) => Math.max(i - 1, 0));
        buttonsRef.current[focusedIndex]?.focus();
        return;
      }
    },
    [focusedIndex, onSelect, onCancel],
  );

  /** Backdrop click cancels the picker. */
  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === e.currentTarget) onCancel();
    },
    [onCancel],
  );

  return (
    <div className="chess-board__promotion-picker" onKeyDown={handleKeyDown} onPointerDown={(e) => e.stopPropagation()}>
      <div className="chess-board__promotion-picker__backdrop" onClick={handleBackdropClick} />
      <div
        className="chess-board__promotion-picker__surface"
        ref={containerRef}
        role="dialog"
        aria-label={`Promote pawn on ${targetSquare}`}
      >
        {PIECE_ORDER.map((piece, index) => (
          <button
            key={piece}
            ref={(el) => { buttonsRef.current[index] = el; }}
            className="chess-board__promotion-picker__item"
            type="button"
            aria-label={`${color === 'w' ? 'White' : 'Black'} ${piece.toUpperCase()} promotion on ${targetSquare}`}
            tabIndex={index === focusedIndex ? 0 : -1}
            onClick={() => onSelect(piece)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
              }
            }}
          >
            {renderPiece({
              piece: color === 'w' ? piece.toUpperCase() : piece.toLowerCase(),
              square: targetSquare,
              isSelected: false,
              isDragging: false,
              showRoleBadge: showRoleBadges,
              pieceRenderer,
            })}
          </button>
        ))}
      </div>
    </div>
  );
}

export default PromotionPicker;
