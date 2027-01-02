"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coffee, Crown, LogIn, Play, Sparkles } from "lucide-react";
import { PokemonPicker } from "@/components/PokemonPicker";
import {
  DEFAULT_BLACK_CONFIG,
  DEFAULT_WHITE_CONFIG,
  generateRoomCode,
} from "@/lib/pokemon";
import {
  getOrCreatePlayerId,
  getPlayerAlias,
  getSupabaseClient,
  setPlayerAlias,
} from "@/lib/supabase";
import type { PieceConfig } from "@/types/game";

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [alias, setAlias] = useState("");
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
    setAlias(getPlayerAlias());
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
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#f2f2f2] text-[#232323]">
      {/* Iconic pokemon.com top color bar */}
      <div className="flex h-2 w-full">
        <div className="flex-1 bg-[#E3350D]" />
        <div className="flex-1 bg-[#FFCB05]" />
        <div className="flex-1 bg-[#4DAD5B]" />
        <div className="flex-1 bg-[#30A7D7]" />
        <div className="flex-1 bg-[#1B53BA]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-none flex-col gap-4 px-3 py-5 sm:gap-6 sm:px-6 sm:py-12 lg:px-8">
        <header className="flex flex-col items-center rounded-2xl border-b-4 border-[#1B53BA] bg-white px-3 py-5 text-center shadow-md sm:px-6 sm:py-7">
          {/* Classic Poké Ball emblem */}
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#232323] bg-white shadow-sm">
            <svg viewBox="0 0 64 64" className="h-11 w-11" aria-hidden="true">
              <path d="M4 32a28 28 0 0 1 56 0H4z" fill="#E3350D" />
              <path d="M4 32a28 28 0 0 0 56 0H4z" fill="#FFFFFF" />
              <rect x="4" y="29" width="56" height="6" fill="#232323" />
              <circle cx="32" cy="32" r="9" fill="#232323" />
              <circle cx="32" cy="32" r="5" fill="#FFFFFF" />
            </svg>
          </div>

          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFCB05] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#232323]">
            <Sparkles className="h-3.5 w-3.5" />
            Online PvP Chess
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1B53BA] sm:text-5xl">
            Pokémon Chess
          </h1>
          <p className="mt-2 max-w-lg text-sm font-medium text-slate-600">
            Draft your Pokémon squad, share a 6-character room code, and battle
            live in the Gym Arena.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-xl border-2 border-[#E3350D] bg-red-50 px-4 py-3 text-sm font-semibold text-[#b91c1c]"
          >
            {error}
          </div>
        )}

        {activeGame && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-l-8 border-[#FFCB05] bg-[#313131] px-5 py-4 text-white shadow-md">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-wide text-[#FFCB05]">
                {activeGame.status === "active"
                  ? "Battle in Progress"
                  : "Waiting Room Open"}
              </p>
              <p className="text-xs text-slate-300">
                Room{" "}
                <span className="font-mono font-bold tracking-widest text-white">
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
                  className="inline-flex items-center justify-center rounded-lg bg-[#E3350D] px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  End Game
                </button>
              )}
              <Link
                href={`/game/${activeGame.room_code}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFCB05] px-4 py-2 text-sm font-extrabold text-[#232323] transition hover:bg-yellow-300"
              >
                <Play className="h-4 w-4" />
                Return to Game
              </Link>
            </div>
          </div>
        )}

        {/* Trainer Name / Alias */}
        <section className="flex w-full flex-col gap-1.5 rounded-2xl border-t-4 border-[#30A7D7] bg-white px-5 py-4 shadow-sm">
          <label
            htmlFor="trainer-alias"
            className="text-xs font-extrabold uppercase tracking-wider text-[#1B53BA]"
          >
            Your Trainer Name / Alias
          </label>
          <input
            id="trainer-alias"
            type="text"
            maxLength={20}
            value={alias}
            onChange={(e) => {
              setAlias(e.target.value);
              setPlayerAlias(e.target.value);
            }}
            placeholder="e.g. Ash, Misty, Red…"
            className="w-full rounded-lg border-2 border-slate-200 bg-[#f9f9f9] px-3 py-2 text-sm font-semibold text-[#232323] placeholder-slate-400 outline-none transition focus:border-[#30A7D7] focus:bg-white"
          />
        </section>

        {/* Host & Join actions */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border-t-4 border-[#E3350D] bg-white p-6 shadow-md">
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3350D]/10 text-[#E3350D]">
                <Crown className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-extrabold text-[#232323]">
                Host Game
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Open a private Gym Arena, play as White with your custom Pokémon
                team, and share the 6-character code.
              </p>
            </div>
            <button
              type="button"
              onClick={handleHostGame}
              disabled={isBusy}
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-[#E3350D] px-4 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? "Creating Arena…" : "Host Game"}
            </button>
          </div>

          <form
            onSubmit={handleJoinGame}
            className="flex flex-col justify-between rounded-2xl border-t-4 border-[#1B53BA] bg-white p-6 shadow-md"
          >
            <div>
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B53BA]/10 text-[#1B53BA]">
                <LogIn className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-extrabold text-[#232323]">
                Join Game
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter your rival&apos;s 6-character room code to enter as Black.
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="PIKA99"
                className="mt-3 w-full rounded-lg border-2 border-slate-200 bg-[#f9f9f9] px-3 py-2.5 text-center font-mono text-lg font-extrabold uppercase tracking-[0.25em] text-[#1B53BA] placeholder-slate-400 outline-none transition focus:border-[#1B53BA] focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={isBusy || joinCode.trim().length !== 6}
              className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-[#1B53BA] px-4 py-3 text-sm font-extrabold uppercase tracking-wide text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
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
              className="text-xs font-extrabold uppercase tracking-wider text-[#1B53BA] transition hover:text-[#E3350D]"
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

        <details className="group rounded-2xl border-t-4 border-[#FFCB05] bg-white shadow-md">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <span className="flex items-center gap-2 text-sm font-extrabold text-[#232323]">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FFCB05]/35 text-[#232323]">
                <Coffee className="h-5 w-5" />
              </span>
              Buy me a coffee or something...
            </span>
            <span className="rounded-full border border-slate-200 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 transition group-open:rotate-180">
              ▼
            </span>
          </summary>
          <div className="border-t border-slate-200 px-4 pb-4 pt-3 sm:px-5">
            <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-xl bg-[#f7f7f7] p-4 sm:flex-row sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/support-qr.png"
                alt="Support QR code for Nino Francisco Alamo"
                className="h-52 w-52 rounded-lg border-2 border-slate-200 bg-white object-contain p-2 sm:h-60 sm:w-60"
              />
              <div className="text-center sm:text-left">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#1B53BA]">
                  Support the project
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-700">
                  If you enjoy Pokémon Chess, you can send a small tip to help
                  cover hosting and development.
                </p>
                <p className="mt-3 text-xs text-slate-500">
                  Scan the QR with your supported mobile payment app.
                </p>
              </div>
            </div>
          </div>
        </details>
      </div>
    </main>
  );
}
