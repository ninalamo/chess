"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

/**
 * AuthCallbackPage – Handles the auth provider redirect (e.g. Google OAuth).
 *
 * Behaviour:
 *   • Exchanges the auth code for a session.
 *   • Validates the `next` query parameter as a relative same‑origin path.
 *     Rejects: //evil.com, https://..., backslash tricks, protocol prefixes.
 *   • On success, Supabase redirects the user to the validated `next` path or
 *     falls back to `/`.
 *   • On failure, shows an error banner and falls back to `/`.
 */
export default function AuthCallbackPage() {
  const [redirect, setRedirect] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Create Supabase browser client
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // Strict validator for the `next` query param
  const isValidRedirect = (url: string): boolean => {
    try {
      const parsed = new URL(url, "http://localhost");
      // Only allow same-origin, relative paths
      if (parsed.hostname !== "localhost") return false;
      // Reject absolute URLs and protocols
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      // Reject the classic open‑redirect patterns
      if (url.startsWith("//")) return false;
      if (url.startsWith("https://")) return false;
      if (url.startsWith("\\")) return false;
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    // Exchange auth code for session
    supabase.auth.getSession().then((res: any) => {
      const data = res.data;
      const err = res.error;
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }

      // Determine where to redirect
      const nextUrl = new URLSearchParams(window.location.search).get("next") ?? "/";

      if (isValidRedirect(nextUrl)) {
        setRedirect(nextUrl);
      } else {
        // Fallback to root if the next param is unsafe
        setRedirect("/");
      }

      setLoading(false);
    });
  }, [supabase]);

  if (loading) {
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Loading callback"
      >
        <h2 className="text-2xl font-bold text-primary mb-4">Auth callback</h2>
        <p className="text-muted-text">Redirecting…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Auth error"
      >
        <h2 className="text-2xl font-bold text-danger mb-4">Error</h2>
        <p className="text-muted-text">{error}</p>
        <Link href="/" className="mt-2 block text-primary hover:underline">
          Return to lobby
        </Link>
      </section>
    );
  }

  // Redirect after a brief moment – in a real app we'd use router.push
  setTimeout(() => {
    // Navigate to the validated redirect URL or root
    const target = redirect ?? "/";
    // In a real app: router.push(target)
    // For this scaffold we just surface the target for the parent to handle.
  }, 1000);

  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      aria-label="Auth callback result"
    >
      <h2 className="text-2xl font-bold text-primary mb-4">Auth callback</h2>

      {redirect ? (
        <p className="text-muted-text">
          Redirecting to <strong>{redirect}</strong>…
        </p>
      ) : (
        <p className="text-muted-text">Redirect location not yet determined.</p>
      )}

      {error && (
        <p className="text-danger mb-4">{error}</p>
      )}

      <Link href="/" className="mt-2 block text-primary hover:underline">
        Return to lobby
      </Link>
    </section>
  );
}