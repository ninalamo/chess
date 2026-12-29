/**
 * Server-side Bearer token verification for PvP API routes.
 *
 * Verifies tokens with the Supabase anon client (never the service-role key)
 * via auth.getUser(token). Returns a typed 401 for missing or invalid tokens
 * and never logs token values.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export interface AuthenticatedUser {
  id: string;
}

export interface TokenVerifier {
  getUser(token: string): Promise<{
    data: { user: { id: string } | null } | null;
    error: unknown;
  }>;
}

export type RequireUserFailure = {
  ok: false;
  response: NextResponse<{ error: "unauthorized" }>;
};

export type RequireUserResult =
  | { ok: true; user: AuthenticatedUser }
  | RequireUserFailure;

export interface RequireUserOptions {
  verifier?: TokenVerifier;
}

let defaultVerifier: TokenVerifier | null = null;

function unauthorized(): RequireUserFailure {
  return {
    ok: false,
    response: NextResponse.json(
      { error: "unauthorized" as const },
      { status: 401 }
    ),
  };
}

function getDefaultVerifier(): TokenVerifier | null {
  if (defaultVerifier) {
    return defaultVerifier;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return null;
  }

  const client: SupabaseClient = createClient(url, key, {
    auth: { persistSession: false },
  });
  defaultVerifier = {
    getUser: (token: string) => client.auth.getUser(token),
  };
  return defaultVerifier;
}

/**
 * Verifies the request's `Authorization: Bearer <token>` header.
 *
 * @returns `{ ok: true, user }` for a valid token, or `{ ok: false, response }`
 * with a 401 JSON `{ error: "unauthorized" }` response.
 */
export async function requireUser(
  request: Request,
  options: RequireUserOptions = {}
): Promise<RequireUserResult> {
  const header = request.headers.get("authorization");
  if (!header) {
    return unauthorized();
  }

  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) {
    return unauthorized();
  }
  const token = match[1];

  const verifier = options.verifier ?? getDefaultVerifier();
  if (!verifier) {
    return unauthorized();
  }

  try {
    const { data, error } = await verifier.getUser(token);
    if (error || !data?.user?.id) {
      return unauthorized();
    }
    return { ok: true, user: { id: data.user.id } };
  } catch {
    return unauthorized();
  }
}
