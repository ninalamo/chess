/**
 * POST /api/rooms/[code]/move
 * Submits one server-authoritative move for the authenticated
 * participant. Body: `{ move: { from: [file, rank], to: [file, rank],
 * promotion?: "q" | "r" | "b" | "n" } }`. Returns the updated room
 * state, or `{ error: code }` with 400/401/403/404/409/422/500.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { PvpMoveError, submitRoomMove } from "@/server/pvp/moves";
import { PvpServiceError } from "@/server/pvp/rooms";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> },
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
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "invalid_body" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { code } = await context.params;
  const record = body as Record<string, unknown>;

  try {
    const state = await submitRoomMove(auth.user.id, code, record.move);
    return NextResponse.json(state, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof PvpMoveError || error instanceof PvpServiceError) {
      return NextResponse.json(
        { error: error.code },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
