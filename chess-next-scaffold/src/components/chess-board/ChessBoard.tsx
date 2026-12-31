'use client';

import React from 'react';
import './_variables.scss';
import './ChessBoard.scss';
import type { BoardOrientation, ChessBoardProps } from './types';
import { renderPiece } from './PieceRenderer';

// --- Helpers ---

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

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

// --- Component ---

export function ChessBoard({ fen, orientation, interactionMode = 'interactive', ariaLabel }: ChessBoardProps) {
  const squares = getOrderedSquares(orientation);
  const fileLabels = getFileLabels(orientation);
  const rankLabels = getRankLabels(orientation);

  return (
    <div
      className="chess-board"
      role="grid"
      aria-label={ariaLabel || 'Chess board'}
      style={{ '--board-square-size': 'var(--chess-board-square-size, 5rem)' } as React.CSSProperties}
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
      <div className="chess-board__grid" style={{ '--square-size': 'var(--chess-board-square-size, 5rem)' } as React.CSSProperties}>
        {squares.map(({ file, rank }) => {
          const isLight = (FILES.indexOf(file) + parseInt(rank)) % 2 === 0;
          const squareName = `${file}${rank}`;
          const bgClass = isLight ? 'chess-board__square--light' : 'chess-board__square--dark';

          return (
            <div
              key={squareName}
              className={`chess-board__square ${bgClass}`}
              role="gridcell"
              aria-label={`${file}${rank}`}
              tabIndex={interactionMode === 'interactive' ? 0 : undefined}
              data-square={squareName}
            >
              {/* Placeholder for piece rendering — T-02 will populate this */}
              <div className="chess-board__piece-slot" />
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
    </div>
  );
}

export default ChessBoard;
