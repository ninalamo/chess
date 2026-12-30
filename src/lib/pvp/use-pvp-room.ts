"use client";

/**
 * Realtime PvP room hook.
 *
 * Ensures the anonymous session, loads the authoritative room snapshot
 * via the room API, then keeps it fresh through Supabase Postgres
 * Changes (rooms + room_players) with refetch-on-change, a 5s heartbeat
 * (which also triggers lazy expiry server-side), and Presence on
 * channel `${scope}:${roomId}` keyed by user id as the leave fallback.
 *
 * Leave semantics: a `pagehide` keepalive POSTs self-leave with the
 * Bearer token from the room API client. Presence dropping a previously
 * observed opponent triggers opponent-target leave only when the phase
 * matches the scope (lobby: waiting/ready; game: playing); the server
 * RPC re-checks the same guard. Unmount never sends leave, so
 * client-side navigation from lobby to game cannot abandon the room.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

import {
  getBrowserSupabaseClient,
  ensureAnonymousSession,
} from "@/lib/supabase/browser";
import {
  getRoomState,
  heartbeat,
  leaveRoom as leaveRoomRequest,
  startRoom as startRoomRequest,
  type RoomState,
} from "@/lib/pvp/room-api-client";

export type UsePvpRoomOptions = {
  code: string;
  scope?: "lobby" | "game";
};

export type UsePvpRoomReturn = {
  state: RoomState | null;
  loading: boolean;
  error: string | null;
  isHost: boolean;
  canStart: boolean;
  canLeave: boolean;
  start: () => Promise<void>;
  leave: () => Promise<void>;
  refresh: () => Promise<void>;
};

const HEARTBEAT_MS = 5_000;

function toErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  if (error instanceof Error) return error.message;
  return "request_failed";
}

function computeCanStart(state: RoomState): boolean {
  return state.you.role === "host" && state.room.status === "ready";
}

/** Realtime room hook; see module doc for leave/presence semantics. */
export function usePvpRoom(options: UsePvpRoomOptions): UsePvpRoomReturn {
  const { code, scope = "lobby" } = options;
  const [state, setState] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const codeRef = useRef(code);
  const scopeRef = useRef(scope);

  // Keep refs in sync with props in an effect (never during render);
  // declared first so it runs before the subscription effect below.
  useEffect(() => {
    codeRef.current = code;
    scopeRef.current = scope;
  }, [code, scope]);

  // Reset visible state when the room/scope identity changes via
  // render-phase adjustment; the subscription effect below clears
  // refs and increments the request sequence.
  const currentKey = `${scope}:${code}`;
  const [prevKey, setPrevKey] = useState(currentKey);
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    setState(null);
    setLoading(true);
    setError(null);
  }
  const stateRef = useRef<RoomState | null>(null);
  const userIdRef = useRef("");
  const mountedRef = useRef(false);
  const requestSeqRef = useRef(0);
  const observedOpponentsRef = useRef<Set<string>>(new Set());
  const activeChannelRef = useRef<RealtimeChannel | null>(null);
  const activeClientRef = useRef<SupabaseClient | null>(null);

  const applyState = useCallback((next: RoomState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const loadState = useCallback(async (): Promise<RoomState | null> => {
    const seq = (requestSeqRef.current += 1);
    try {
      const next = await getRoomState(codeRef.current);
      if (mountedRef.current && requestSeqRef.current === seq) {
        applyState(next);
        setError(null);
        setLoading(false);
      }
      return next;
    } catch (cause) {
      if (mountedRef.current && requestSeqRef.current === seq) {
        setError(toErrorMessage(cause));
        setLoading(false);
      }
      return null;
    }
  }, [applyState]);

  const refresh = useCallback(async () => {
    await loadState();
  }, [loadState]);

  useEffect(() => {
    mountedRef.current = true;
    const currentCode = code;
    const normalizedCode = currentCode.trim().toUpperCase();
    observedOpponentsRef.current = new Set();
    requestSeqRef.current += 1;

    let cancelled = false;

    const onPageHide = () => {
      void leaveRoomRequest(currentCode, { target: "self", keepalive: true }).catch(
        () => undefined,
      );
    };
    window.addEventListener("pagehide", onPageHide);

    const heartbeatTimer = window.setInterval(() => {
      void heartbeat(currentCode)
        .then((next) => {
          if (cancelled || !mountedRef.current) return;
          applyState(next);
          setError(null);
          setLoading(false);
        })
        .catch((cause: unknown) => {
          if (cancelled || !mountedRef.current) return;
          setError(toErrorMessage(cause));
        });
    }, HEARTBEAT_MS);

    void (async () => {
      try {
        const session = await ensureAnonymousSession();
        if (cancelled || !mountedRef.current) return;
        userIdRef.current = session.user?.id ?? "";

        const loadedSeq = (requestSeqRef.current += 1);
        let initial: RoomState | null = null;
        try {
          initial = await getRoomState(currentCode);
          if (mountedRef.current && requestSeqRef.current === loadedSeq) {
            applyState(initial);
            setError(null);
            setLoading(false);
          }
        } catch (cause) {
          if (mountedRef.current && requestSeqRef.current === loadedSeq) {
            setError(toErrorMessage(cause));
            setLoading(false);
          }
          return;
        }
        if (cancelled || !mountedRef.current || !initial) return;

        const client = getBrowserSupabaseClient();
        const roomId = initial.room.id;
        const channel = client.channel(`${scope}:${roomId}`, {
          config: { presence: { key: userIdRef.current } },
        });

        const handlePresenceSync = () => {
          const presence = channel.presenceState() as Record<
            string,
            Array<{ user_id?: unknown }>
          >;
          const presentIds = new Set<string>();
          for (const [key, metas] of Object.entries(presence)) {
            presentIds.add(key);
            for (const meta of metas ?? []) {
              if (typeof meta?.user_id === "string") presentIds.add(meta.user_id);
            }
          }
          const others = [...presentIds].filter((id) => id !== userIdRef.current);
          if (others.length > 0) {
            for (const id of others) observedOpponentsRef.current.add(id);
            return;
          }
          if (observedOpponentsRef.current.size === 0) return;
          const current = stateRef.current;
          if (!current) return;
          const status = current.room.status;
          const phaseMatches =
            scopeRef.current === "lobby"
              ? status === "waiting" || status === "ready"
              : status === "playing";
          observedOpponentsRef.current.clear();
          if (!phaseMatches) return;
          void leaveRoomRequest(currentCode, {
            target: "opponent",
            scope: scopeRef.current,
          })
            .then((next) => {
              if (!mountedRef.current) return;
              applyState(next);
              setError(null);
            })
            .catch((cause: unknown) => {
              if (mountedRef.current) setError(toErrorMessage(cause));
            });
        };

        channel
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "rooms",
              filter: `code=eq.${normalizedCode}`,
            },
            () => {
              void loadState();
            },
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "room_players",
              filter: `room_id=eq.${roomId}`,
            },
            () => {
              void loadState();
            },
          )
          .on("presence", { event: "sync" }, handlePresenceSync)
          .subscribe(async (status) => {
            if (status === "SUBSCRIBED") {
              await channel.track({ user_id: userIdRef.current });
            }
          });

        activeChannelRef.current = channel;
        activeClientRef.current = client;
      } catch (cause) {
        if (!cancelled && mountedRef.current) {
          setError(toErrorMessage(cause));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      window.clearInterval(heartbeatTimer);
      window.removeEventListener("pagehide", onPageHide);
      const channel = activeChannelRef.current;
      const client = activeClientRef.current;
      activeChannelRef.current = null;
      activeClientRef.current = null;
      if (channel && client) void client.removeChannel(channel);
    };
  }, [applyState, code, loadState, scope]);

  const start = useCallback(async () => {
    const current = stateRef.current;
    if (!current || !computeCanStart(current)) return;
    try {
      const next = await startRoomRequest(codeRef.current);
      if (mountedRef.current) {
        applyState(next);
        setError(null);
      }
    } catch (cause) {
      if (mountedRef.current) setError(toErrorMessage(cause));
    }
  }, [applyState]);

  const leave = useCallback(async () => {
    try {
      const next = await leaveRoomRequest(codeRef.current, { target: "self" });
      if (mountedRef.current) {
        applyState(next);
        setError(null);
      }
    } catch (cause) {
      if (mountedRef.current) setError(toErrorMessage(cause));
    }
  }, [applyState]);

  return {
    state,
    loading,
    error,
    isHost: state?.you.role === "host",
    canStart: state !== null && computeCanStart(state),
    canLeave:
      state !== null &&
      (state.room.status === "waiting" ||
        state.room.status === "ready" ||
        state.room.status === "playing"),
    start,
    leave,
    refresh,
  };
}
