import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

let browserClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in chess-next-scaffold/.env.local"
    );
  }
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey);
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
