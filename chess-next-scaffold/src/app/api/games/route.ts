import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Chess, type Square } from "chess.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { PieceConfig } from "@/types/game";

const COOKIE_NAME = "pokemon_chess_player";
type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();
const recentMutations = new Map<string, { expiresAt: number; body: unknown }>();

function getServerSecret(): string | null {
  return (
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    null
  );
}

function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function recentMutationKey(playerId: string, action: string, body: Record<string, unknown>): string {
  return `${playerId}:${action}:${JSON.stringify(body)}`;
}

function signCheck(value: string): string | null {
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

async function getPlayerId(): Promise<string | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(COOKIE_NAME)?.value;
  return value ? signCheck(value) : null;
}

function getAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = getServerSecret();
  if (!url || !secret) throw new Error("Supabase is not configured");
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function validOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === request.nextUrl.origin;
}

function isPieceConfig(value: unknown): value is PieceConfig {
  if (!value || typeof value !== "object") return false;
  const config = value as Record<string, unknown>;
  return ["p", "r", "n", "b", "q", "k"].every(
    (key) => Number.isInteger(config[key]) && Number(config[key]) >= 1 && Number(config[key]) <= 10000
  );
}

function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 6; i += 1) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

function computeStatus(chess: Chess) {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isDraw()) return "draw";
  return "active";
}

const STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return jsonError("Invalid origin", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Invalid content type", 415);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const action = body.action;
  if (typeof action !== "string") return jsonError("Invalid action");

  let playerId: string | null;
  try {
    playerId = await getPlayerId();
  } catch {
    return jsonError("Could not establish player identity", 401);
  }
  if (!playerId) return jsonError("Could not establish player identity", 401);

  const ip = getClientIp(request);
  if (!checkRateLimit(`ip:${ip}`, 60, 60_000)) {
    return jsonError("Too many requests", 429);
  }
  if (!checkRateLimit(`player:${playerId}`, 45, 60_000)) {
    return jsonError("Too many requests", 429);
  }
  if (action === "create" && !checkRateLimit(`create:${playerId}`, 5, 60_000)) {
    return jsonError("Too many room creation requests", 429);
  }
  if (action === "move" && !checkRateLimit(`move:${playerId}`, 30, 60_000)) {
    return jsonError("Too many move requests", 429);
  }

  try {
    const supabase = getAdminClient();

    if (action === "create") {
      if (!isPieceConfig(body.whiteConfig) && !isPieceConfig(body.teamConfig)) {
        return jsonError("Invalid team configuration");
      }
      const teamConfig = isPieceConfig(body.teamConfig)
        ? body.teamConfig
        : body.whiteConfig;

      const createKey = recentMutationKey(playerId, action, body);
      const recentCreate = recentMutations.get(createKey);
      if (recentCreate && recentCreate.expiresAt > Date.now()) {
        return Response.json(recentCreate.body);
      }

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const roomCode = generateRoomCode();
        const { data, error } = await supabase
          .from("games")
          .insert({
            room_code: roomCode,
            status: "waiting",
            turn: "w",
            white_player_id: playerId,
            black_player_id: null,
            white_config: teamConfig,
          })
          .select("room_code")
          .single();
        if (!error) {
          const result = { roomCode: data.room_code };
          recentMutations.set(createKey, {
            expiresAt: Date.now() + 2_000,
            body: result,
          });
          return Response.json(result);
        }
        if (!String(error.message).includes("duplicate")) continue;
      }
      return jsonError("Could not create room", 409);
    }

    if (action === "join") {
      const roomCode = typeof body.roomCode === "string" ? body.roomCode.trim().toUpperCase() : "";
      if (!/^[A-Z0-9]{6}$/.test(roomCode)) return jsonError("Invalid room code");
      if (!isPieceConfig(body.teamConfig)) return jsonError("Invalid team configuration");

      const { data: game, error } = await supabase
        .from("games")
        .select("*")
        .eq("room_code", roomCode)
        .maybeSingle();
      if (error) return jsonError("Could not join room", 500);
      if (!game) return jsonError("Room not found", 404);

      if (game.white_player_id === playerId || game.black_player_id === playerId) {
        if (!["waiting", "active"].includes(game.status)) {
          return jsonError("Room has already ended", 409);
        }
        return Response.json({ roomCode });
      }
      if (game.status !== "waiting") return jsonError("Room is not accepting players", 409);

      if (!game.white_player_id) {
        const { data: updated, error: updateError } = await supabase
          .from("games")
          .update({ white_player_id: playerId, white_config: body.teamConfig })
          .eq("id", game.id)
          .eq("status", "waiting")
          .is("white_player_id", null)
          .select("id")
          .maybeSingle();
        if (updateError || !updated) return jsonError("Room is no longer available", 409);
      } else if (!game.black_player_id) {
        const { data: updated, error: updateError } = await supabase
          .from("games")
          .update({ black_player_id: playerId, black_config: body.teamConfig })
          .eq("id", game.id)
          .eq("status", "waiting")
          .is("black_player_id", null)
          .select("id")
          .maybeSingle();
        if (updateError || !updated) return jsonError("Room is no longer available", 409);
      } else {
        return jsonError("Room is already full", 409);
      }
      return Response.json({ roomCode });
    }

    if (action === "start") {
      const gameId = typeof body.gameId === "string" ? body.gameId : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(gameId)) {
        return jsonError("Invalid game");
      }
      const { data: game, error } = await supabase
        .from("games")
        .select("id, status, white_player_id, black_player_id")
        .eq("id", gameId)
        .maybeSingle();
      if (error || !game) return jsonError("Room not found", 404);
      if (game.white_player_id !== playerId) return jsonError("Only the host can start", 403);
      if (game.status !== "waiting") return jsonError("Game has already started", 409);
      if (!game.black_player_id) return jsonError("Waiting for another player", 409);

      const { data: updated, error: updateError } = await supabase
        .from("games")
        .update({ status: "active" })
        .eq("id", gameId)
        .eq("status", "waiting")
        .not("black_player_id", "is", null)
        .select("id")
        .maybeSingle();
      if (updateError || !updated) return jsonError("Could not start game", 409);
      return Response.json({ success: true });
    }

    if (action === "end") {
      const gameId = typeof body.gameId === "string" ? body.gameId : "";
      const { data: game, error } = await supabase
        .from("games")
        .select("id, status, white_player_id, black_player_id")
        .eq("id", gameId)
        .maybeSingle();
      if (error || !game) return jsonError("Room not found", 404);
      if (game.white_player_id !== playerId) return jsonError("Only the host can end", 403);
      if (!["waiting", "active"].includes(game.status)) {
        return jsonError("Game has already ended", 409);
      }
      const { error: updateError } = await supabase
        .from("games")
        .update({
          status: "checkmate",
          turn: "w",
          last_move: { forfeit: true, winner: "b" },
        })
        .eq("id", gameId)
        .in("status", ["waiting", "active"]);
      if (updateError) return jsonError("Could not end game", 500);
      return Response.json({ success: true });
    }

    if (action === "reset") {
      const gameId = typeof body.gameId === "string" ? body.gameId : "";
      const { data: game, error } = await supabase
        .from("games")
        .select("id, status, white_player_id, black_player_id")
        .eq("id", gameId)
        .maybeSingle();
      if (error || !game) return jsonError("Room not found", 404);

      let resetPlayer: "w" | "b";
      let winner: "w" | "b";
      if (game.white_player_id === playerId) {
        resetPlayer = "w";
        winner = "b";
      } else if (game.black_player_id === playerId) {
        resetPlayer = "b";
        winner = "w";
      } else {
        return jsonError("You are not seated in this room", 403);
      }
      if (!["waiting", "active", "checkmate", "stalemate", "draw"].includes(game.status)) {
        return jsonError("Game cannot be reset", 409);
      }

      const { data: updated, error: updateError } = await supabase
        .from("games")
        .update({
          fen: STARTING_FEN,
          status: "waiting",
          turn: "w",
          last_move: {
            reset: true,
            resetBy: resetPlayer,
            winner,
          },
        })
        .eq("id", gameId)
        .select("id")
        .maybeSingle();
      if (updateError) return jsonError("Could not reset game", 500);
      if (!updated) return jsonError("Game changed; retry", 409);
      return Response.json({ success: true, winner });
    }

    if (action === "leave") {
      const gameId = typeof body.gameId === "string" ? body.gameId : "";
      const { data: game, error } = await supabase
        .from("games")
        .select("id, status, white_player_id, black_player_id")
        .eq("id", gameId)
        .maybeSingle();
      if (error || !game) return jsonError("Room not found", 404);
      if (game.white_player_id === playerId) {
        return jsonError("The host cannot leave with Leave Game", 403);
      }
      if (game.black_player_id !== playerId) {
        return jsonError("You are not seated in this room", 403);
      }

      const { data: updated, error: updateError } = await supabase
        .from("games")
        .update({
          black_player_id: null,
          status: "checkmate",
          turn: "b",
          last_move: { forfeit: true, winner: "w", leftPlayer: "b" },
        })
        .eq("id", gameId)
        .eq("black_player_id", playerId)
        .select("id")
        .maybeSingle();
      if (updateError) return jsonError("Could not leave game", 500);
      if (!updated) return jsonError("Seat changed; retry", 409);
      return Response.json({ success: true });
    }

    if (action === "move") {
      const gameId = typeof body.gameId === "string" ? body.gameId : "";
      const from = typeof body.from === "string" ? body.from : "";
      const to = typeof body.to === "string" ? body.to : "";
      const promotion = typeof body.promotion === "string" ? body.promotion : "q";
      if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) {
        return jsonError("Invalid move");
      }
      if (!["q", "r", "b", "n"].includes(promotion)) return jsonError("Invalid promotion");

      const { data: game, error } = await supabase
        .from("games")
        .select("*")
        .eq("id", gameId)
        .maybeSingle();
      if (error || !game) return jsonError("Room not found", 404);
      if (game.status !== "active") return jsonError("Game is not active", 409);

      const playerColor =
        game.white_player_id === playerId ? "w" : game.black_player_id === playerId ? "b" : null;
      if (!playerColor) return jsonError("You are not a player in this game", 403);
      if (game.turn !== playerColor) return jsonError("It is not your turn", 409);

      let chess: Chess;
      try {
        chess = new Chess(game.fen);
      } catch {
        return jsonError("Invalid persisted position", 500);
      }
      const move = chess.move({ from: from as Square, to: to as Square, promotion });
      if (!move) return jsonError("Illegal move", 409);

      const nextStatus = computeStatus(chess);
      let lastMove: {
        from: string;
        to: string;
        captured: boolean;
        attackerPokemonId?: number;
        defenderPokemonId?: number;
      } = {
        from,
        to,
        captured: Boolean(move.captured),
      };
      if (move.captured) {
        const attackerConfig =
          move.color === "w" ? game.white_config : game.black_config;
        const defenderConfig =
          move.color === "w" ? game.black_config : game.white_config;
        const attackerPokemonId =
          attackerConfig[move.piece as keyof PieceConfig];
        const defenderPokemonId =
          defenderConfig[move.captured as keyof PieceConfig];
        if (attackerPokemonId && defenderPokemonId) {
          lastMove = {
            ...lastMove,
            attackerPokemonId,
            defenderPokemonId,
          };
        }
      }
      const { data: updated, error: updateError } = await supabase
        .from("games")
        .update({
          fen: chess.fen(),
          turn: chess.turn(),
          status: nextStatus,
          last_move: lastMove,
        })
        .eq("id", gameId)
        .eq("fen", game.fen)
        .eq("turn", game.turn)
        .eq("status", "active")
        .select("id")
        .maybeSingle();
      if (updateError) return jsonError("Could not save move", 500);
      if (!updated) return jsonError("Position changed; retry", 409);
      return Response.json({ success: true, fen: chess.fen(), status: nextStatus });
    }

    return jsonError("Invalid action");
  } catch (error) {
    console.error("Game API error:", error);
    return jsonError("Game operation failed", 500);
  }
}
