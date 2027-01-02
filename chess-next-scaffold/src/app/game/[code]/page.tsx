"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Chess, type Square } from "chess.js";
import { ArrowLeft, Check, Clock, Copy, Music, Play, Volume2, VolumeX } from "lucide-react";
import { ChessBoard } from "@/components/ChessBoard";
import { PokemonPicker } from "@/components/PokemonPicker";
import { getPokemonName, getPokemonSpriteUrl } from "@/lib/pokemon";
import {
  playCaptureSound,
  playCheckSound,
  playGameOverSound,
  playMoveSound,
  playPokemonCry,
  startBackgroundMusic,
  stopBackgroundMusic,
} from "@/lib/sound";
import { getOrCreatePlayerId, getPlayerAlias, getSupabaseClient } from "@/lib/supabase";
import type { GameRecord, GameStatus, PieceConfig, PieceKey, PlayerColor } from "@/types/game";

const TURN_SECONDS = 30;
const GRACE_SECONDS = 10;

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
  const [myAlias, setMyAlias] = useState<string>("");
  const [presentAliases, setPresentAliases] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(TURN_SECONDS);
  const [inGracePeriod, setInGracePeriod] = useState(false);
  const [presentPlayerIds, setPresentPlayerIds] = useState<string[]>([]);
  const [attackCutScene, setAttackCutScene] = useState<{
    attackerPokemonId: number;
    defenderPokemonId: number;
  } | null>(null);
  const autoMovedForFenRef = useRef<string | null>(null);
  const channelRef = useRef<ReturnType<
    ReturnType<typeof getSupabaseClient>["channel"]
  > | null>(null);

  useEffect(() => {
    return () => {
      stopBackgroundMusic();
    };
  }, []);

  const toggleMusic = () => {
    if (musicEnabled) {
      stopBackgroundMusic();
      setMusicEnabled(false);
    } else {
      startBackgroundMusic();
      setMusicEnabled(true);
    }
  };

  useEffect(() => {
    setPlayerId(getOrCreatePlayerId());
    setMyAlias(getPlayerAlias());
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
      .channel(`game-room-${roomCode}`, {
        config: {
          presence: {
            key: playerId || "spectator",
          },
        },
      })
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "games",
          filter: `room_code=eq.${roomCode}`,
        },
        (payload) => {
          const nextGame = payload.new as GameRecord;
          setGame(nextGame);
          const capture = nextGame.last_move;
          if (
            capture?.captured &&
            capture.attackerPokemonId &&
            capture.defenderPokemonId
          ) {
            setAttackCutScene({
              attackerPokemonId: capture.attackerPokemonId,
              defenderPokemonId: capture.defenderPokemonId,
            });
          }
        }
      )
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ alias?: string }>();
        setPresentPlayerIds(Object.keys(state));
        const aliases: Record<string, string> = {};
        for (const [id, entries] of Object.entries(state)) {
          const name = entries[0]?.alias?.trim();
          if (name) aliases[id] = name;
        }
        setPresentAliases(aliases);
      })
      .on("broadcast", { event: "timer_toggle" }, ({ payload }) => {
        const enabled = Boolean(
          (payload as { enabled?: boolean } | null)?.enabled
        );
        setTimerEnabled(enabled);
        if (enabled) {
          setSecondsLeft(TURN_SECONDS);
          setInGracePeriod(false);
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED" && playerId) {
          await channel.track({
            online_at: new Date().toISOString(),
            alias: myAlias || undefined,
          });
        }
      });

    channelRef.current = channel;

    return () => {
      isMounted = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [roomCode, playerId, myAlias]);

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

  const opponentId = useMemo(() => {
    if (!game || !playerColor) return null;
    return playerColor === "w" ? game.black_player_id : game.white_player_id;
  }, [game, playerColor]);

  const opponentLeft = Boolean(
    game &&
      (game.status === "waiting" || game.status === "active") &&
      bothPlayersJoined &&
      opponentId &&
      presentPlayerIds.length > 0 &&
      !presentPlayerIds.includes(opponentId)
  );

  const statusText = useMemo(() => {
    if (!game) return "";
    if (game.status === "waiting") {
      return bothPlayersJoined
        ? "Both Trainers Ready — Waiting for Host to start the battle!"
        : "Waiting for a rival Trainer to join the arena…";
    }
    if (game.status === "checkmate") {
      const winner = game.turn === "w" ? "Black" : "White";
      return `Checkmate! Trainer ${winner} wins the battle!`;
    }
    if (game.status === "stalemate") return "Stalemate! The battle ends in a draw.";
    if (game.status === "draw") return "Draw! Well fought, Trainers.";

    const turnLabel =
      game.turn === "w" ? "Trainer White's Turn" : "Trainer Black's Turn";
    if (chessInstance.inCheck()) {
      return `${turnLabel} — Check!`;
    }
    return turnLabel;
  }, [game, bothPlayersJoined, chessInstance]);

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
    const defendingPiece = nextChess.get(to as Square);
    const moveResult = nextChess.move({
      from,
      to,
      promotion: promotion ?? "q",
    });

    if (!moveResult) {
      return;
    }

    let captureDetails:
      | {
          captured: true;
          attackerPokemonId: number;
          defenderPokemonId: number;
        }
      | { captured: false } = { captured: false };

    if (moveResult.captured && defendingPiece) {
      const attackingConfig =
        moveResult.color === "w" ? game.white_config : game.black_config;
      const defendingConfig =
        defendingPiece.color === "w" ? game.white_config : game.black_config;
      const attackerPokemonId =
        attackingConfig[moveResult.piece as PieceKey];
      const defenderPokemonId =
        defendingConfig[defendingPiece.type as PieceKey];

      if (attackerPokemonId && defenderPokemonId) {
        captureDetails = {
          captured: true,
          attackerPokemonId,
          defenderPokemonId,
        };
        setAttackCutScene({
          attackerPokemonId,
          defenderPokemonId,
        });
      }
    }

    if (sfxEnabled) {
      const config = moveResult.color === "w" ? game.white_config : game.black_config;
      const movedPokemonId = config[moveResult.piece as PieceKey];
      if (movedPokemonId) {
        playPokemonCry(movedPokemonId);
      } else {
        playMoveSound();
      }

      if (nextChess.isCheckmate() || nextChess.isStalemate() || nextChess.isDraw()) {
        playGameOverSound();
      } else if (nextChess.inCheck()) {
        playCheckSound();
      } else if (moveResult.captured) {
        playCaptureSound();
      }
    }

    const nextStatus = computeNextStatus(nextChess);
    const nextTurn: PlayerColor = nextChess.turn();
    const nextFen = nextChess.fen();
    const lastMove = { from, to, ...captureDetails };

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

  // Reset turn timer whenever the board position or active turn changes
  useEffect(() => {
    setSecondsLeft(TURN_SECONDS);
    setInGracePeriod(false);
  }, [game?.fen, game?.status]);

  useEffect(() => {
    if (!attackCutScene) return;
    const timeout = window.setTimeout(() => {
      setAttackCutScene(null);
    }, 1100);
    return () => window.clearTimeout(timeout);
  }, [attackCutScene]);

  // Countdown tick while game is active and timer is enabled
  useEffect(() => {
    if (!game || game.status !== "active" || !timerEnabled) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (!inGracePeriod) {
          setInGracePeriod(true);
          return GRACE_SECONDS;
        }
        return 0;
      });
    }, 1000);

  return () => window.clearInterval(timer);
  }, [game, inGracePeriod, timerEnabled]);

  // Execute a random legal move when the grace period expires (active player only)
  useEffect(() => {
    if (
      !game ||
      game.status !== "active" ||
      !timerEnabled ||
      !isMyTurn ||
      !inGracePeriod ||
      secondsLeft > 0
    ) {
      return;
    }

    if (autoMovedForFenRef.current === game.fen) return;
    autoMovedForFenRef.current = game.fen;

    const c = new Chess(game.fen);
    const legalMoves = c.moves({ verbose: true });
    if (legalMoves.length === 0) return;

    const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    void handleMove(pick.from, pick.to, pick.promotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, timerEnabled, isMyTurn, inGracePeriod, secondsLeft]);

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
        <p className="text-base font-semibold text-red-400">
          {error ?? "Game not found."}
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lobby
        </Link>
      </main>
    );
  }

  if (game.status !== "waiting" && game.status !== "active") {
    return (
      <main className="relative flex min-h-screen w-full items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 text-center text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900/80 p-8 shadow-2xl">
          <h1 className="text-2xl font-extrabold text-amber-300">
            Arena Closed
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Room{" "}
            <span className="font-mono font-bold tracking-widest text-white">
              {roomCode}
            </span>{" "}
            has ended ({game.status}) and can no longer be accessed.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:from-red-500 hover:to-rose-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Lobby
          </Link>
        </div>
      </main>
    );
  }

  const roleLabel =
    playerColor === "w"
      ? "Trainer White"
      : playerColor === "b"
      ? "Trainer Black"
      : "Spectator";

  const myColor: PlayerColor = playerColor === "b" ? "b" : "w";
  const oppColor: PlayerColor = myColor === "w" ? "b" : "w";
  const myKingId =
    myColor === "w" ? game.white_config.k : game.black_config.k;
  const oppKingId =
    oppColor === "w" ? game.white_config.k : game.black_config.k;
  const isOppTurn = game.status === "active" && game.turn === oppColor;

  const myDisplayName =
    myAlias.trim() ||
    (playerColor === "w"
      ? "Trainer White"
      : playerColor === "b"
      ? "Trainer Black"
      : "Spectator");
  const oppDisplayName =
    (opponentId && presentAliases[opponentId]) ||
    (oppColor === "w" ? "Trainer White" : "Trainer Black");

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.38),transparent_28%),linear-gradient(145deg,#071b3d_0%,#172554_42%,#020617_100%)] px-4 py-6 text-slate-100 sm:px-6 sm:py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] opacity-30"
        style={{
          backgroundImage:
            "linear-gradient(90deg,rgba(255,255,255,.06)_1px,transparent_1px),linear-gradient(rgba(255,255,255,.06)_1px,transparent_1px)",
          backgroundSize: "3rem 3rem",
        }}
      />
      {/* Stadium spotlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-[12%] h-[32rem] w-72 -rotate-12 rounded-full bg-red-500/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-[12%] h-[32rem] w-72 rotate-12 rounded-full bg-blue-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[35%] h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/5 bg-blue-500/10 blur-2xl"
      />
      <div className="relative mx-auto flex w-full max-w-[120rem] flex-col gap-4">
        {/* Stadium scoreboard header */}
        <div className="flex items-center justify-center">
          <div className="inline-flex items-center gap-3 rounded-xl border-2 border-slate-200/90 bg-gradient-to-r from-red-600 via-slate-950 to-blue-700 px-5 py-2 text-[11px] font-extrabold uppercase tracking-[0.22em] text-white shadow-[0_8px_30px_rgba(0,0,0,0.55)]">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.95)]" />
            Pokémon Gym Stadium
            <span className="rounded bg-white px-1.5 py-0.5 text-[9px] tracking-widest text-slate-950">
              Live
            </span>
          </div>
        </div>
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/75 px-4 py-2.5 backdrop-blur">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 transition hover:text-amber-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Lobby
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {playerColor === "w" ? (
              <button
                type="button"
                onClick={() => {
                  const next = !timerEnabled;
                  setTimerEnabled(next);
                  if (next) {
                    setSecondsLeft(TURN_SECONDS);
                    setInGracePeriod(false);
                  }
                  void channelRef.current?.send({
                    type: "broadcast",
                    event: "timer_toggle",
                    payload: { enabled: next },
                  });
                }}
                title={timerEnabled ? "Disable turn timer" : "Enable turn timer"}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  timerEnabled
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {timerEnabled ? "Timer On" : "Timer Off"}
              </button>
            ) : (
              <span
                title="Only the Host can toggle the timer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs font-semibold text-slate-400"
              >
                <Clock className="h-3.5 w-3.5" />
                {timerEnabled ? "Timer On" : "Timer Off"}
              </span>
            )}
            <button
              type="button"
              onClick={toggleMusic}
              title={musicEnabled ? "Mute music" : "Play music"}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                musicEnabled
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              {musicEnabled ? "Music On" : "Music Off"}
            </button>
            <button
              type="button"
              onClick={() => setSfxEnabled((v) => !v)}
              title={sfxEnabled ? "Mute move sounds" : "Enable move sounds"}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              {sfxEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" />
              )}
              SFX
            </button>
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
            chessInstance.inCheck() && game.status === "active"
              ? "border-red-500/60 bg-red-950/70 text-red-200"
              : "border-slate-700/80 bg-slate-900/80 text-white"
          }`}
        >
          <span>{statusText}</span>
          <div className="flex flex-wrap items-center gap-2">
            {game.status === "active" && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                  !timerEnabled
                    ? "border-slate-700 bg-slate-800 text-slate-400"
                    : inGracePeriod
                    ? "animate-pulse border-red-400 bg-red-600/30 text-red-100"
                    : secondsLeft <= 10
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-800 text-slate-200"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {!timerEnabled
                  ? "No Limit"
                  : inGracePeriod
                  ? `Grace +${secondsLeft}s`
                  : `${secondsLeft}s`}
              </span>
            )}
            <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-0.5 text-xs font-medium text-amber-200">
              {roleLabel}
              {isMyTurn ? " • Your move" : ""}
            </span>
          </div>
        </div>

        {opponentLeft && (
          <div
            role="alert"
            className="rounded-xl border border-amber-400/60 bg-amber-950/70 px-4 py-2.5 text-center text-xs font-semibold text-amber-200"
          >
            Your opponent left the arena — waiting for them to rejoin…
          </div>
        )}

        {game.status === "active" && timerEnabled && inGracePeriod && (
          <div
            role="alert"
            className="animate-pulse rounded-xl border border-red-400/60 bg-red-950/75 px-4 py-2 text-center text-xs font-bold text-red-200"
          >
            {isMyTurn
              ? `Time's up! You have ${secondsLeft}s left before a random move is played for you.`
              : `Opponent's time is up — ${secondsLeft}s grace period remaining.`}
          </div>
        )}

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

        {/* Gym Battle Court: Opponent HUD + Board + Player HUD */}
        <div className="relative flex flex-col gap-3 rounded-[2rem] border-2 border-slate-200/90 bg-[linear-gradient(145deg,rgba(30,64,175,0.92),rgba(15,23,42,0.96)_55%,rgba(30,64,175,0.92))] p-3 shadow-[0_0_0_5px_rgba(220,38,38,0.42),0_24px_70px_rgba(0,0,0,0.72)] backdrop-blur sm:p-5">
          <div className="pointer-events-none absolute inset-x-16 top-0 h-1 rounded-b-full bg-gradient-to-r from-red-500 via-amber-300 to-blue-500 shadow-[0_0_16px_rgba(252,211,77,0.7)]" />
          <div className="pointer-events-none absolute left-3 top-1/2 hidden -translate-y-1/2 flex-col gap-2 md:flex">
            {Array.from({ length: 6 }).map((_, index) => (
              <span key={index} className="h-1.5 w-1.5 rounded-full bg-white/70 shadow-[0_0_7px_rgba(255,255,255,0.8)]" />
            ))}
          </div>
          <div className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 flex-col gap-2 md:flex">
            {Array.from({ length: 6 }).map((_, index) => (
              <span key={index} className="h-1.5 w-1.5 rounded-full bg-white/70 shadow-[0_0_7px_rgba(255,255,255,0.8)]" />
            ))}
          </div>
          <div className="absolute left-1/2 top-2 z-10 -translate-x-1/2 rounded-b-lg border border-t-0 border-slate-300/70 bg-slate-950/90 px-3 py-1 text-[9px] font-black uppercase tracking-[0.28em] text-amber-300 shadow-lg">
            Main Court
          </div>
          {/* Opponent Trainer Battle Card */}
          <div
            className={`mt-5 flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2 transition ${
              isOppTurn
                ? "border-amber-300 bg-[linear-gradient(90deg,rgba(251,191,36,0.24),rgba(15,23,42,0.94))] shadow-[0_0_24px_rgba(251,191,36,0.28)]"
                : "border-red-400/50 bg-[linear-gradient(90deg,rgba(220,38,38,0.18),rgba(15,23,42,0.94))]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPokemonSpriteUrl(oppKingId)}
                alt={getPokemonName(oppKingId)}
                className="h-10 w-10 rounded-full border border-slate-700 bg-slate-800 object-contain p-0.5"
              />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-white">
                  {oppDisplayName}
                </p>
                <p className="text-[11px] text-slate-400">
                  Leader: {getPokemonName(oppKingId)}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isOppTurn
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {isOppTurn ? "Thinking…" : "Waiting"}
            </span>
          </div>

          {/* Interactive board */}
          <ChessBoard
            fen={game.fen}
            playerColor={playerColor}
            isMyTurn={isMyTurn}
            isInteractive={game.status === "active"}
            whiteConfig={game.white_config}
            blackConfig={game.black_config}
            lastMove={game.last_move}
            onMove={handleMove}
            attackCutScene={attackCutScene}
          />

          {/* Player Trainer Battle Card */}
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2 transition ${
              isMyTurn
                ? "border-emerald-300 bg-[linear-gradient(90deg,rgba(16,185,129,0.22),rgba(15,23,42,0.94))] shadow-[0_0_24px_rgba(16,185,129,0.28)]"
                : "border-blue-400/50 bg-[linear-gradient(90deg,rgba(59,130,246,0.18),rgba(15,23,42,0.94))]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPokemonSpriteUrl(myKingId)}
                alt={getPokemonName(myKingId)}
                className="h-10 w-10 rounded-full border border-slate-700 bg-slate-800 object-contain p-0.5"
              />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-white">
                  {myDisplayName} (You)
                </p>
                <p className="text-[11px] text-slate-400">
                  Leader: {getPokemonName(myKingId)}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isMyTurn
                  ? "bg-emerald-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {isMyTurn ? "Your Move!" : "Standby"}
            </span>
          </div>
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
