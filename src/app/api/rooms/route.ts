/**
 * POST /api/rooms
 *
 * Creates a PvP room for the authenticated anonymous user and returns the
 * initial `{ room, players, you }` state. Errors return `{ error: code }`.
 */
import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth/require-user";
import { createRoom, PvpServiceError } from "@/server/pvp/rooms";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(request: Request) {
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
  try {
    const state = await createRoom(auth.user.id, {
      display: record.display,
      assignments: record.assignments,
    });
    return NextResponse.json(state, {
      status: 201,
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
