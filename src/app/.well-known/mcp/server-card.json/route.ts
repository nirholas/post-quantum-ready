import { buildMcpServerCard } from "@/lib/discovery";

export const dynamic = "force-static";

export function GET() {
  return new Response(`${JSON.stringify(buildMcpServerCard(), null, 2)}\n`, {
    status: 200,
    headers: {
      "Content-Type": "application/mcp-server-card+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    },
  });
}
