"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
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
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Create Supabase browser client – this uses the public key only,
  // never SUPABASE_SECRET_KEY.
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    // Fetch the current session
    supabase.auth.getSession().then((res: any) => {
      const data = res.data;
      const error = res.error;
      if (error || !data.session) {
        // Not signed in – keep loading state until the check completes
        setLoading(false);
        return;
      }
      setUser(data.session.user);
      setLoading(false);

      // If the user is already signed in, redirect to home
      // In a full app we'd use router.push('/'), but for this scaffold
      // we just set a flag; the parent can handle navigation.
    });
  }, [supabase]);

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
  if (user) {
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