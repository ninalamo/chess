import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function invalidJsonResponse(status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      throw new SyntaxError("Unexpected token in JSON");
    },
  } as unknown as Response;
}

const SAMPLE_ASSIGNMENTS = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

const SAMPLE_STATE = {
  room: {
    id: "room-1",
    code: "ABC234",
    display: "classic",
    status: "waiting",
    moves: [],
    result: null,
    createdAt: "2026-12-29T10:00:00.000Z",
    updatedAt: "2026-12-29T10:00:00.000Z",
    endedAt: null,
  },
  players: [
    {
      userId: "user-1",
      role: "host",
      pieceAssignments: null,
      joinedAt: "2026-12-29T10:00:00.000Z",
      lastSeenAt: "2026-12-29T10:00:00.000Z",
    },
  ],
  you: {
    userId: "user-1",
    role: "host",
    pieceAssignments: null,
    joinedAt: "2026-12-29T10:00:00.000Z",
    lastSeenAt: "2026-12-29T10:00:00.000Z",
  },
};

function lastFetchCall(): [string, RequestInit] {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");
  return [call[0] as string, (call[1] ?? {}) as RequestInit];
}

function parseRequestBody(init: RequestInit): unknown {
  expect(typeof init.body).toBe("string");
  return JSON.parse(init.body as string) as unknown;
}

describe("browser Supabase client and anonymous session", () => {
  const session = { access_token: "access-token-123", user: { id: "user-1" } };

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-123");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key-456");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("@supabase/supabase-js");
  });

  it("lazily creates one client and signs in anonymously once", async () => {
    const signInAnonymously = vi
      .fn()
      .mockResolvedValue({ data: { session }, error: null });
    const createClient = vi.fn(() => ({ auth: { signInAnonymously } }));
    vi.doMock("@supabase/supabase-js", () => ({ createClient }));

    const browser = await import("@/lib/supabase/browser");
    expect(createClient).not.toHaveBeenCalled();

    const [first, second] = await Promise.all([
      browser.ensureAnonymousSession(),
      browser.ensureAnonymousSession(),
    ]);
    const third = await browser.ensureAnonymousSession();

    expect(first).toBe(session);
    expect(second).toBe(session);
    expect(third).toBe(session);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-key-123",
      expect.objectContaining({
        auth: expect.objectContaining({ persistSession: false }),
      })
    );
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(browser.getBrowserSupabaseClient()).toBe(
      browser.getBrowserSupabaseClient()
    );
  });

  it("falls back to the publishable key env var when the anon key name is empty", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const signInAnonymously = vi
      .fn()
      .mockResolvedValue({ data: { session }, error: null });
    const createClient = vi.fn(() => ({ auth: { signInAnonymously } }));
    vi.doMock("@supabase/supabase-js", () => ({ createClient }));

    const browser = await import("@/lib/supabase/browser");
    await expect(browser.ensureAnonymousSession()).resolves.toBe(session);

    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "publishable-key-456",
      expect.objectContaining({
        auth: expect.objectContaining({ persistSession: false }),
      })
    );
  });

  it("retries sign-in after a previous anonymous sign-in failure", async () => {
    const signInAnonymously = vi
      .fn()
      .mockResolvedValueOnce({
        data: { session: null, user: null },
        error: { message: "Anonymous sign-ins are disabled" },
      })
      .mockResolvedValueOnce({ data: { session }, error: null });
    const createClient = vi.fn(() => ({ auth: { signInAnonymously } }));
    vi.doMock("@supabase/supabase-js", () => ({ createClient }));

    const browser = await import("@/lib/supabase/browser");

    await expect(browser.ensureAnonymousSession()).rejects.toThrow(
      "Anonymous sign-ins are disabled"
    );
    await expect(browser.ensureAnonymousSession()).resolves.toBe(session);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(signInAnonymously).toHaveBeenCalledTimes(2);
  });

  it("throws a clear error when browser Supabase configuration is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    const browser = await import("@/lib/supabase/browser");
    expect(() => browser.getBrowserSupabaseClient()).toThrow(
      /Supabase browser configuration/i
    );
  });
});

