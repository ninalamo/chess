/** PvP room service: create, inspect join code, join, and read room state. Room writes run through service-role-only Supabase RPCs; assignment validation happens here before any RPC so invalid requests never mutate rooms. All dependencies (store, catalog loader, code generator) are injectable for unit tests. */
import { randomInt } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { validatePieceAssignments } from "@/lib/pokemon/assignments";
import type { PieceAssignments, PieceGroup } from "@/lib/pokemon/types";
import { createServerClient } from "@/lib/supabase/server";

export type RoomDisplay = "classic" | "pokemon";
export type RoomStatus = "waiting" | "ready" | "playing" | "finished" | "closed" | "abandoned";
export type RoomRole = "host" | "guest";
export type RoomResult = "w" | "b" | "draw" | null;

export interface PvpRoom {
  id: string;
  code: string;
  display: RoomDisplay;
  status: RoomStatus;
  moves: unknown[];
  result: RoomResult;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
}

export interface RoomPlayer {
  userId: string;
  role: RoomRole;
  pieceAssignments: PieceAssignments | null;
  joinedAt: string;
  lastSeenAt: string;
}

export interface RoomState {
  room: PvpRoom;
  players: RoomPlayer[];
  you: RoomPlayer;
}

export interface JoinCodeInspection {
  display: RoomDisplay;
}

export type PvpErrorCode =
  | "invalid_user"
  | "invalid_display"
  | "invalid_assignments"
  | "invalid_code"
  | "not_participant"
  | "already_participant"
  | "room_not_found"
  | "room_full"
  | "room_not_joinable"
  | "catalog_unavailable"
  | "code_generation_failed"
  | "service_unavailable"
  | "not_host"
  | "room_not_ready"
  | "invalid_scope"
  | "invalid_target"
  | "stale_state"
  | "not_your_turn"
  | "game_over"
  | "invalid_move"
  | "invalid_next_status"
  | "invalid_result";

export class PvpServiceError extends Error {
  readonly status: number;
  readonly code: PvpErrorCode;
  constructor(status: number, code: PvpErrorCode) {
    super(code);
    this.name = "PvpServiceError";
    this.status = status;
    this.code = code;
  }
}

export class PvpStoreError extends Error {
  readonly pgCode?: string;
  constructor(message: string, pgCode?: string) {
    super(message);
    this.name = "PvpStoreError";
    this.pgCode = pgCode;
  }
}

export interface CreateRoomRpcArgs {
  code: string;
  display: RoomDisplay;
  userId: string;
  assignments: PieceAssignments | null;
}

export interface JoinRoomRpcArgs {
  code: string;
  userId: string;
  assignments: PieceAssignments | null;
}

export interface PvpStore {
  getRoomByCode(code: string): Promise<PvpRoom | null>;
  listRoomPlayers(roomId: string): Promise<RoomPlayer[]>;
  listCatalogIds(): Promise<number[]>;
  rpcCreateRoom(args: CreateRoomRpcArgs): Promise<string>;
  rpcJoinRoom(args: JoinRoomRpcArgs): Promise<string>;
  rpcExpireStaleRoom(code: string): Promise<RoomStatus>;
}

export type LeaveScope = "lobby" | "game";
export type LeaveTarget = "self" | "opponent";

export interface PvpLifecycleStore extends PvpStore {
  rpcAppendRoomMove?(args: {
    roomId: string;
    userId: string;
    move: Record<string, unknown>;
    expectedCount: number;
    nextStatus: "playing" | "finished";
    result: RoomResult;
  }): Promise<PvpRoom>;
  rpcStartRoom(args: { code: string; userId: string }): Promise<boolean>;
  rpcLeaveRoom(args: {
    code: string;
    userId: string;
    target: LeaveTarget;
    scope: LeaveScope | null;
  }): Promise<RoomStatus>;
  rpcHeartbeat(args: { code: string; userId: string }): Promise<RoomStatus>;
}

export interface PvpDeps {
  store?: PvpStore;
  getCatalogIds?: () => Iterable<number> | Promise<Iterable<number>>;
  generateCode?: () => string;
}

export type PvpLifecycleDeps = Omit<PvpDeps, "store"> & {
  store?: PvpLifecycleStore;
};

export interface CreateRoomInput {
  display?: unknown;
  assignments?: unknown;
}

