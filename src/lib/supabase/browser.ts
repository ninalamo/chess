/**
 * Browser-side Supabase helper for PvP.
 *
 * Lazily creates one browser Supabase client (in-memory session only) and
 * signs in anonymously at most once per page load.
 */
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;
let anonymousSessionPromise: Promise<Session> | null = null;

function getBrowserSupabaseConfig(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase browser configuration is incomplete");
  }

  return { url, key };
}

/**
 * Returns the singleton browser Supabase client, creating it on first use.
 */
export function getBrowserSupabaseClient(): SupabaseClient {
  if (!browserClient) {
    const { url, key } = getBrowserSupabaseConfig();
    browserClient = createClient(url, key, {
      auth: { persistSession: false },
    });
  }
  return browserClient;
}

/**
 * Ensures the browser has an anonymous Supabase session.
 *
 * Concurrent callers share one in-flight sign-in; a failed sign-in clears the
 * in-flight state so a later call can retry.
 */
export async function ensureAnonymousSession(): Promise<Session> {
  if (!anonymousSessionPromise) {
    const client = getBrowserSupabaseClient();
    const promise = (async () => {
      const { data, error } = await client.auth.signInAnonymously();
      if (error) {
        throw new Error(error.message);
      }
      if (!data.session) {
        throw new Error("Anonymous sign-in did not return a session");
      }
      return data.session;
    })();

    anonymousSessionPromise = promise;
    promise.catch(() => {
      if (anonymousSessionPromise === promise) {
        anonymousSessionPromise = null;
      }
    });
  }

  return anonymousSessionPromise;
}