describe("room-api-client", () => {
  let ensureAnonymousSession: ReturnType<typeof vi.fn>;
  let api: typeof import("@/lib/pvp/room-api-client");

  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValue(jsonResponse(SAMPLE_STATE));

    ensureAnonymousSession = vi
      .fn()
      .mockResolvedValue({ access_token: "access-token-123" });
    vi.doMock("@/lib/supabase/browser", () => ({
      ensureAnonymousSession,
      getBrowserSupabaseClient: vi.fn(),
    }));

    api = await import("@/lib/pvp/room-api-client");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/supabase/browser");
  });

  it("sends POST /api/rooms with Bearer auth and returns room state", async () => {
    const state = await api.createRoom({
      display: "pokemon",
      assignments: SAMPLE_ASSIGNMENTS,
    });

    expect(state).toEqual(SAMPLE_STATE);
    expect(ensureAnonymousSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms");
    expect(url).not.toContain("access-token-123");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer access-token-123",
      Accept: "application/json",
      "Content-Type": "application/json",
    });
    expect(parseRequestBody(init)).toEqual({
      display: "pokemon",
      assignments: SAMPLE_ASSIGNMENTS,
    });
  });

  it("omits classic assignments from create and join bodies", async () => {
    await api.createRoom({ display: "classic" });
    expect(parseRequestBody(lastFetchCall()[1])).toEqual({
      display: "classic",
    });

    await api.joinRoom({ code: "ABC234" });
    const [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/join");
    expect(init.method).toBe("POST");
    expect(parseRequestBody(init)).toEqual({ code: "ABC234" });
  });

  it("sends GET /api/join/[code] with encoded code and no request body", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ display: "pokemon" }));

    const result = await api.inspectJoinCode("ab c/2");

    expect(result).toEqual({ display: "pokemon" });
    const [url, init] = lastFetchCall();
    expect(url).toBe("/api/join/ab%20c%2F2");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(init.headers).toMatchObject({
      Authorization: "Bearer access-token-123",
      Accept: "application/json",
    });
    expect(init.headers).not.toHaveProperty("Content-Type");
    expect(url).not.toContain("access-token-123");
  });

  it("sends POST /api/rooms/join with guest assignments", async () => {
    await api.joinRoom({ code: "ABC234", assignments: SAMPLE_ASSIGNMENTS });

    const [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/join");
    expect(init.method).toBe("POST");
    expect(parseRequestBody(init)).toEqual({
      code: "ABC234",
      assignments: SAMPLE_ASSIGNMENTS,
    });
  });

  it("maps room state, start, and heartbeat calls to their routes", async () => {
    await api.getRoomState("ABC234");
    let [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/ABC234");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();

    await api.startRoom("ABC234");
    [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/ABC234/start");
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();

    await api.heartbeat("ABC234");
    [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/ABC234/heartbeat");
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(init.headers).toMatchObject({
      Authorization: "Bearer access-token-123",
    });
  });

  it("sends leave with target/scope and supports keepalive", async () => {
    await api.leaveRoom("ABC234", { target: "opponent", scope: "lobby" });
    let [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/ABC234/leave");
    expect(init.method).toBe("POST");
    expect(parseRequestBody(init)).toEqual({
      target: "opponent",
      scope: "lobby",
    });
    expect(init.keepalive).toBeUndefined();

    await api.leaveRoom("ABC234", { target: "self", keepalive: true });
    [url, init] = lastFetchCall();
    expect(url).toBe("/api/rooms/ABC234/leave");
    expect(init.keepalive).toBe(true);
    expect(parseRequestBody(init)).toEqual({ target: "self" });
  });

  it("maps JSON API errors to PvpApiError with status and code", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: "room_not_found" }, 404)
    );

    const error = await api.getRoomState("ZZZZZZ").catch((err: unknown) => err);

    expect(error).toBeInstanceOf(api.PvpApiError);
    expect(error).toMatchObject({
      name: "PvpApiError",
      status: 404,
      code: "room_not_found",
      message: "room_not_found",
    });
  });

  it("maps 401 responses and non-JSON failures", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: "unauthorized" }, 401)
    );
    await expect(api.startRoom("ABC234")).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
    });

    fetchMock.mockResolvedValueOnce(invalidJsonResponse(500));
    await expect(api.heartbeat("ABC234")).rejects.toMatchObject({
      status: 500,
      code: "request_failed",
    });
  });

  it("maps network errors and invalid success payloads", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(api.getRoomState("ABC234")).rejects.toMatchObject({
      status: 0,
      code: "network_error",
    });

    fetchMock.mockResolvedValueOnce(invalidJsonResponse(200));
    await expect(api.getRoomState("ABC234")).rejects.toMatchObject({
      status: 200,
      code: "invalid_response",
    });
  });

  it("does not call fetch when anonymous session creation fails", async () => {
    ensureAnonymousSession.mockRejectedValueOnce(
      new Error("Anonymous sign-ins are disabled")
    );
    fetchMock.mockClear();

    await expect(api.getRoomState("ABC234")).rejects.toMatchObject({
      status: 0,
      code: "auth_failed",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never includes the session token in request URLs", async () => {
    await api.getRoomState("ABC234");
    await api.startRoom("ABC234");
    await api.heartbeat("ABC234");
    await api.leaveRoom("ABC234", { target: "self" });
    await api.joinRoom({ code: "ABC234" });

    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).not.toContain("access-token-123");
      expect(String(url)).not.toContain("apikey");
    }
  });
});