export interface JoinRoomInput {
  code?: unknown;
  assignments?: unknown;
}

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const JOIN_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const MAX_CODE_ATTEMPTS = 8;
const PIECE_GROUPS: readonly PieceGroup[] = ["p", "n", "b", "r", "q", "k"];
const ROOM_STATUSES: readonly RoomStatus[] = ["waiting", "ready", "playing", "finished", "closed", "abandoned"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRoomStatus(value: unknown): value is RoomStatus {
  return typeof value === "string" && (ROOM_STATUSES as readonly string[]).includes(value);
}

function toRoomResult(value: unknown): RoomResult {
  return value === "w" || value === "b" || value === "draw" ? value : null;
}

function toPieceAssignments(value: unknown): PieceAssignments | null {
  if (!isRecord(value)) return null;
  const assignments = {} as PieceAssignments;
  for (const group of PIECE_GROUPS) {
    const id = value[group];
    if (typeof id !== "number" || !Number.isInteger(id)) return null;
    assignments[group] = id;
  }
  return assignments;
}

export function normalizeJoinCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function parseCode(raw: unknown): string {
  if (typeof raw !== "string") throw new PvpServiceError(400, "invalid_code");
  const code = normalizeJoinCode(raw);
  if (!JOIN_CODE_PATTERN.test(code)) throw new PvpServiceError(400, "invalid_code");
  return code;
}

export function requireActorId(actorId: unknown): string {
  if (typeof actorId !== "string" || actorId.trim().length === 0) throw new PvpServiceError(400, "invalid_user");
  return actorId;
}

function parseDisplay(value: unknown): RoomDisplay {
  if (value === undefined || value === null) return "classic";
  if (value === "classic" || value === "pokemon") return value;
  throw new PvpServiceError(400, "invalid_display");
}

function parseAssignmentsShape(value: unknown): PieceAssignments {
  if (!isRecord(value)) throw new PvpServiceError(400, "invalid_assignments");
  if (Object.keys(value).length !== PIECE_GROUPS.length) throw new PvpServiceError(400, "invalid_assignments");
  const parsed = {} as PieceAssignments;
  for (const group of PIECE_GROUPS) {
    if (!Object.prototype.hasOwnProperty.call(value, group)) throw new PvpServiceError(400, "invalid_assignments");
    const id = value[group];
    if (typeof id !== "number" || !Number.isInteger(id)) throw new PvpServiceError(400, "invalid_assignments");
    parsed[group] = id;
  }
  return parsed;
}

function defaultGenerateCode(): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

async function loadCatalogIds(store: PvpStore, deps: PvpDeps): Promise<ReadonlySet<number>> {
  try {
    const raw = deps.getCatalogIds ? await deps.getCatalogIds() : await store.listCatalogIds();
    return raw instanceof Set ? raw : new Set(raw);
  } catch {
    throw new PvpServiceError(503, "catalog_unavailable");
  }
}

const STORE_ERROR_MAP: Record<string, { status: number; code: PvpErrorCode }> = {
  room_not_found: { status: 404, code: "room_not_found" },
  room_not_joinable: { status: 409, code: "room_not_joinable" },
  room_full: { status: 409, code: "room_full" },
  already_participant: { status: 409, code: "already_participant" },
  not_participant: { status: 403, code: "not_participant" },
  invalid_assignments: { status: 400, code: "invalid_assignments" },
  invalid_code: { status: 400, code: "invalid_code" },
  invalid_display: { status: 400, code: "invalid_display" },
  invalid_user: { status: 400, code: "invalid_user" },
  not_host: { status: 403, code: "not_host" },
  room_not_ready: { status: 409, code: "room_not_ready" },
  invalid_scope: { status: 400, code: "invalid_scope" },
  invalid_target: { status: 400, code: "invalid_target" },
  stale_state: { status: 409, code: "stale_state" },
  not_your_turn: { status: 409, code: "not_your_turn" },
  game_over: { status: 409, code: "game_over" },
  invalid_move: { status: 400, code: "invalid_move" },
  invalid_next_status: { status: 400, code: "invalid_next_status" },
  invalid_result: { status: 400, code: "invalid_result" },
};

export function mapStoreError(error: unknown): PvpServiceError {
  if (error instanceof PvpServiceError) return error;
  const message = error instanceof Error ? error.message : "";
  for (const [needle, mapped] of Object.entries(STORE_ERROR_MAP)) {
    if (message.includes(needle)) return new PvpServiceError(mapped.status, mapped.code);
  }
  return new PvpServiceError(503, "service_unavailable");
}

function isUniqueCodeViolation(error: unknown): boolean {
  if (error instanceof PvpStoreError && error.pgCode === "23505") return true;
  const message = error instanceof Error ? error.message : "";
  return /duplicate key|rooms_code_key|unique constraint/i.test(message);
}

function assertJoinable(room: PvpRoom, players: RoomPlayer[]): void {
  if (room.status === "ready") throw new PvpServiceError(409, "room_full");
  if (room.status !== "waiting") throw new PvpServiceError(409, "room_not_joinable");
  if (players.some((player) => player.role === "guest") || players.length >= 2) throw new PvpServiceError(409, "room_full");
}

interface RawRoomRow {
  id: string; code: string; display: string; status: string; moves: unknown; result: string | null;
  created_at: string; updated_at: string; ended_at: string | null;
}

interface RawPlayerRow {
  room_id: string; user_id: string; role: string; piece_assignments: unknown;
  joined_at: string; last_seen_at: string;
}

function mapRoomRow(row: RawRoomRow): PvpRoom {
  return {
    id: row.id, code: row.code,
    display: row.display === "pokemon" ? "pokemon" : "classic",
    status: ((ROOM_STATUSES as readonly string[]).includes(row.status) ? row.status : "waiting") as RoomStatus,
    moves: Array.isArray(row.moves) ? row.moves : [],
    result: toRoomResult(row.result),
    createdAt: row.created_at, updatedAt: row.updated_at, endedAt: row.ended_at,
  };
}

function mapPlayerRow(row: RawPlayerRow): RoomPlayer {
  return {
    userId: row.user_id, role: row.role === "host" ? "host" : "guest",
    pieceAssignments: toPieceAssignments(row.piece_assignments),
    joinedAt: row.joined_at, lastSeenAt: row.last_seen_at,
  };
}

function createSupabaseStore(client: SupabaseClient): PvpLifecycleStore {
  return {
    async getRoomByCode(code) {
      const { data, error } = await client.from("rooms").select("*").eq("code", code).maybeSingle();
      if (error) throw new PvpStoreError(error.message, error.code);
      return data ? mapRoomRow(data as unknown as RawRoomRow) : null;
    },
    async listRoomPlayers(roomId) {
      const { data, error } = await client.from("room_players").select("*").eq("room_id", roomId).order("joined_at", { ascending: true });
      if (error) throw new PvpStoreError(error.message, error.code);
      const rows = Array.isArray(data) ? (data as RawPlayerRow[]) : [];
      return rows.map(mapPlayerRow);
    },
    async listCatalogIds() {
      const { data, error } = await client.from("pokemon_catalog").select("id");
      if (error) throw new PvpStoreError(error.message, error.code);
      const rows = Array.isArray(data) ? (data as Array<{ id: unknown }>) : [];
      return rows.map((row) => Number(row.id)).filter((id) => Number.isInteger(id));
    },
    async rpcCreateRoom(args) {
      const { data, error } = await client.rpc("create_room", { p_code: args.code, p_display: args.display, p_user_id: args.userId, p_piece_assignments: args.assignments });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (typeof data !== "string" || data.length === 0) throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
    async rpcJoinRoom(args) {
      const { data, error } = await client.rpc("join_room", { p_code: args.code, p_user_id: args.userId, p_piece_assignments: args.assignments });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (typeof data !== "string" || data.length === 0) throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
    async rpcExpireStaleRoom(code) {
      const { data, error } = await client.rpc("expire_stale_room", { p_code: code });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (!isRoomStatus(data)) throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
    async rpcStartRoom(args) {
      const { data, error } = await client.rpc("start_room", { p_code: args.code, p_user_id: args.userId });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (typeof data !== "boolean") throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
    async rpcLeaveRoom(args) {
      const { data, error } = await client.rpc("leave_room", {
        p_code: args.code,
        p_user_id: args.userId,
        p_target: args.target,
        p_scope: args.scope,
      });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (!isRoomStatus(data)) throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
    async rpcAppendRoomMove(args) {
      const { data, error } = await client.rpc("append_room_move", {
        p_room_id: args.roomId,
        p_user_id: args.userId,
        p_move: args.move,
        p_expected_count: args.expectedCount,
        p_next_status: args.nextStatus,
        p_result: args.result,
      });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (!isRecord(data) || typeof data.id !== "string" || !isRoomStatus(data.status)) {
        throw new PvpStoreError("invalid_rpc_response");
      }
      return mapRoomRow(data as unknown as RawRoomRow);
    },
    async rpcHeartbeat(args) {
      const { data, error } = await client.rpc("heartbeat_room_player", { p_code: args.code, p_user_id: args.userId });
      if (error) throw new PvpStoreError(error.message, error.code);
      if (!isRoomStatus(data)) throw new PvpStoreError("invalid_rpc_response");
      return data;
    },
  };
}

let defaultStore: PvpLifecycleStore | null = null;

export function getDefaultStore(): PvpLifecycleStore {
  if (defaultStore) return defaultStore;
  const { url, key } = createServerClient();
  const client: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  defaultStore = createSupabaseStore(client);
  return defaultStore;
}

export function resolveStore(deps: PvpDeps): PvpStore {
  return deps.store ?? getDefaultStore();
}

export async function getRoomOrThrow(store: PvpStore, code: string): Promise<PvpRoom> {
  let room: PvpRoom | null;
  try { room = await store.getRoomByCode(code); } catch (error) { throw mapStoreError(error); }
  if (!room) throw new PvpServiceError(404, "room_not_found");
  return room;
}

export async function listPlayersOrThrow(store: PvpStore, roomId: string): Promise<RoomPlayer[]> {
  try { return await store.listRoomPlayers(roomId); } catch (error) { throw mapStoreError(error); }
}

export async function buildRoomState(actorId: string, room: PvpRoom, store: PvpStore): Promise<RoomState> {
  const players = await listPlayersOrThrow(store, room.id);
  const you = players.find((player) => player.userId === actorId);
  if (!you) throw new PvpServiceError(403, "not_participant");
  return { room, players, you };
}

export async function createRoom(actorId: string, input: CreateRoomInput = {}, deps: PvpDeps = {}): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const display = parseDisplay(input.display);
  const store = resolveStore(deps);
  let assignments: PieceAssignments | null = null;
  if (display === "classic") {
    if (input.assignments !== undefined && input.assignments !== null) throw new PvpServiceError(400, "invalid_assignments");
  } else {
    const parsed = parseAssignmentsShape(input.assignments);
    const catalogIds = await loadCatalogIds(store, deps);
    if (!validatePieceAssignments(parsed, catalogIds).valid) throw new PvpServiceError(400, "invalid_assignments");
    assignments = parsed;
  }
  const generateCode = deps.generateCode ?? defaultGenerateCode;
  let createdCode: string | null = null;
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const code = normalizeJoinCode(generateCode());
    if (!JOIN_CODE_PATTERN.test(code)) continue;
    try { await store.rpcCreateRoom({ code, display, userId, assignments }); createdCode = code; break; } catch (error) { if (isUniqueCodeViolation(error)) continue; throw mapStoreError(error); }
  }
  if (!createdCode) throw new PvpServiceError(503, "code_generation_failed");
  const room = await getRoomOrThrow(store, createdCode);
  return buildRoomState(userId, room, store);
}

export async function inspectJoinableRoom(actorId: string, rawCode: unknown, deps: PvpDeps = {}): Promise<JoinCodeInspection> {
  const userId = requireActorId(actorId);
  const code = parseCode(rawCode);
  const store = resolveStore(deps);
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  if (players.some((player) => player.userId === userId)) throw new PvpServiceError(409, "already_participant");
  assertJoinable(room, players);
  let statusAfterExpiry: RoomStatus;
  try { statusAfterExpiry = await store.rpcExpireStaleRoom(code); } catch (error) { throw mapStoreError(error); }
  if (statusAfterExpiry !== "waiting") throw new PvpServiceError(409, "room_not_joinable");
  return { display: room.display };
}

export async function joinRoom(actorId: string, input: JoinRoomInput = {}, deps: PvpDeps = {}): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const code = parseCode(input.code);
  const store = resolveStore(deps);
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  if (players.some((player) => player.userId === userId)) throw new PvpServiceError(409, "already_participant");
  assertJoinable(room, players);
  let assignments: PieceAssignments | null = null;
  if (room.display === "classic") {
    if (input.assignments !== undefined && input.assignments !== null) throw new PvpServiceError(400, "invalid_assignments");
  } else {
    const parsed = parseAssignmentsShape(input.assignments);
    const catalogIds = await loadCatalogIds(store, deps);
    if (!validatePieceAssignments(parsed, catalogIds).valid) throw new PvpServiceError(400, "invalid_assignments");
    assignments = parsed;
  }
  try { await store.rpcJoinRoom({ code, userId, assignments }); } catch (error) { throw mapStoreError(error); }
  const updated = await getRoomOrThrow(store, code);
  return buildRoomState(userId, updated, store);
}

const STALE_PARTICIPANT_MS = 20_000;

function hasStaleParticipant(players: RoomPlayer[]): boolean {
  const cutoff = Date.now() - STALE_PARTICIPANT_MS;
  return players.some((player) => Date.parse(player.lastSeenAt) < cutoff);
}

export async function getRoomState(actorId: string, rawCode: unknown, deps: PvpDeps = {}): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const code = parseCode(rawCode);
  const store = resolveStore(deps);
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  if (!players.some((player) => player.userId === userId)) {
    throw new PvpServiceError(403, "not_participant");
  }
  if (
    (room.status === "waiting" || room.status === "ready" || room.status === "playing") &&
    hasStaleParticipant(players)
  ) {
    try {
      await store.rpcExpireStaleRoom(code);
    } catch (error) {
      throw mapStoreError(error);
    }
    const updated = await getRoomOrThrow(store, code);
    return buildRoomState(userId, updated, store);
  }
  return { room, players, you: players.find((player) => player.userId === userId) as RoomPlayer };
}

export async function startRoom(actorId: string, rawCode: unknown, deps: PvpLifecycleDeps = {}): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const code = parseCode(rawCode);
  const store = deps.store ?? getDefaultStore();
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  const actor = players.find((player) => player.userId === userId);
  if (!actor) throw new PvpServiceError(403, "not_participant");
  if (actor.role !== "host") throw new PvpServiceError(403, "not_host");
  if (room.status !== "ready") throw new PvpServiceError(409, "room_not_ready");
  try {
    await store.rpcStartRoom({ code, userId });
  } catch (error) {
    throw mapStoreError(error);
  }
  const updated = await getRoomOrThrow(store, code);
  return buildRoomState(userId, updated, store);
}

function isTerminalStatus(status: RoomStatus): boolean {
  return status === "finished" || status === "closed" || status === "abandoned";
}

/**
 * Leaves a room for self or on behalf of the opponent's departure.
 * Returns the authoritative room state after the transition (or the
 * unchanged state for phase-guarded opponent-target no-ops).
 */
export async function leaveRoom(
  actorId: string,
  rawCode: unknown,
  target: LeaveTarget | undefined,
  scope: LeaveScope | undefined,
  deps: PvpLifecycleDeps = {},
): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const code = parseCode(rawCode);
  const resolvedTarget: unknown = target === undefined ? "self" : target;
  if (resolvedTarget !== "self" && resolvedTarget !== "opponent") {
    throw new PvpServiceError(400, "invalid_target");
  }
  if (resolvedTarget === "opponent" && scope !== "lobby" && scope !== "game") {
    throw new PvpServiceError(400, "invalid_scope");
  }
  const store = deps.store ?? getDefaultStore();
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  const actor = players.find((player) => player.userId === userId);
  if (!actor) throw new PvpServiceError(403, "not_participant");

  if (isTerminalStatus(room.status)) {
    if (resolvedTarget === "opponent") return { room, players, you: actor };
    // Self-leave on a terminal room is an idempotent RPC no-op in SQL.
    try {
      await store.rpcLeaveRoom({ code, userId, target: resolvedTarget, scope: scope ?? null });
    } catch (error) {
      throw mapStoreError(error);
    }
    const updated = await getRoomOrThrow(store, code);
    return buildRoomState(userId, updated, store);
  }

  if (resolvedTarget === "opponent") {
    const hasOpponent = players.some((player) => player.userId !== userId);
    const phaseMatches =
      (scope === "lobby" && (room.status === "waiting" || room.status === "ready")) ||
      (scope === "game" && room.status === "playing");
    if (!hasOpponent || !phaseMatches) return { room, players, you: actor };
  }

  try {
    await store.rpcLeaveRoom({ code, userId, target: resolvedTarget, scope: scope ?? null });
  } catch (error) {
    throw mapStoreError(error);
  }
  const updated = await getRoomOrThrow(store, code);
  return buildRoomState(userId, updated, store);
}

export async function heartbeat(actorId: string, rawCode: unknown, deps: PvpLifecycleDeps = {}): Promise<RoomState> {
  const userId = requireActorId(actorId);
  const code = parseCode(rawCode);
  const store = deps.store ?? getDefaultStore();
  const room = await getRoomOrThrow(store, code);
  const players = await listPlayersOrThrow(store, room.id);
  if (!players.some((player) => player.userId === userId)) {
    throw new PvpServiceError(403, "not_participant");
  }
  try {
    await store.rpcHeartbeat({ code, userId });
  } catch (error) {
    throw mapStoreError(error);
  }
  const updated = await getRoomOrThrow(store, code);
  return buildRoomState(userId, updated, store);
}