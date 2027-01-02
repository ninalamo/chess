import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

const COOKIE_NAME = "pokemon_chess_player";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
type RateBucket = { count: number; resetAt: number };
const identityBuckets = new Map<string, RateBucket>();

function getServerSecret(): string | null {
  return (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    null
  );
}

function signPlayerId(playerId: string): string {
  const secret = getServerSecret();
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not configured");
  const signature = createHmac("sha256", secret).update(playerId).digest("base64url");
  return `${Buffer.from(playerId).toString("base64url")}.${signature}`;
}

function verifySignedPlayerId(value: string): string | null {
  const secret = getServerSecret();
  if (!secret) return null;
  const separator = value.lastIndexOf(".");
  if (separator < 1) return null;

  const encodedId = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  let playerId = "";
  try {
    playerId = Buffer.from(encodedId, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!playerId) return null;

  const expected = createHmac("sha256", secret).update(playerId).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  return playerId;
}

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const now = Date.now();
  const bucket = identityBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    identityBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
  } else {
    if (bucket.count >= 120) {
      return Response.json({ error: "Too many requests" }, { status: 429 });
    }
    bucket.count += 1;
  }

  const cookieStore = await cookies();
  const existing = cookieStore.get(COOKIE_NAME)?.value;
  let playerId = existing ? verifySignedPlayerId(existing) : null;

  if (!playerId) {
    playerId = randomUUID();
    cookieStore.set(COOKIE_NAME, signPlayerId(playerId), {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "strict",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });
  }

  return Response.json({ playerId });
}

export function getVerifiedPlayerId(): Promise<string | null> {
  return cookies().then((cookieStore) => {
    const existing = cookieStore.get(COOKIE_NAME)?.value;
    return existing ? verifySignedPlayerId(existing) : null;
  });
}
