/** GET /api/rooms/[code]
 * Returns the authoritative `{ room, players, you }` state for the participant.
 * Non-participants get 403; unknown/malformed codes get 404.
 * Errors map `{ error: code }` with status 400/403/404/500.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { getRoomState, PvpServiceError } from "@/server/pvp/rooms";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { code } = await context.params;
  try {
    const state = await getRoomState(auth.user.id, code);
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