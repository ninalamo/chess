/** POST /api/rooms/[code]/start
 * Host starts the room, transitioning from `ready` → `playing` via RPC `start_room`.
 * Rejects if the caller is not the host, the room is not `ready`, or the user
 * is not a participant. Errors map `{ error: code }` with status 400/403/404/409/500.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { startRoom, PvpServiceError } from "@/server/pvp/rooms";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_body" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "invalid_body" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const result = await startRoom(auth.user.id, code);
    return NextResponse.json(result, {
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