"use client";

import Link from "next/link";
import { FC, useState } from "react";

/**
 * Header – top-level navigation shell for the lobby/routing area.
 *
 * Renders:
 *   • Skip-to-content link (keyboard accessible)
 *   • Primary CTAs: Create Game, Join Game, Customize Pieces
 *   • Auth‑state aware links (sign‑in / sign‑out handled by @supabase/ssr elsewhere)
 *
 * All interactive elements are `'use client'` and receive focus rings via the
 * `.focus-visible-ring()` SCSS mixin defined in `src/styles/_mixins.scss`.
 */
export const Header: FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 bg-surface/80 backdrop-blur-sm border-b border-border-light"
    >
      <div className="max-w-[80rem] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between sm:flex-row sm:items-center sm:justify-start">

        {/* Skip to content link – keyboard focusable, visually hidden until focused */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:focus-visible-ring focus-outline-none"
        >
          Skip to main content
        </a>

        {/* Left‑aligned navigation area */}
        <nav className="hidden sm:block">
          <ul className="flex gap-6 text-muted-text">
            <li>
              <Link
                href="/"
                className={`
                  text-muted-text hover:text-primary
                  transition-colors
                  focus-visible-ring
                `}
                passHref
              >
                Home
              </Link>
            </li>
            <li>
              <Link
                href="/games/new"
                className={`
                  text-muted-text hover:text-primary
                  transition-colors
                  focus-visible-ring
                `}
                passHref
              >
                Create Game
              </Link>
            </li>
            <li>
              <Link
                href="/join"
                className={`
                  text-muted-text hover:text-primary
                  transition-colors
                  focus-visible-ring
                `}
                passHref
              >
                Join Game
              </Link>
            </li>
            <li>
              <Link
                href="/customize"
                className={`
                  text-muted-text hover:text-primary
                  transition-colors
                  focus-visible-ring
                `}
                passHref
              >
                Customize Pieces
              </Link>
            </li>
          </ul>
        </nav>

        {/* Right‑aligned CTA / auth area – collapsed on mobile */}
        <div className="flex items-center gap-4 sm:hidden">
          {/* Mobile menu button */}
          <button
            onClick={() => setIsMenuOpen(true)}
            aria-label="Open navigation menu"
            className="focus-visible-ring"
          >
            ☰
          </button>

          {/* Mobile menu – hidden by default, shown when opened */}
          {isMenuOpen && (
            <ul
              role="menu"
              className="fixed top-0 left-0 right-0 bottom-0 bg-surface/95 z-10 flex flex-col p-6 gap-4 text-lg"
            >
              <li>
                <Link
                  href="/"
                  className="focus-visible-ring"
                  passHref
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/games/new"
                  className="focus-visible-ring"
                  passHref
                >
                  Create Game
                </Link>
              </li>
              <li>
                <Link
                  href="/join"
                  className="focus-visible-ring"
                  passHref
                >
                  Join Game
                </Link>
              </li>
              <li>
                <Link
                  href="/customize"
                  className="focus-visible-ring"
                  passHref
                >
                  Customize Pieces
                </Link>
              </li>
            </ul>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;