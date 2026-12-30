"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MoveInput } from "@/lib/chess/types";
import type { RoomState } from "@/lib/pvp/room-api-client";

import { ChessGame } from "@/lib/chess/chess-game";
import { submitRoomMove } from "@/server/pvp/moves";

export type UsePvpGameOptions = {
  code: string;
};

export type UsePvpGameReturn = {
  state: RoomState | null;
  loading: boolean;
  error: string | null;
  turn: "w" | "b";
  result: "w" | "b" | "draw" | null;
  submitMove: (move: MoveInput) => Promise<void>;
};

const NOW = "2026-12-30T10:00:00.000Z";

function parseMovePayload(rawMove: unknown): { from: [number, number]; to: [number, number] } | null {
  if (!rawMove || typeof rawMove !== "object" || Array.isArray(rawMove)) return null;
  const { from, to } = rawMove;
  if (!Array.isArray(from) || !Array.isArray(to) || from.length !== 2 || to.length !== 2) return null;
  return { from: [from[0], from[1]] as [number, number], to: [to[0], to[1]] as [number, number] };
}

export function usePvpGame(options: UsePvpGameOptions): UsePvpGameReturn {
  const { code } = options;
  const codeRef = useRef(code);
  codeRef.current = code;

  const [state, setState] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [result, setResult] = useState<"w" | "b" | "draw" | null>(null);

  const loadState = useCallback(async (): Promise<void> => {
    try {
      const next = await (await import("@/lib/pvp/room-api-client")).getRoomState(codeRef.current);
      setState(next);
      setLoading(false);
      setError(null);
      const moveCount = (next.room.moves ?? []).length;
      setTurn(moveCount % 2 === 0 ? "w" : "b");
      setResult(null);
    } catch (cause) {
      setError((cause as Error).message ?? "request_failed");
      setLoading(false);
      setTurn("w");
      setResult(null);
    }
  }, [code]);

  const submitMove = useCallback(
    async (moveInput: MoveInput) => {
      setLoading(true);
      setError(null);
      try {
        const parsed = parseMovePayload(moveInput);
        if (!parsed) throw new Error("invalid_move");

        const session = await (await import("@/lib/supabase/browser")).ensureAnonymousSession();
        const userId = session.user?.id ?? "";

        const next = await submitRoomMove(userId, codeRef.current, parsed);
        setState(next);

        const moveCountAfter = (next.room.moves ?? []).length;
        setTurn(moveCountAfter % 2 === 0 ? "w" : "b");
        setResult(null);
      } catch (cause) {
        setError((cause as Error).message ?? "request_failed");
      } finally {
        setLoading(false);
      }
    },
    [code],
  );

  useEffect(() => {
    loadState();
  }, [loadState]);

  return {
    state,
    loading,
    error,
    turn,
    result,
    submitMove,
  };
}