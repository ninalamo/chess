"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Coffee, Crown, LogIn, Play, Sparkles } from "lucide-react";
import { PokemonPicker } from "@/components/PokemonPicker";
import {
  DEFAULT_WHITE_CONFIG,
  getPokemonSpriteUrl,
} from "@/lib/pokemon";
import {
  getPlayerAlias,
  getSupabaseClient,
  getServerPlayerIdentity,
  setPlayerAlias,
} from "@/lib/supabase";
import type { PieceConfig } from "@/types/game";

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [alias, setAlias] = useState(() => getPlayerAlias());
  const [teamConfig, setTeamConfig] = useState<PieceConfig>(DEFAULT_WHITE_CONFIG);
  const [showCustomizer, setShowCustomizer] = useState(true);
  const [showSupport, setShowSupport] = useState(false);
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
    async function findActiveGame() {
      try {
        const playerId = await getServerPlayerIdentity();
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
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "end", gameId: activeGame.id }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not end game.");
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

  const handleLeaveActiveGame = async () => {
    if (!activeGame || activeGame.isHost) return;
    setError(null);
    setIsBusy(true);
    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "leave", gameId: activeGame.id }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not leave game.");
        return;
      }
      setActiveGame(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not leave game. Try again."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleHostGame = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "create",
          whiteConfig: teamConfig,
          teamConfig,
        }),
      });
      const result = (await response.json()) as { roomCode?: string; error?: string };
      if (!response.ok || !result.roomCode) {
        setError(result.error ?? "Could not create room.");
        return;
      }
      router.push(`/game/${result.roomCode}`);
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
      const response = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "join",
          roomCode: normalized,
          teamConfig,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not join room.");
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
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#f5f5f7] text-[#1d1d1f]">
      <div className="mx-auto flex w-full max-w-[68rem] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
        <header className="flex items-center justify-between rounded-[1.25rem] border border-white/80 bg-white/80 px-4 py-3 shadow-[0_8px_30px_rgba(15,23,42,0.06)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm">
              <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden="true">
                <path d="M4 32a28 28 0 0 1 56 0H4z" fill="#E3350D" />
                <path d="M4 32a28 28 0 0 0 56 0H4z" fill="#FFFFFF" />
                <rect x="4" y="29" width="56" height="6" fill="#232323" />
                <circle cx="32" cy="32" r="9" fill="#232323" />
                <circle cx="32" cy="32" r="5" fill="#FFFFFF" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#1d1d1f] sm:text-xl">
                Pokémon Chess
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Online Gym Arena
              </p>
            </div>
          </div>
          <div className="flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-[#f5f5f7] px-3 text-xs font-semibold text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-[#E3350D]" />
            PvP
          </div>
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-slate-200 bg-white px-4 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.06)]">
            <div>
              <p className="text-xs font-bold text-[#E3350D]">
                {activeGame.status === "active"
                  ? "Battle in Progress"
                  : "Waiting Room Open"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Room{" "}
                <span className="font-mono font-bold tracking-widest text-[#1d1d1f]">
                  {activeGame.room_code}
                </span>{" "}
                is still {activeGame.status}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeGame.isHost ? (
                <button
                  type="button"
                  onClick={handleEndActiveGame}
                  disabled={isBusy}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#f5f5f7] px-4 text-sm font-bold text-slate-700 disabled:opacity-50"
                >
                  End Game
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLeaveActiveGame}
                  disabled={isBusy}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#f5f5f7] px-4 text-sm font-bold text-slate-700 disabled:opacity-50"
                >
                  Leave Game
                </button>
              )}
              <Link
                href={`/game/${activeGame.room_code}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#1d1d1f] px-4 text-sm font-bold text-white"
              >
                <Play className="h-4 w-4" />
                Return to Game
              </Link>
            </div>
          </div>
        )}

        {/* Trainer Name / Alias */}
        <section className="flex w-full flex-col gap-1.5 rounded-[1.25rem] border border-white/80 bg-white px-4 py-3.5 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
          <label
            htmlFor="trainer-alias"
            className="text-xs font-semibold text-slate-500"
          >
            Trainer name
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
            className="w-full rounded-xl bg-[#f5f5f7] px-3 py-2.5 text-sm font-semibold text-[#1d1d1f] placeholder-slate-400 outline-none transition focus:bg-[#eeeeF2]"
          />
        </section>

        {/* Host & Join actions */}
        <section className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="relative min-h-[25rem] overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#79bde6] text-white shadow-[0_18px_50px_rgba(15,23,42,0.16)] sm:min-h-[28rem]">
            <div className="absolute inset-0 bg-[linear-gradient(145deg,rgba(174,223,238,0.92)_0%,rgba(126,194,226,0.82)_48%,rgba(255,246,183,0.6)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 h-[48%] origin-bottom -skew-y-3 bg-[linear-gradient(155deg,#70bc65_0%,#91cf72_52%,#c4d86f_100%)]" />
            <div className="absolute bottom-[20%] left-[-8%] h-[8rem] w-[58%] rotate-[8deg] rounded-[50%] bg-[rgba(67,139,84,0.26)] blur-[1px] sm:h-[10rem]" />
            <div className="absolute bottom-[17%] right-[-12%] h-[9rem] w-[56%] -rotate-[9deg] rounded-[50%] bg-[rgba(67,139,84,0.22)] sm:h-[11rem]" />

            <div className="absolute left-4 top-4 z-20 flex items-center gap-2 rounded-full border border-white/50 bg-[#1d1d1f]/75 px-3 py-1.5 backdrop-blur-sm sm:left-6 sm:top-6">
              <Crown className="h-4 w-4 text-[#f6c945]" />
              <span className="text-xs font-bold uppercase tracking-[0.18em]">
                Battle lobby
              </span>
            </div>

            <div className="absolute right-4 top-4 z-20 w-[12rem] rounded-2xl border-2 border-[#1d1d1f]/75 bg-[#f8f8f4] px-3 py-2 text-[#1d1d1f] shadow-[4px_5px_0_rgba(29,29,31,0.18)] sm:right-6 sm:top-6 sm:w-[13.5rem]">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black">Charizard</span>
                <span className="text-xs font-bold text-slate-500">Lv. 50</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full border border-slate-300 bg-slate-200">
                <div className="h-full w-[78%] rounded-full bg-[#56bd64]" />
              </div>
            </div>

            <div className="absolute bottom-[13.5rem] right-[8%] z-10 sm:bottom-[15rem] sm:right-[10%]">
              <div className="absolute left-1/2 top-[82%] h-5 w-[7rem] -translate-x-1/2 rounded-[50%] bg-[#2f5f3d]/35 blur-[2px]" />
              <img
                src={getPokemonSpriteUrl(6)}
                alt=""
                aria-hidden="true"
                className="battle-back-sprite relative h-[8.5rem] w-[8.5rem] object-contain drop-shadow-[0_12px_8px_rgba(15,23,42,0.24)] sm:h-[11rem] sm:w-[11rem]"
              />
            </div>

            <div className="absolute bottom-[5.5rem] left-[6%] z-10 sm:bottom-[6.5rem] sm:left-[9%]">
              <div className="absolute left-1/2 top-[82%] h-5 w-[6.5rem] -translate-x-1/2 rounded-[50%] bg-[#2f5f3d]/35 blur-[2px]" />
              <img
                src={getPokemonSpriteUrl(25)}
                alt=""
                aria-hidden="true"
                className="battle-front-sprite relative h-[7.5rem] w-[7.5rem] object-contain drop-shadow-[0_12px_8px_rgba(15,23,42,0.24)] sm:h-[9.5rem] sm:w-[9.5rem]"
              />
            </div>

            <div className="absolute bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-[#1d1d1f] via-[#1d1d1f]/95 to-[#1d1d1f]/20 px-5 pb-5 pt-12 sm:px-7">
              <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
                    Start a battle
                  </h2>
                  <p className="mt-1 max-w-md text-sm leading-6 text-slate-300">
                    Create a private arena, choose White, and invite a rival with
                    a six-character room code.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleHostGame}
                  disabled={isBusy}
                  className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#e3350d] px-5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(227,53,13,0.35)] transition hover:-translate-y-0.5 hover:bg-[#f04420] active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {isBusy ? "Creating Arena…" : "Host Game"}
                </button>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleJoinGame}
            className="flex flex-col justify-between rounded-[1.75rem] border border-white/80 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,0.08)] sm:p-6"
          >
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1b53ba]/10 text-[#1b53ba]">
                <LogIn className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-[#1d1d1f]">
                Join Game
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Enter a room code to join as Black.
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="PIKA99"
                className="mt-4 w-full rounded-2xl bg-[#f5f5f7] px-3 py-3 text-center font-mono text-lg font-bold uppercase tracking-[0.25em] text-[#1b53ba] placeholder-slate-400 outline-none transition focus:bg-[#eeeeF2]"
              />
            </div>
            <button
              type="submit"
              disabled={isBusy || joinCode.trim().length !== 6}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#1b53ba] px-4 text-sm font-bold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? "Joining Arena…" : "Join Game"}
            </button>
          </form>
        </section>

        {/* Sprite Customizer toggle + panel */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Team</p>
              <h2 className="text-lg font-bold text-[#1d1d1f]">Trainer Squad</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomizer((v) => !v)}
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#1b53ba] shadow-sm"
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

        <div className="fixed right-3 top-3 z-50 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
          {showSupport && (
            <div className="w-[calc(100vw-1.5rem)] max-w-[19rem] rounded-[1.25rem] border border-slate-200 bg-white p-3 shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#1B53BA]">
                  Support the project
                </p>
                <button
                  type="button"
                  onClick={() => setShowSupport(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f5f5f7] text-sm font-bold text-slate-500"
                  aria-label="Close support panel"
                >
                  ×
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/support-qr.png"
                alt="Support QR code for Nino Francisco Alamo"
                className="mx-auto h-48 w-48 rounded-xl border border-slate-200 bg-white object-contain p-2"
              />
              <p className="mt-2 text-center text-[11px] leading-4 text-slate-500">
                Scan to send a small tip for hosting and development.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowSupport((current) => !current)}
            aria-expanded={showSupport}
            className="flex min-h-11 items-center gap-2 rounded-full border border-white/80 bg-[#1d1d1f] px-3 py-2 text-xs font-bold text-white shadow-[0_12px_30px_rgba(15,23,42,0.18)] sm:px-4"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFCB05] text-[#232323]">
              <Coffee className="h-4 w-4" />
            </span>
            <span className="hidden sm:inline">
              Buy me a coffee or something...
            </span>
            <span className="sm:hidden">Support</span>
          </button>
        </div>
      </div>
    </main>
  );
}
