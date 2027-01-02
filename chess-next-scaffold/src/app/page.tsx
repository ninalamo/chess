"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crown, LogIn, Play, Sparkles } from "lucide-react";
import { PokemonPicker } from "@/components/PokemonPicker";
import {
  DEFAULT_BLACK_CONFIG,
  DEFAULT_WHITE_CONFIG,
  generateRoomCode,
} from "@/lib/pokemon";
import { getOrCreatePlayerId, getSupabaseClient } from "@/lib/supabase";
import type { PieceConfig } from "@/types/game";

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [teamConfig, setTeamConfig] = useState<PieceConfig>(DEFAULT_WHITE_CONFIG);
  const [showCustomizer, setShowCustomizer] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<{
    id: string;
    room_code: string;
    status: string;
    isHost: boolean;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    const playerId = getOrCreatePlayerId();
    if (!playerId) return;

    async function findActiveGame() {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase
          .from("games")
          .select("id, room_code, status, white_player_id")
          .or(`white_player_id.eq.${playerId},black_player_id.eq.${playerId}`)
          .in("status", ["waiting", "active"])
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (mounted && data) {
          setActiveGame({
            id: data.id,
            room_code: data.room_code,
            status: data.status,
            isHost: data.white_player_id === playerId,
          });
        }
      } catch {
        // Silently ignore if Supabase isn't reachable yet
      }
    }

    void findActiveGame();
    return () => {
      mounted = false;
    };
  }, []);

  const handleEndActiveGame = async () => {
    if (!activeGame || !activeGame.isHost) return;
    setError(null);
    setIsBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { error: updateError } = await supabase
        .from("games")
        .update({ status: "draw" })
        .eq("id", activeGame.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }
      setActiveGame(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not end game. Try again."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleHostGame = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const supabase = getSupabaseClient();
      const playerId = getOrCreatePlayerId();
      const roomCode = generateRoomCode(6);

      const { error: insertError } = await supabase.from("games").insert({
        room_code: roomCode,
        status: "waiting",
        turn: "w",
        white_player_id: playerId,
        black_player_id: null,
        white_config: teamConfig,
        black_config: DEFAULT_BLACK_CONFIG,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      router.push(`/game/${roomCode}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create room. Try again."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = joinCode.trim().toUpperCase();
    if (normalized.length !== 6) {
      setError("Please enter a valid 6-character room code.");
      return;
    }

    setIsBusy(true);
    try {
      const supabase = getSupabaseClient();
      const playerId = getOrCreatePlayerId();

      const { data: game, error: fetchError } = await supabase
        .from("games")
        .select("*")
        .eq("room_code", normalized)
        .maybeSingle();

      if (fetchError) {
        setError(fetchError.message);
        return;
      }

      if (!game) {
        setError(`Room "${normalized}" was not found.`);
        return;
      }

      // Already seated? Allow rejoin ONLY for waiting/active sessions.
      if (
        game.white_player_id === playerId ||
        game.black_player_id === playerId
      ) {
        if (game.status !== "waiting" && game.status !== "active") {
          setError(
            `Room "${normalized}" has already ended (${game.status}) and cannot be rejoined.`
          );
          return;
        }
        router.push(`/game/${normalized}`);
        return;
      }

      if (game.status !== "waiting" || (game.white_player_id && game.black_player_id)) {
        setError(`Room "${normalized}" is already full or finished.`);
        return;
      }

      const updatePayload = game.white_player_id
        ? {
            black_player_id: playerId,
            black_config: teamConfig,
          }
        : {
            white_player_id: playerId,
            white_config: teamConfig,
          };

      const { error: updateError } = await supabase
        .from("games")
        .update(updatePayload)
        .eq("id", game.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      router.push(`/game/${normalized}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not join room. Try again."
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      {/* Subtle Poké-stadium ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[48rem] -translate-x-1/2 rounded-full bg-red-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 right-0 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative mx-auto flex w-full max-w-4xl flex-col gap-7 px-4 py-10 sm:px-6 sm:py-14">
        <header className="flex flex-col items-center text-center">
          {/* Minimalist Poké Ball emblem */}
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border-2 border-slate-700 bg-slate-900 shadow-[0_0_24px_rgba(239,68,68,0.28)]">
            <svg viewBox="0 0 64 64" className="h-10 w-10" aria-hidden="true">
              <path
                d="M4 32a28 28 0 0 1 56 0H4z"
                fill="#E3350D"
              />
              <path
                d="M4 32a28 28 0 0 0 56 0H4z"
                fill="#F8FAFC"
              />
              <rect x="4" y="29" width="56" height="6" fill="#0F172A" />
              <circle cx="32" cy="32" r="9" fill="#0F172A" />
              <circle cx="32" cy="32" r="5" fill="#F8FAFC" />
            </svg>
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Online PvP • Instant Rooms
          </div>
          <h1 className="bg-gradient-to-r from-white via-amber-100 to-amber-300 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl">
            Pokémon Chess
          </h1>
          <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-slate-400">
            Draft your Pokémon squad, share a 6-character room code, and battle
            live on the board in real time.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-3 text-sm text-red-200 backdrop-blur"
          >
            {error}
          </div>
        )}

        {activeGame && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-5 py-4 shadow-lg shadow-amber-950/30 backdrop-blur">
            <div>
              <p className="text-sm font-bold text-amber-200">
                {activeGame.status === "active"
                  ? "Battle in Progress"
                  : "Waiting Room Open"}
              </p>
              <p className="text-xs text-amber-100/80">
                Room{" "}
                <span className="font-mono font-bold tracking-widest">
                  {activeGame.room_code}
                </span>{" "}
                is still {activeGame.status}. Jump back in!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeGame.isHost && (
                <button
                  type="button"
                  onClick={handleEndActiveGame}
                  disabled={isBusy}
                  className="inline-flex items-center justify-center rounded-xl border border-red-400/50 bg-red-950/60 px-4 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-900/70 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  End Game
                </button>
              )}
              <Link
                href={`/game/${activeGame.room_code}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-md transition hover:from-amber-300 hover:to-yellow-400"
              >
                <Play className="h-4 w-4" />
                Return to Game
              </Link>
            </div>
          </div>
        )}

        {/* Host & Join actions */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-700/70 bg-slate-900/75 p-6 shadow-xl shadow-black/30 backdrop-blur">
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
                <Crown className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-white">Host Game</h2>
              <p className="mt-1.5 text-sm text-slate-400">
                Open a private arena, play as White with your custom Pokémon
                team, and share the 6-character code.
              </p>
            </div>
            <button
              type="button"
              onClick={handleHostGame}
              disabled={isBusy}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-red-600 to-rose-500 px-4 py-3 text-sm font-bold tracking-wide text-white shadow-lg shadow-red-900/40 transition hover:from-red-500 hover:to-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? "Creating Arena…" : "Host Game"}
            </button>
          </div>

          <form
            onSubmit={handleJoinGame}
            className="flex flex-col justify-between rounded-2xl border border-slate-700/70 bg-slate-900/75 p-6 shadow-xl shadow-black/30 backdrop-blur"
          >
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
                <LogIn className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-white">Join Game</h2>
              <p className="mt-1.5 text-sm text-slate-400">
                Enter your rival&apos;s 6-character room code to enter as Black.
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="PIKA99"
                className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2.5 text-center font-mono text-lg font-bold uppercase tracking-[0.25em] text-amber-200 placeholder-slate-600 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/30"
              />
            </div>
            <button
              type="submit"
              disabled={isBusy || joinCode.trim().length !== 6}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-4 py-3 text-sm font-bold tracking-wide text-white shadow-lg shadow-sky-900/40 transition hover:from-sky-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? "Joining Arena…" : "Join Game"}
            </button>
          </form>
        </section>

        {/* Sprite Customizer toggle + panel */}
        <section>
          <div className="mb-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => setShowCustomizer((v) => !v)}
              className="text-xs font-semibold text-amber-300/90 transition hover:text-amber-200"
            >
              {showCustomizer
                ? "Hide Trainer Squad Customizer"
                : "Customize Trainer Squad"}
            </button>
          </div>
          {showCustomizer && (
            <PokemonPicker
              value={teamConfig}
              onChange={setTeamConfig}
              title="Your Trainer Squad"
            />
          )}
        </section>
      </div>
    </main>
  );
}
