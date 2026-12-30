import { Suspense } from "react";

import { PvpGame } from "@/components/pvp/PvpGame";

/**
 * PvP game page route (Server Component).
 *
 * Awaits the Next 16 `params` promise and renders the client game
 * inside `<Suspense>`. This file must never use `"use client"` or
 * `useParams()` — with `cacheComponents: true` in next.config.ts there
 * is no safe segment config escape hatch for a blocking client page.
 */
export default async function PvpGamePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  return (
    <Suspense fallback={<div>Loading game...</div>}>
      <PvpGame code={code} />
    </Suspense>
  );
}