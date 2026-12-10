import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, problemJson } from "@/lib/scan-service";
import { RepoScanError, scanGitHubRepo } from "@/lib/github-scan";
import { SITE_URL } from "@/lib/site-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LINK_HEADER = `<${SITE_URL}/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json", <${SITE_URL}/docs>; rel="service-doc"`;

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type",
      "Cache-Control": "public, max-age=3600",
    },
  });
}

export async function GET(request: NextRequest) {
  const rate = checkRateLimit(getClientIp(request), "repo");
  const baseHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers":
      "RateLimit-Policy, RateLimit, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After, Link",
    Link: LINK_HEADER,
    ...rate.headers,
  };
  if (!rate.allowed) {
    return problemJson(
      429,
      "rate_limit_exceeded",
      "Rate limit exceeded",
      `Repository scans are limited to ${rate.limit} per 60 seconds.`,
      `Wait ${rate.resetSeconds} seconds (see Retry-After), or run \`npx post-quantum-ready code .\` locally with no limit.`,
      baseHeaders
    );
  }
  const repo = request.nextUrl.searchParams.get("repo");
  if (!repo?.trim()) {
    return problemJson(
      400,
      "missing_repo",
      "Missing repo parameter",
      "Query parameter 'repo' is required.",
      `Pass a public GitHub repository, for example ${SITE_URL}/api/v1/scan-repo?repo=nirholas/post-quantum-ready.`,
      baseHeaders
    );
  }
  try {
    const report = await scanGitHubRepo(repo, request.nextUrl.searchParams.get("ref"));
    return NextResponse.json(report, {
      status: 200,
      headers: { ...baseHeaders, "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch (err) {
    if (err instanceof RepoScanError) {
      return problemJson(err.status, err.code, "Repository scan failed", err.message, err.resolution, baseHeaders);
    }
    return problemJson(500, "internal_error", "Repository scan failed", "Unexpected error while scanning.", "Retry, or run the scan locally with npx post-quantum-ready code.", baseHeaders);
  }
}
