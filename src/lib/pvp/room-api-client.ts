/**
 * Authenticated browser client for the PvP room API routes.
 *
 * Every call ensures an anonymous Supabase session and sends the access token
 * in the Authorization header (never in the URL). Responses are parsed as JSON
 * and failures are normalized to PvpApiError.
 */
import { ensureAnonymousSession } from "@/lib/supabase/browser";
import type { PieceAssignments } from "@/lib/pokemon/types";

export type RoomDisplay = "classic" | "pokemon";
export type RoomStatus =
  | "waiting"
  | "ready"
  | "playing"
  | "finished"
  | "closed"
  | "abandoned";
export type RoomRole = "host" | "guest";
export type LeaveTarget = "self" | "opponent";
export type LeaveScope = "lobby" | "game";

/** Room row exposed to clients (camelCase mirror of the DB row). */
export interface PvpRoom {
  id: string;
  code: string;
  display: RoomDisplay;
  status: RoomStatus;
  moves: unknown[];
  result: "w" | "b" | "draw" | null;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
}

/** Participant row exposed to clients. */
export interface RoomPlayer {
  userId: string;
  role: RoomRole;
  pieceAssignments: PieceAssignments | null;
  joinedAt: string;
  lastSeenAt: string;
}

/** Authoritative room snapshot returned by room routes. */
export interface RoomState {
  room: PvpRoom;
  players: RoomPlayer[];
  you: RoomPlayer;
}

/** Result of inspecting a join code before joining. */
export interface JoinCodeInspection {
  display: RoomDisplay;
}

export interface CreateRoomInput {
  display: RoomDisplay;
  assignments?: PieceAssignments | null;
}

export interface JoinRoomInput {
  code: string;
  assignments?: PieceAssignments | null;
}

export interface LeaveRoomOptions {
  target: LeaveTarget;
  scope?: LeaveScope;
  keepalive?: boolean;
}

/**
 * Normalized API failure. `status` is 0 for network/auth failures and
 * `code` is the machine-readable error code from the server.
 */
export class PvpApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string = code) {
    super(message);
    this.name = "PvpApiError";
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method: "GET" | "POST";
  body?: unknown;
  keepalive?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function authorizedRequest<T>(
  path: string,
  options: RequestOptions
): Promise<T> {
  let accessToken: string;
  try {
    const session = await ensureAnonymousSession();
    accessToken = session.access_token;
  } catch (error) {
    throw new PvpApiError(
      0,
      "auth_failed",
      error instanceof Error ? error.message : "auth_failed"
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
  const init: RequestInit = {
    method: options.method,
    headers,
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  if (options.keepalive) {
    init.keepalive = true;
  }

  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new PvpApiError(0, "network_error", "network_error");
  }

  let payload: unknown;
  let parseFailed = false;
  try {
    payload = await response.json();
  } catch {
    parseFailed = true;
  }

  if (!response.ok) {
    if (
      !parseFailed &&
      isRecord(payload) &&
      typeof payload.error === "string" &&
      payload.error.length > 0
    ) {
      throw new PvpApiError(response.status, payload.error, payload.error);
    }
    throw new PvpApiError(response.status, "request_failed", "request_failed");
  }

  if (parseFailed || !isRecord(payload)) {
    throw new PvpApiError(response.status, "invalid_response", "invalid_response");
  }

  return payload as T;
}

function roomPath(code: string): string {
  return `/api/rooms/${encodeURIComponent(code)}`;
}

/** Create a room as host and return the initial room state. */
export function createRoom(input: CreateRoomInput): Promise<RoomState> {
  const body: Record<string, unknown> = { display: input.display };
  if (input.display === "pokemon" && input.assignments != null) {
    body.assignments = input.assignments;
  }
  return authorizedRequest<RoomState>("/api/rooms", { method: "POST", body });
}

/** Inspect a join code and return the host's display choice if joinable. */
export function inspectJoinCode(code: string): Promise<JoinCodeInspection> {
  return authorizedRequest<JoinCodeInspection>(
    `/api/join/${encodeURIComponent(code)}`,
    { method: "GET" }
  );
}

/** Join a waiting room as guest and return the updated room state. */
export function joinRoom(input: JoinRoomInput): Promise<RoomState> {
  const body: Record<string, unknown> = { code: input.code };
  if (input.assignments != null) {
    body.assignments = input.assignments;
  }
  return authorizedRequest<RoomState>("/api/rooms/join", {
    method: "POST",
    body,
  });
}

/** Fetch the authoritative room snapshot. */
export function getRoomState(code: string): Promise<RoomState> {
  return authorizedRequest<RoomState>(roomPath(code), { method: "GET" });
}

/** Ask the server to start a ready room (host only). */
export function startRoom(code: string): Promise<RoomState> {
  return authorizedRequest<RoomState>(`${roomPath(code)}/start`, {
    method: "POST",
  });
}

/** Send a participant leave request; supports keepalive for pagehide. */
export function leaveRoom(
  code: string,
  options: LeaveRoomOptions
): Promise<RoomState> {
  const body: Record<string, unknown> = { target: options.target };
  if (options.scope !== undefined) {
    body.scope = options.scope;
  }
  return authorizedRequest<RoomState>(`${roomPath(code)}/leave`, {
    method: "POST",
    body,
    keepalive: options.keepalive,
  });
}

/** Update the caller's last_seen_at heartbeat. */
export function heartbeat(code: string): Promise<RoomState> {
  return authorizedRequest<RoomState>(`${roomPath(code)}/heartbeat`, {
    method: "POST",
  });
}
