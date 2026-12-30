/** POST /api/rooms/[code]/heartbeat
 * Updates the caller's `last_seen_at` and lazily expires a stale other participant.
 * The server may return a terminal status (`closed`/`abandoned`) if the other
 * participant's heartbeat is stale. Errors map `{ error: code }` with status 400/403/404/500.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { heartbeat, PvpServiceError } from "@/server/pvp/rooms";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { code } = await context.params;
  try {
    const state = await heartbeat(auth.user.id, code);
    return NextResponse.json(state, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof PvpServiceError) {
      return NextResponse.json(
        { error: error.code },
        { status: error.status, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}