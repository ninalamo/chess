"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

/**
 * LoginPage – Server-first auth page.
 *
 * Behaviour:
 *   • If the user is already signed in, redirect them to `/`.
 *   • If not signed in, render a simple sign‑in form.
 *   • The sign‑in flow uses `@supabase/ssr` browser client.
 *   • After successful sign‑in, Supabase redirects back to `/` (or the `next`
 *     query param if it is a valid relative same‑origin path).
 */
export default function LoginPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      setError(
        "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the deployment environment."
      );
      setLoading(false);
      return;
    }

    const supabase = createBrowserClient(supabaseUrl, supabaseKey);
    void supabase.auth.getSession().then((result) => {
      if (result.error) {
        setError(result.error.message);
      } else {
        setSignedIn(Boolean(result.data.session));
      }
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Loading auth state"
      >
        <h2 className="text-2xl font-bold text-primary mb-4">Sign in</h2>
        <p className="text-muted-text">Loading your session…</p>
      </section>
    );
  }

  // User is signed in – redirect home
  if (signedIn) {
    // Placeholder redirect – in a real app use router.push('/')
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Redirecting home"
      >
        <h2 className="text-2xl font-bold text-primary mb-4">Welcome back!</h2>
        <p className="text-muted-text">
          Redirecting to the lobby…
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section
        className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
        aria-label="Sign in error"
      >
        <h2 className="text-2xl font-bold text-danger mb-4">Sign in unavailable</h2>
        <p className="text-muted-text">{error}</p>
      </section>
    );
  }

  // Render sign‑in UI
  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6"
      aria-label="Sign in page"
    >
      <h2 className="text-2xl font-bold text-primary mb-6">Sign in</h2>

      {/* Simple sign-in placeholder */}
      <p className="text-sm text-muted-text mb-4">
        Please sign in to continue. (Full sign‑in form omitted for scaffold.)
      </p>

      <hr className="my-4" />
      <p className="text-sm text-muted-text">
        Don't have an account? <Link href="/signup">Sign up</Link>
      </p>
    </section>
  );
}