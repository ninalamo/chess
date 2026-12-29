/**
 * GET /api/join/[code]
 *
 * Inspects a join code for the authenticated user and returns only the host's
 * display choice when the room is waiting and joinable.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { inspectJoinableRoom, PvpServiceError } from "@/server/pvp/rooms";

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
    const inspection = await inspectJoinableRoom(auth.user.id, code);
    return NextResponse.json(inspection, {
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
