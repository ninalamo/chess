"use client";

import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { PIECE_META, getPokemonName, getPokemonSpriteUrl } from "@/lib/pokemon";
import type { LastMove, PieceConfig, PieceKey, PlayerColor } from "@/types/game";

interface ChessBoardProps {
  fen: string;
  playerColor: PlayerColor | null;
  isMyTurn: boolean;
  isInteractive: boolean;
  whiteConfig: PieceConfig;
  blackConfig: PieceConfig;
  lastMove: LastMove | null;
  onMove: (from: string, to: string, promotion?: string) => void;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];

export function ChessBoard({
  fen,
  playerColor,
  isMyTurn,
  isInteractive,
  whiteConfig,
  blackConfig,
  lastMove,
  onMove,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);

  const chess = useMemo(() => {
    const instance = new Chess();
    try {
      instance.load(fen);
    } catch {
      // Fallback to starting position if FEN is malformed
    }
    return instance;
  }, [fen]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    for (const move of moves) {
      map.set(move.to, Boolean(move.captured));
    }
    return map;
  }, [chess, selectedSquare]);

  const isFlipped = playerColor === "b";
  const displayRanks = isFlipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = isFlipped ? [...FILES].reverse() : FILES;

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = board[r][c];
        if (piece && piece.type === "k" && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  }, [chess]);

  const handleSquareClick = (square: Square) => {
    if (!isInteractive || !isMyTurn || !playerColor) return;

    const piece = chess.get(square);

    // Clicking a legal target square executes the move
    if (selectedSquare && legalMovesForSelected.has(square)) {
      const movingPiece = chess.get(selectedSquare);
      const isPromotion =
        movingPiece?.type === "p" &&
        ((movingPiece.color === "w" && square.endsWith("8")) ||
          (movingPiece.color === "b" && square.endsWith("1")));
      setSelectedSquare(null);
      onMove(selectedSquare, square, isPromotion ? "q" : undefined);
      return;
    }

    // Select own piece
    if (piece && piece.color === playerColor) {
      setSelectedSquare((prev) => (prev === square ? null : square));
      return;
    }

    setSelectedSquare(null);
  };

  return (
    <div className="mx-auto w-full max-w-[44rem] select-none">
      <div className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border-4 border-zinc-800 shadow-lg dark:border-zinc-700">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}` as Square;
            const piece = chess.get(square);
            const isLight = (rIdx + fIdx) % 2 === 0;
            const isSelected = selectedSquare === square;
            const isLegalTarget = legalMovesForSelected.has(square);
            const isCaptureTarget = legalMovesForSelected.get(square) === true;
            const isLastMove =
              lastMove?.from === square || lastMove?.to === square;
            const isChecked = checkedKingSquare === square;

            let bgClass = isLight ? "bg-amber-100" : "bg-emerald-700/85";
            if (isLastMove) {
              bgClass = isLight ? "bg-yellow-200" : "bg-yellow-500/75";
            }
            if (isSelected) {
              bgClass = "bg-sky-400/90";
            }
            if (isChecked) {
              bgClass = "bg-red-500/85";
            }

            const pokemonId = piece
              ? piece.color === "w"
                ? whiteConfig[piece.type as PieceKey]
                : blackConfig[piece.type as PieceKey]
              : null;

            const badgeClass =
              piece?.color === "w"
                ? "bg-white text-zinc-900 border border-zinc-500"
                : "bg-zinc-900 text-white border border-zinc-200";

            const spriteRingClass =
              piece?.color === "w"
                ? "drop-shadow-[0_0_2px_rgba(255,255,255,0.95)]"
                : "drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]";

            return (
              <button
                key={square}
                type="button"
                onClick={() => handleSquareClick(square)}
                aria-label={`Square ${square}${
                  piece
                    ? `, ${piece.color === "w" ? "White" : "Black"} ${
                        PIECE_META[piece.type as PieceKey].name
                      }`
                    : ""
                }`}
                className={`relative flex items-center justify-center transition-colors ${bgClass} ${
                  isInteractive && isMyTurn
                    ? "cursor-pointer"
                    : "cursor-default"
                }`}
              >
                {/* Rank/File coordinate hints */}
                {fIdx === 0 && (
                  <span
                    className={`pointer-events-none absolute left-0.5 top-0.5 text-[9px] font-bold leading-none ${
                      isLight ? "text-emerald-800/70" : "text-amber-100/80"
                    }`}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-bold leading-none ${
                      isLight ? "text-emerald-800/70" : "text-amber-100/80"
                    }`}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move dot / capture ring */}
                {isLegalTarget && !isCaptureTarget && (
                  <span className="pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-zinc-900/35" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <span className="pointer-events-none absolute inset-1 rounded-full border-4 border-zinc-900/40" />
                )}

                {/* Pokemon piece + crisp color-coded label badge */}
                {piece && pokemonId !== null && (
                  <div
                    key={`${square}-${pokemonId}-${lastMove?.to === square ? lastMove.from : "static"}`}
                    className={`relative flex h-full w-full items-center justify-center p-0.5 transition-transform duration-150 ${
                      lastMove?.to === square ? "animate-piece-land" : ""
                    } ${isSelected ? "-translate-y-1 scale-110" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPokemonSpriteUrl(pokemonId)}
                      alt={getPokemonName(pokemonId)}
                      className={`h-[92%] w-[92%] object-contain ${spriteRingClass}`}
                      draggable={false}
                    />
                    <span
                      className={`pointer-events-none absolute bottom-0.5 left-0.5 rounded px-1 py-0.5 text-[10px] font-extrabold leading-none shadow ${badgeClass}`}
                    >
                      {PIECE_META[piece.type as PieceKey].shortLabel}
                    </span>
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
