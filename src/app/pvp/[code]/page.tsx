import { Suspense } from "react";

import { PvpLobby } from "@/components/pvp/PvpLobby";

/**
 * PvP lobby route (Server Component).
 *
 * Awaits the Next 16 `params` promise and streams the client lobby
 * inside `<Suspense>`. The client boundary owns all hooks/`usePvpRoom`;
 * this file must never use `"use client"` or `useParams()` — with
 * `cacheComponents: true` in next.config.ts there is no safe segment
 * config escape hatch for a blocking client page.
 */
export default async function PvpLobbyPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  return (
    <Suspense fallback={<div>Loading room...</div>}>
      <PvpLobby code={code} />
    </Suspense>
  );
}
