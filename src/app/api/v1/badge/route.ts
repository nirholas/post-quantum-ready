import { NextRequest } from "next/server";
import { checkRateLimit, getClientIp, runPublicScan, ScanDomainError } from "@/lib/scan-service";
import { errorBadge, gradeBadge } from "@/lib/badge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

function svg(body: string, maxAge: number): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      "Access-Control-Allow-Origin": "*",
    },
  });
}

// GET /api/v1/badge?domain=example.com -> SVG badge with the live grade and score.
// Errors still answer 200 with a grey badge so a README image never shows as broken.
export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain")?.trim();
  if (!domain) return svg(errorBadge("add ?domain="), 300);
  if (!checkRateLimit(getClientIp(request), "badge").allowed) return svg(errorBadge("rate limited"), 60);
  try {
    const { report } = await runPublicScan(domain);
    return svg(gradeBadge(report.grade, report.overallScore), 3600);
  } catch (err) {
    return svg(errorBadge(err instanceof ScanDomainError && err.status === 400 ? "invalid domain" : "unreachable"), 300);
  }
}
