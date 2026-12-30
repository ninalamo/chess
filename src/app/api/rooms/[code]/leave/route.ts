/** POST /api/rooms/[code]/leave
 * Participant leaves a room. `target` (self/opponent) and optional `scope` (lobby/game)
 * guard the phase-appropriate semantics. Returns the current room status.
 * Errors map `{ error: code }` with status 400/403/404/500.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { leaveRoom, PvpServiceError } from "@/server/pvp/rooms";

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

  const record = body as Record<string, unknown>;
  const target = record.target as string | undefined;
  const scope = record.scope as string | undefined;

  const { code } = await context.params;
  try {
    const result = await leaveRoom(auth.user.id, code, target, scope);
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