/* eslint-disable */
"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * CustomizePage – Placeholder page for piece customization.
 *
 * Behaviour:
 *   • Renders a static “Coming Soon” page.
 *   • Provides a link back to the lobby.
 *   • No Pokémon assets or elaborate UI – this is a stub for the
 *     future customization flow (AC‑8).
 */
export default function CustomizePage() {
  return (
    <section
      className="max-w-[80rem] mx-auto py-12 px-4 sm:px-6 text-center"
      aria-label="Customize pieces"
    >
      <h2 className="text-4xl font-bold text-primary mb-4">
        Customize Pieces
      </h2>

      <p className="text-muted-text mb-8">
        This feature is coming soon. Stay tuned for Pokémon‑based piece
        customization!
      </p>

      <div className="bg-surface/50 rounded border border-border-light p-8 max-w-md mx-auto">
        <p className="text-center text-sm text-muted-text">
          <strong>Coming Soon</strong> – Custom piece design and coloring
          will be available in a future release.
        </p>
      </div>

      <div className="mt-8">
        <Link
          href="/"
          className="rounded border border-primary px-4 py-2 text-primary hover:bg-primary-hover focus-visible-ring focus:outline-none"
        >
          Return to lobby
        </Link>
      </div>
    </section>
  );
}