import { NextRequest } from "next/server";
import { mcpHandler } from "@/lib/mcp-server";
import { checkRateLimit, getClientIp } from "@/lib/scan-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers":
    "MCP-Protocol-Version, Mcp-Session-Id, RateLimit-Policy, RateLimit, Retry-After",
};

function withHeaders(response: Response, extra: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: "GET, HEAD, OPTIONS, POST",
      "Cache-Control": "public, max-age=3600",
      ...CORS_HEADERS,
    },
  });
}

export async function GET(request: NextRequest) {
  const response = await mcpHandler(request);
  return withHeaders(response, {});
}

export async function DELETE(request: NextRequest) {
  const response = await mcpHandler(request);
  return withHeaders(response, {});
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit(getClientIp(request), "mcp");
  if (!rate.allowed) {
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: `Rate limit exceeded (${rate.limit} requests per 60 seconds). Retry after ${rate.resetSeconds} seconds.`,
        },
        id: null,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          ...CORS_HEADERS,
          ...rate.headers,
        },
      }
    );
  }

  const response = await mcpHandler(request);
  return withHeaders(response, rate.headers);
}
