import { NextRequest, NextResponse } from "next/server";
import { friendlyProbeError, normalizeDomain, probeWebsite } from "@/lib/tls-probe";
import { scoreProbeResult } from "@/lib/scoring";
import { getCachedReport, setCachedReport } from "@/lib/scan-cache";
import { checkRateLimit, getClientIp } from "@/lib/scan-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

function errorStatus(message: string): number {
  const isClientError =
    message.includes("valid") ||
    message.includes("raw IP") ||
    message.includes("Local and internal") ||
    message.includes("private or non-routable");
  return isClientError ? 400 : 502;
}

async function handleCheck(rawDomain: string, allowFreshProbe: boolean): Promise<NextResponse> {
  let domain: string;
  try {
    domain = normalizeDomain(rawDomain);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid domain.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // Always check the report cache first to avoid hammering target origins
  const cached = await getCachedReport(domain);
  if (cached) {
    return NextResponse.json(cached, {
      status: 200,
      headers: {
        "X-Cache": "HIT",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  }

  if (!allowFreshProbe) {
    return NextResponse.json(
      { error: "Rate limit reached for fresh checks. Retry in a minute or use /api/v1/check." },
      { status: 403 }
    );
  }

  try {
    const probe = await probeWebsite(domain);
    const report = scoreProbeResult(probe);
    // Avoid caching partial/inconclusive probes
    if (report.raw.certificatesAvailable && report.raw.minTlsVersion !== "inconclusive") {
      await setCachedReport(domain, report);
    }

    return NextResponse.json(report, {
      status: 200,
      headers: {
        "X-Cache": "MISS",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    const message = friendlyProbeError(err);
    return NextResponse.json({ error: message }, { status: errorStatus(message) });
  }
}

export async function POST(request: NextRequest) {
  const limit = checkRateLimit(getClientIp(request), "web");
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many checks from this address. Try again in ${limit.resetSeconds}s.` },
      { status: 429, headers: limit.headers }
    );
  }

  let domain = "";
  try {
    const body = (await request.json()) as { domain?: unknown };
    if (typeof body?.domain === "string") {
      domain = body.domain;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!domain.trim()) {
    return NextResponse.json({ error: "Missing domain." }, { status: 400 });
  }

  return handleCheck(domain, true);
}

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain");
  if (!domain || !domain.trim()) {
    return NextResponse.json(
      { error: "Missing ?domain= query parameter (e.g. /api/check?domain=example.com)." },
      { status: 400 }
    );
  }

  const limit = checkRateLimit(getClientIp(request), "web");
  return handleCheck(domain, limit.allowed);
}
