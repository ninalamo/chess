import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

let browserClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in chess-next-scaffold/.env.local"
    );
  }
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabasePublishableKey);
  }
  return browserClient;
}

const PLAYER_ID_KEY = "pokemon_chess_player_id";
const PLAYER_ALIAS_KEY = "pokemon_chess_player_alias";

export function getOrCreatePlayerId(): string {
  if (typeof window === "undefined") {
    return "";
  }
  const existing = window.localStorage.getItem(PLAYER_ID_KEY);
  if (existing) {
    return existing;
  }
  const id = crypto.randomUUID();
  window.localStorage.setItem(PLAYER_ID_KEY, id);
  return id;
}

export function getPlayerAlias(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(PLAYER_ALIAS_KEY) ?? "";
}

export function setPlayerAlias(alias: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PLAYER_ALIAS_KEY, alias.trim().slice(0, 20));
}

let playerIdentityPromise: Promise<string> | null = null;

export function getServerPlayerIdentity(): Promise<string> {
  if (typeof window === "undefined") {
    return Promise.resolve("");
  }
  if (!playerIdentityPromise) {
    playerIdentityPromise = fetch("/api/player", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not establish player identity.");
        const data = (await response.json()) as { playerId?: string };
        if (!data.playerId) throw new Error("Could not establish player identity.");
        return data.playerId;
      })
      .catch((error) => {
        playerIdentityPromise = null;
        throw error;
      });
  }
  return playerIdentityPromise;
}
