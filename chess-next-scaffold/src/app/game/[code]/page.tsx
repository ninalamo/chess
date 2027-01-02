"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Chess } from "chess.js";
import { ArrowLeft, Check, Copy, Play } from "lucide-react";
import { ChessBoard } from "@/components/ChessBoard";
import { PokemonPicker } from "@/components/PokemonPicker";
import { getOrCreatePlayerId, getSupabaseClient } from "@/lib/supabase";
import type { GameRecord, GameStatus, PieceConfig, PlayerColor } from "@/types/game";

function computeNextStatus(chess: Chess): GameStatus {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isDraw()) return "draw";
  return "active";
}

function GameRoomContent() {
  const params = useParams<{ code: string }>();
  const roomCode = (params?.code ?? "").toUpperCase();

  const [game, setGame] = useState<GameRecord | null>(null);
  const [playerId, setPlayerId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPlayerId(getOrCreatePlayerId());
  }, []);

  useEffect(() => {
    if (!roomCode) return;

    let isMounted = true;
    const supabase = getSupabaseClient();

    async function loadRoom() {
      setIsLoading(true);
      setError(null);
      const { data, error: fetchError } = await supabase
        .from("games")
        .select("*")
        .eq("room_code", roomCode)
        .maybeSingle();

      if (!isMounted) return;

      if (fetchError) {
        setError(fetchError.message);
      } else if (!data) {
        setError(`Room "${roomCode}" not found.`);
      } else {
        setGame(data as GameRecord);
      }
      setIsLoading(false);
    }

    loadRoom();

    const channel = supabase
      .channel(`game-room-${roomCode}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "games",
          filter: `room_code=eq.${roomCode}`,
        },
        (payload) => {
          setGame(payload.new as GameRecord);
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [roomCode]);

  const playerColor: PlayerColor | null = useMemo(() => {
    if (!game || !playerId) return null;
    if (game.white_player_id === playerId) return "w";
    if (game.black_player_id === playerId) return "b";
    return null;
  }, [game, playerId]);

  const chessInstance = useMemo(() => {
    const c = new Chess();
    if (game?.fen) {
      try {
        c.load(game.fen);
      } catch {
        // Keep starting position
      }
    }
    return c;
  }, [game?.fen]);

  const isMyTurn =
    Boolean(game) &&
    game?.status === "active" &&
    playerColor !== null &&
    game.turn === playerColor;

  const bothPlayersJoined = Boolean(
    game?.white_player_id && game?.black_player_id
  );

  const statusText = useMemo(() => {
    if (!game) return "";
    if (game.status === "waiting") {
      return bothPlayersJoined
        ? "Both players ready — waiting for Host to start!"
        : "Waiting for opponent to join…";
    }
    if (game.status === "checkmate") {
      const winner = game.turn === "w" ? "Black" : "White";
      return `Checkmate! ${winner} wins!`;
    }
    if (game.status === "stalemate") return "Stalemate! It's a draw.";
    if (game.status === "draw") return "Draw!";

    const turnLabel = game.turn === "w" ? "White's Turn" : "Black's Turn";
    if (chessInstance.inCheck()) {
      return `${turnLabel} — Check!`;
    }
    return turnLabel;
  }, [game, chessInstance]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleMove = async (from: string, to: string, promotion?: string) => {
    if (!game || !isMyTurn) return;
    setError(null);

    const nextChess = new Chess(game.fen);
    const moveResult = nextChess.move({
      from,
      to,
      promotion: promotion ?? "q",
    });

    if (!moveResult) {
      return;
    }

    const nextStatus = computeNextStatus(nextChess);
    const nextTurn: PlayerColor = nextChess.turn();
    const nextFen = nextChess.fen();
    const lastMove = { from, to };

    // Optimistic update
    setGame({
      ...game,
      fen: nextFen,
      turn: nextTurn,
      status: nextStatus,
      last_move: lastMove,
    });

    const supabase = getSupabaseClient();
    const { error: updateError } = await supabase
      .from("games")
      .update({
        fen: nextFen,
        turn: nextTurn,
        status: nextStatus,
        last_move: lastMove,
      })
      .eq("id", game.id);

    if (updateError) {
      setError(updateError.message);
      // Roll back optimistic state on failure
      setGame(game);
    }
  };

  const handleRosterChange = async (nextConfig: PieceConfig) => {
    if (!game || !playerColor || game.status !== "waiting") return;
    setError(null);

    const field = playerColor === "w" ? "white_config" : "black_config";
    const previous = game;
    setGame({ ...game, [field]: nextConfig });

    const supabase = getSupabaseClient();
    const { error: updateError } = await supabase
      .from("games")
      .update({ [field]: nextConfig })
      .eq("id", game.id);

    if (updateError) {
      setError(updateError.message);
      setGame(previous);
    }
  };

  const handleStartGame = async () => {
    if (!game || playerColor !== "w" || !bothPlayersJoined) return;
    setError(null);

    const supabase = getSupabaseClient();
    const { error: updateError } = await supabase
      .from("games")
      .update({ status: "active" })
      .eq("id", game.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setGame({ ...game, status: "active" });
  };

  if (isLoading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading room {roomCode}…
        </p>
      </main>
    );
  }

  if (!game) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-base font-semibold text-red-600 dark:text-red-400">
          {error ?? "Game not found."}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lobby
        </Link>
      </main>
    );
  }

  const roleLabel =
    playerColor === "w"
      ? "You are White"
      : playerColor === "b"
      ? "You are Black"
      : "Spectating";

  return (
    <main className="relative min-h-screen w-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/75 px-4 py-2.5 backdrop-blur">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 transition hover:text-amber-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </Link>

          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-amber-400/30 bg-slate-950 px-3 py-1 font-mono text-sm font-bold tracking-[0.2em] text-amber-300">
              {roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Room Code
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status banner */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-semibold shadow-md ${
            game.status === "checkmate"
              ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
              : chessInstance.inCheck() && game.status === "active"
              ? "border-red-500/60 bg-red-950/70 text-red-200"
              : "border-slate-700/80 bg-slate-900/80 text-white"
          }`}
        >
          <span>{statusText}</span>
          <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-0.5 text-xs font-medium text-amber-200">
            {roleLabel}
            {isMyTurn ? " • Your move" : ""}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        {/* Pre-game waiting lobby with live roster editing */}
        {game.status === "waiting" && playerColor && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/75 p-4 backdrop-blur">
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-emerald-300">
                  White: {game.white_player_id ? "Joined" : "Waiting…"}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                    game.black_player_id
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-700 bg-slate-800 text-slate-400"
                  }`}
                >
                  Black: {game.black_player_id ? "Joined" : "Waiting…"}
                </span>
              </div>

              {playerColor === "w" ? (
                <button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!bothPlayersJoined}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-500 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-red-900/40 transition hover:from-red-500 hover:to-rose-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  Start Game
                </button>
              ) : (
                <span className="text-xs font-medium text-amber-300">
                  Edit your squad below — waiting for Host to start
                </span>
              )}
            </div>

            <PokemonPicker
              value={playerColor === "w" ? game.white_config : game.black_config}
              onChange={handleRosterChange}
              accentColor={playerColor === "w" ? "white" : "black"}
              title={`Edit Your ${playerColor === "w" ? "White" : "Black"} Squad`}
            />
          </div>
        )}

        {/* Interactive board */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3 shadow-2xl shadow-black/40 sm:p-4">
          <ChessBoard
            fen={game.fen}
            playerColor={playerColor}
            isMyTurn={isMyTurn}
            isInteractive={game.status === "active"}
            whiteConfig={game.white_config}
            blackConfig={game.black_config}
            lastMove={game.last_move}
            onMove={handleMove}
          />
        </div>
      </div>
    </main>
  );
}

export default function GameRoomPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Loading room…
          </p>
        </main>
      }
    >
      <GameRoomContent />
    </Suspense>
  );
}
