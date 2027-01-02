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
  attackCutScene?: {
    attackerPokemonId: number;
    defenderPokemonId: number;
  } | null;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"];
const PROMOTION_OPTIONS: PieceKey[] = ["q", "r", "b", "n"];

export function ChessBoard({
  fen,
  playerColor,
  isMyTurn,
  isInteractive,
  whiteConfig,
  blackConfig,
  lastMove,
  onMove,
  attackCutScene,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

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
      if (isPromotion) {
        setPendingPromotion({ from: selectedSquare, to: square });
        setSelectedSquare(null);
        return;
      }
      setSelectedSquare(null);
      onMove(selectedSquare, square);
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
    <div className="mx-auto w-full max-w-[min(72vh,72rem)] select-none">
      <div className="relative rounded-[2.25rem] border-2 border-slate-200/90 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-100 p-2 shadow-[0_0_0_6px_rgba(37,99,235,0.42),0_0_0_10px_rgba(220,38,38,0.72),0_24px_60px_rgba(0,0,0,0.72)] sm:p-3">
        <div className="pointer-events-none absolute inset-x-[12%] top-0 h-1 rounded-b-full bg-gradient-to-r from-red-500 via-white to-blue-500 shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
        <div className="pointer-events-none absolute inset-x-[12%] bottom-0 h-1 rounded-t-full bg-gradient-to-r from-blue-500 via-white to-red-500" />
        <div className="pointer-events-none absolute -left-1 top-1/2 hidden -translate-x-full -translate-y-1/2 flex-col gap-1 sm:flex">
          {Array.from({ length: 5 }).map((_, index) => (
            <span key={index} className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
          ))}
        </div>
        <div className="pointer-events-none absolute -right-1 top-1/2 hidden translate-x-full -translate-y-1/2 flex-col gap-1 sm:flex">
          {Array.from({ length: 5 }).map((_, index) => (
            <span key={index} className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
          ))}
        </div>
      <div className="relative grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[1.25rem] border-2 border-slate-950 bg-white shadow-[inset_0_0_28px_rgba(15,23,42,0.25),0_12px_30px_rgba(15,23,42,0.48)]">
        {/* Subtle Poké Ball arena center watermark */}
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-28 w-28 -translate-x-1/2 -translate-y-1/2 opacity-[0.14]"
        >
          <circle cx="50" cy="50" r="44" fill="none" stroke="#0f172a" strokeWidth="6" />
          <line x1="6" y1="50" x2="94" y2="50" stroke="#0f172a" strokeWidth="6" />
          <circle cx="50" cy="50" r="14" fill="#f8fafc" stroke="#0f172a" strokeWidth="6" />
        </svg>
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

            let bgClass = isLight
              ? "bg-[linear-gradient(135deg,#f8fafc,#dbeafe)]"
              : "bg-[linear-gradient(135deg,#2563eb,#1e40af)]";
            if (isLastMove) {
              bgClass = isLight ? "bg-red-100" : "bg-red-500/80";
            }
            if (isSelected) {
              bgClass = "bg-sky-300";
            }
            if (isChecked) {
              bgClass = "bg-red-600 animate-pulse";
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

        {attackCutScene && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-[1.25rem] bg-slate-950/55 backdrop-blur-[2px]">
            <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-red-600/70 via-red-500/25 to-transparent animate-cutscene-slash-left" />
            <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-blue-600/70 via-blue-500/25 to-transparent animate-cutscene-slash-right" />
            <div className="absolute left-1/2 top-1/2 h-1 w-[115%] -translate-x-1/2 -translate-y-1/2 rotate-[-8deg] bg-amber-200 shadow-[0_0_18px_rgba(253,224,71,0.95),0_0_40px_rgba(248,113,113,0.75)] animate-cutscene-flash" />
            <div className="relative flex w-[92%] items-center justify-between px-2">
              <div className="flex w-[42%] animate-cutscene-attacker items-center justify-center rounded-full border-2 border-red-300/80 bg-[radial-gradient(circle,#fff7ed_0%,#dc2626_55%,#450a0a_100%)] p-1 shadow-[0_0_30px_rgba(248,113,113,0.85)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getPokemonSpriteUrl(attackCutScene.attackerPokemonId)}
                  alt={getPokemonName(attackCutScene.attackerPokemonId)}
                  className="h-24 w-24 object-contain drop-shadow-[0_12px_12px_rgba(15,23,42,0.65)] sm:h-32 sm:w-32"
                />
              </div>
              <div className="absolute left-1/2 z-10 -translate-x-1/2 rounded-full border-2 border-amber-200 bg-slate-950 px-3 py-1 text-[10px] font-black uppercase tracking-[0.24em] text-amber-300 shadow-[0_0_18px_rgba(252,211,77,0.8)] animate-cutscene-impact">
                Critical!
              </div>
              <div className="flex w-[42%] animate-cutscene-defender items-center justify-center rounded-full border-2 border-blue-300/80 bg-[radial-gradient(circle,#eff6ff_0%,#2563eb_55%,#172554_100%)] p-1 shadow-[0_0_30px_rgba(96,165,250,0.85)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getPokemonSpriteUrl(attackCutScene.defenderPokemonId)}
                  alt={getPokemonName(attackCutScene.defenderPokemonId)}
                  className="h-24 w-24 object-contain drop-shadow-[0_12px_12px_rgba(15,23,42,0.65)] sm:h-32 sm:w-32"
                />
              </div>
            </div>
          </div>
        )}

        {/* Pawn Promotion Picker Overlay */}
        {pendingPromotion && playerColor && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xs rounded-2xl border border-amber-400/50 bg-slate-900 p-4 text-center shadow-2xl">
              <h3 className="mb-3 text-sm font-bold text-amber-300">
                Choose Evolution (Promotion)
              </h3>
              <div className="grid grid-cols-4 gap-2">
                {PROMOTION_OPTIONS.map((pieceKey) => {
                  const cfg = playerColor === "w" ? whiteConfig : blackConfig;
                  const pid = cfg[pieceKey];
                  return (
                    <button
                      key={pieceKey}
                      type="button"
                      onClick={() => {
                        const { from, to } = pendingPromotion;
                        setPendingPromotion(null);
                        onMove(from, to, pieceKey);
                      }}
                      className="flex flex-col items-center rounded-xl border border-slate-700 bg-slate-800 p-2 transition hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-400/15"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getPokemonSpriteUrl(pid)}
                        alt={getPokemonName(pid)}
                        className="h-12 w-12 object-contain"
                      />
                      <span className="mt-1 text-xs font-bold text-white">
                        {PIECE_META[pieceKey].name}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
