import { AGENT_SKILL_MD } from "@/lib/discovery";

export const dynamic = "force-static";

export function GET() {
  return new Response(AGENT_SKILL_MD, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    },
  });
}
