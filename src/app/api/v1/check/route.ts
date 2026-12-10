import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  problemJson,
  runPublicScan,
  ScanDomainError,
} from "@/lib/scan-service";
import { SITE_URL } from "@/lib/site-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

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
  const rate = checkRateLimit(getClientIp(request), "api");
  const baseHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers":
      "X-Cache, RateLimit-Policy, RateLimit, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After, Link",
    Link: LINK_HEADER,
    ...rate.headers,
  };

  if (!rate.allowed) {
    return problemJson(
      429,
      "rate_limit_exceeded",
      "Rate limit exceeded",
      `Public API quota of ${rate.limit} requests per 60 seconds exceeded.`,
      `Wait ${rate.resetSeconds} seconds (see Retry-After) before retrying.`,
      baseHeaders
    );
  }

  const domain = request.nextUrl.searchParams.get("domain");
  if (!domain || !domain.trim()) {
    return problemJson(
      400,
      "missing_domain",
      "Missing domain parameter",
      "Query parameter 'domain' is required.",
      `Pass a public domain via ?domain=cloudflare.com (for example ${SITE_URL}/api/v1/check?domain=cloudflare.com).`,
      baseHeaders
    );
  }

  try {
    const { report, cached } = await runPublicScan(domain);
    return NextResponse.json(report, {
      status: 200,
      headers: {
        ...baseHeaders,
        "X-Cache": cached ? "HIT" : "MISS",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    if (err instanceof ScanDomainError) {
      return problemJson(
        err.status,
        err.code,
        err.status === 400 ? "Invalid or blocked domain" : "TLS probe failed",
        err.message,
        err.resolution,
        baseHeaders
      );
    }
    return problemJson(
      502,
      "tls_probe_failed",
      "TLS probe failed",
      "Unable to inspect the target domain over TLS on port 443.",
      "Verify that the hostname is publicly reachable over HTTPS and try again.",
      baseHeaders
    );
  }
}

function unsupportedMethod() {
  return problemJson(
    405,
    "method_not_allowed",
    "Method not allowed",
    "This endpoint only supports read-only GET, HEAD, and OPTIONS requests.",
    `Send a GET request to ${SITE_URL}/api/v1/check?domain=cloudflare.com.`,
    { Allow: "GET, HEAD, OPTIONS" }
  );
}

export async function POST() {
  return unsupportedMethod();
}

export async function PUT() {
  return unsupportedMethod();
}

export async function PATCH() {
  return unsupportedMethod();
}

export async function DELETE() {
  return unsupportedMethod();
}
