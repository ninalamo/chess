'use client';

import React from 'react';
import './_variables.scss';
import './ChessBoard.scss';
import type { BoardOrientation, ChessBoardProps } from './types';
import { renderPiece } from './PieceRenderer';

// --- Helpers ---

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/** Parses a FEN string into a map of square → piece (e.g., { e4: 'P' }). */
function fenToPieceMap(fen: string): Record<string, string> {
  const [fenBoard] = fen.split(' ');
  const map: Record<string, string> = {};
  let rankIdx = 0;
  let fileIdx = 0;

  for (const ch of fenBoard) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') {
      fileIdx += Number(ch);
      continue;
    }
    const square = `${FILES[fileIdx]}${RANKS[rankIdx]}`;
    map[square] = ch;
    fileIdx++;
    if (fileIdx === 8) {
      rankIdx++;
      fileIdx = 0;
    }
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

// --- Component ---

export function ChessBoard({ fen, orientation, interactionMode = 'interactive', ariaLabel }: ChessBoardProps) {
  const squares = getOrderedSquares(orientation);
  const fileLabels = getFileLabels(orientation);
  const rankLabels = getRankLabels(orientation);
  const pieceMap = fen ? fenToPieceMap(fen) : {};

  return (
    <div
      className="chess-board"
      role="grid"
      aria-label={ariaLabel || 'Chess board'}
      style={{
        '--board-square-size': 'var(--chess-board-square-size, 5rem)',
        '--chess-piece-fill': 'var(--chess-piece-fill, #ffffff)',
        '--chess-piece-stroke': 'var(--chess-piece-stroke, #000000)',
      } as React.CSSProperties}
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
              {/* Piece rendering — T-02 */}
              {pieceMap[squareName] ? (
                <div className="chess-board__piece-slot">
                  {renderPiece({ piece: pieceMap[squareName], square: squareName, isSelected: false, isDragging: false, showRoleBadge: false })}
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
    </div>
  );
}

export default ChessBoard;