describe("requireUser", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.doUnmock("@supabase/supabase-js");
  });

  function requestWithAuthorization(value?: string): Request {
    return {
      headers: {
        get: (name: string) =>
          name.toLowerCase() === "authorization" ? value ?? null : null,
      },
    } as unknown as Request;
  }

  it("returns the verified user for a valid Bearer token", async () => {
    const { requireUser } = await import("@/server/auth/require-user");
    const getUser = vi
      .fn()
      .mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });

    const result = await requireUser(
      requestWithAuthorization("Bearer token-abc"),
      { verifier: { getUser } }
    );

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected authenticated result");
    expect(result.user.id).toBe("user-1");
    expect(getUser).toHaveBeenCalledWith("token-abc");
  });

  it.each([undefined, "", "Bearer ", "Basic abc", "Bearer"])(
    "returns a typed 401 for missing or malformed authorization %s",
    async (value) => {
      const { requireUser } = await import("@/server/auth/require-user");
      const getUser = vi.fn();

      const result = await requireUser(requestWithAuthorization(value), {
        verifier: { getUser },
      });

      expect(result.ok).toBe(false);
      if (result.ok) throw new Error("expected failure");
      expect(result.response.status).toBe(401);
      await expect(result.response.json()).resolves.toEqual({
        error: "unauthorized",
      });
      expect(getUser).not.toHaveBeenCalled();
    }
  );

  it("returns 401 when the token is rejected and never logs the token", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { requireUser } = await import("@/server/auth/require-user");
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: "invalid JWT" },
    });

    const result = await requireUser(
      requestWithAuthorization("Bearer secret-token-xyz"),
      { verifier: { getUser } }
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.response.status).toBe(401);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("returns 401 when verification throws", async () => {
    const { requireUser } = await import("@/server/auth/require-user");
    const getUser = vi.fn().mockRejectedValue(new Error("network down"));

    const result = await requireUser(
      requestWithAuthorization("Bearer token-abc"),
      { verifier: { getUser } }
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect(result.response.status).toBe(401);
    await expect(result.response.json()).resolves.toEqual({
      error: "unauthorized",
    });
  });

  it("verifies tokens with the server anon client, never the service role key", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-key-456");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret");

    const getUser = vi.fn().mockResolvedValue({
      data: { user: { id: "user-default" } },
      error: null,
    });
    const createClient = vi.fn(
      (url: string, key: string, options: unknown) => {
        void url;
        void key;
        void options;
        return { auth: { getUser } };
      }
    );
    vi.doMock("@supabase/supabase-js", () => ({ createClient }));

    const { requireUser } = await import("@/server/auth/require-user");
    const result = await requireUser(
      requestWithAuthorization("Bearer token-123")
    );

    expect(result.ok).toBe(true);
    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "publishable-key-456",
      expect.objectContaining({
        auth: expect.objectContaining({ persistSession: false }),
      })
    );
    expect(createClient.mock.calls[0][1]).not.toBe("service-role-secret");
    expect(getUser).toHaveBeenCalledWith("token-123");
  });
});
