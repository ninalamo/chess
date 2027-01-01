import type { NextRequest } from "next/server";

// Allowed RPC names – extend as needed for the feature set.
// Keep this list tight; any name not listed will get a 400.
const ALLOWED_RPC = [
  "getGameState",
  "makeMove",
  "resign",
  "offerDraw",
  "acceptDraw",
] as const;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rpc = searchParams.get("rpc");
  const args = searchParams.get("args"); // JSON string, optional

  if (!rpc) {
    return new Response(JSON.stringify({ error: "Missing `rpc` query parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Whitelist check – case‑sensitive exact match
  if (!ALLOWED_RPC.includes(rpc as any)) {
    return new Response(
      JSON.stringify({ error: `RPC "${rpc}" is not allowed` }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  // Build the Supabase RPC URL
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecret) {
    return new Response(
      JSON.stringify({ error: "Supabase environment variables are not configured" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  const supabaseRpcUrl = `${supabaseUrl}/rest/v1/rpc/${encodeURIComponent(
    rpc
  )}`;

  // Prepare headers for the downstream request
  const headers = new Headers({
    "Content-Type": "application/json",
    // Use the server‑only secret key in the Authorization header
    Authorization: `Bearer ${supabaseSecret}`,
  });

  // If args were supplied, parse and include a body
  const body = args ? JSON.stringify(JSON.parse(args)) : undefined;

  const init: RequestInit = {
    method: "POST",
    headers,
    ...(body ? { body } : {}),
  };

  try {
    const resp = await fetch(supabaseRpcUrl, init);

    // Propagate a subset of the upstream response so the UI can read it
    const data = await resp.json();

    return new Response(JSON.stringify(data), {
      status: resp.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Proxy error:", err);
    return new Response(
      JSON.stringify({ error: "Failed to reach Supabase" }),
      {
        status: 502,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

/**
 * Optional POST handler for RPCs that expect a JSON body.
 * The same whitelist applies; `rpc` is sent as a form field or JSON body key.
 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const rpc = body?.rpc;
  const args = body?.args; // optional extra payload

  // Reuse the same validation logic as GET
  const url = new URL(request.url);
  // We'll delegate to a helper that also works for POST
  return GET(request);
}
