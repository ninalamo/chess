"use client";

import { useState, useCallback, useEffect } from "react";

/**
 * CopyInviteButton – Copies a game‑invite URL to the clipboard.
 *
 * Props:
 *   - url:      The URL to copy (default: current page origin + /join/[token]).
 *   - onCopy:   Optional callback invoked after a successful copy.
 *   - onError:  Optional callback invoked if the copy fails.
 *
 * Behaviour:
 *   • On click, attempts to copy `url` via the native Clipboard API.
 *   • Shows an aria-live announcement ("Copied to clipboard" / "Copy failed").
 *   • Gracefully falls back if the Clipboard API is unavailable or the
 *     copy operation fails.
 */
interface CopyInviteButtonProps {
  url?: string;
  onCopy?: () => void;
  onError?: (error: Error) => void;
}

export default function CopyInviteButton({
  url: providedUrl,
  onCopy,
  onError,
}: CopyInviteButtonProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const targetUrl = providedUrl || `${window.location.origin}/join`;

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      // Announce to screen readers
      const liveRegion = document.getElementById("copy-announce");
      if (liveRegion) {
        liveRegion.setAttribute("aria-live", "assertive");
        liveRegion.textContent = "Copied to clipboard";
      }
      if (onCopy) onCopy();
    } catch (err) {
      console.error("Copy to clipboard failed:", err);
      // Announce failure to screen readers
      const liveRegion = document.getElementById("copy-announce");
      if (liveRegion) {
        liveRegion.setAttribute("aria-live", "assertive");
        liveRegion.textContent = "Copy failed";
      }
      if (onError) onError(err as Error);
    }
  }, [targetUrl, onCopy, onError]);

  // Reset the copied state after a short delay so the button can be used again
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2500);
      return () => clearTimeout(timer);
    }
  }, [copied]);

  return (
    <div className="flex items-center gap-2">
      {/* Aria-live region – hidden from visual view but read by screen readers */}
      <span id="copy-announce" className="sr-only" role="status" aria-live="polite" />

      <button
        onClick={handleCopy}
        className="rounded border border-border-light px-4 py-2 text-sm font-medium transition-colors hover:bg-primary-hover focus-visible-ring focus:outline-none"
        aria-label={copied ? "Copied to clipboard" : "Copy invite link"}
        aria-describedby="copy-announce"
      >
        {copied ? (
          <span className="sr-only">Copied!</span>
        ) : (
          "Copy"
        )}
      </button>
    </div>
  );
}