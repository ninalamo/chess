/**
 * Server-authoritative PvP move submission.
 *
 * Validates the payload shape, loads authoritative room state (with
 * lazy expiry) via `getRoomState`, checks seat/turn parity, then
 * replays `rooms.moves` through the plan-01 `ChessGame` adapter and
 * applies the move there — all legality, self-check, promotion, and
 * game-over rules come from the adapter. Legal moves are persisted
 * through the atomic `append_room_move` RPC with the expected move
 * count; conflicts map to typed 409/422 errors without mutation.
 */
import { ChessGame } from "@/lib/chess/chess-game";
import type { Color, MoveInput, Piece } from "@/lib/chess/types";
import {
  buildRoomState,
  getDefaultStore,
  getRoomState,
  mapStoreError,
  PvpServiceError,
  type PvpLifecycleDeps,
  type PvpLifecycleStore,
  type RoomResult,
  type RoomState,
} from "@/server/pvp/rooms";

export type PvpMoveErrorCode =
  | "invalid_move"
  | "invalid_promotion"
  | "illegal_move"
  | "not_your_turn"
  | "game_over"
  | "room_not_ready"
  | "stale_state";

/** Typed move failure mapped to `{ error: code }` with its HTTP status. */
export class PvpMoveError extends Error {
  readonly status: number;
  readonly code: PvpMoveErrorCode;
  constructor(status: number, code: PvpMoveErrorCode) {
    super(code);
    this.name = "PvpMoveError";
    this.status = status;
    this.code = code;
  }
}

const PROMOTION_PIECES: readonly Piece[] = ["q", "r", "b", "n"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSquare(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [file, rank] = value;
  if (!Number.isInteger(file) || !Number.isInteger(rank)) return null;
  if ((file as number) < 0 || (file as number) > 7 || (rank as number) < 0 || (rank as number) > 7) {
    return null;
  }
  return [file as number, rank as number];
}

/** Validates a raw move payload into a typed `MoveInput`. */
function parseMovePayload(rawMove: unknown): MoveInput {
  if (!isRecord(rawMove)) throw new PvpMoveError(400, "invalid_move");
  const from = parseSquare(rawMove.from);
  const to = parseSquare(rawMove.to);
  if (!from || !to) throw new PvpMoveError(400, "invalid_move");
  if (rawMove.promotion !== undefined) {
    if (
      typeof rawMove.promotion !== "string" ||
      !(PROMOTION_PIECES as readonly string[]).includes(rawMove.promotion)
    ) {
      throw new PvpMoveError(400, "invalid_move");
    }
    return { from, to, promotion: rawMove.promotion as Piece };
  }
  return { from, to };
}

/**
 * Submits one legal move for the caller and returns the authoritative
 * updated room state, or throws a typed `PvpMoveError` /
 * `PvpServiceError` without mutating the room.
 */
export async function submitRoomMove(
  userId: string,
  rawCode: unknown,
  rawMove: unknown,
  deps: PvpLifecycleDeps = {},
): Promise<RoomState> {
  const move = parseMovePayload(rawMove);

  const state = await getRoomState(userId, rawCode, deps);
  const { room } = state;

  if (room.status === "waiting" || room.status === "ready") {
    throw new PvpMoveError(409, "room_not_ready");
  }
  if (room.status !== "playing") {
    throw new PvpMoveError(409, "game_over");
  }

  const seatColor: Color = state.you.role === "host" ? "w" : "b";
  const expectedRole = room.moves.length % 2 === 0 ? "host" : "guest";
  if (state.you.role !== expectedRole) {
    throw new PvpMoveError(409, "not_your_turn");
  }

  const replayMoves = room.moves.map((stored) => parseMovePayload(stored));
  const game = ChessGame.fromMoves(replayMoves);
  const outcome = game.move(seatColor, move);
  if (outcome.error) {
    switch (outcome.error) {
      case "promotion-required":
        throw new PvpMoveError(422, "invalid_promotion");
      case "out-of-turn":
        throw new PvpMoveError(409, "not_your_turn");
      default:
        throw new PvpMoveError(422, "illegal_move");
    }
  }

  const nextStatus: "playing" | "finished" = outcome.gameOver ? "finished" : "playing";
  const result: RoomResult = outcome.gameOver ? (outcome.winner ?? "draw") : null;

  const store: PvpLifecycleStore = deps.store ?? getDefaultStore();
  if (typeof store.rpcAppendRoomMove !== "function") {
    throw new PvpServiceError(503, "service_unavailable");
  }

  let updatedRoom;
  try {
    updatedRoom = await store.rpcAppendRoomMove({
      roomId: room.id,
      userId: state.you.userId,
      move: move as unknown as Record<string, unknown>,
      expectedCount: room.moves.length,
      nextStatus,
      result,
    });
  } catch (error) {
    throw mapStoreError(error);
  }

  return buildRoomState(state.you.userId, updatedRoom, store);
}
