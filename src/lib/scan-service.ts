import { NextRequest, NextResponse } from "next/server";
import { friendlyProbeError, normalizeDomain, probeWebsite } from "@/lib/tls-probe";
import { scoreProbeResult, type SiteScoreReport } from "@/lib/scoring";
import { getCachedReport, setCachedReport } from "@/lib/scan-cache";
import { SITE_URL } from "@/lib/site-content";

export interface PublicScanOutcome {
  report: SiteScoreReport;
  cached: boolean;
}

export class ScanDomainError extends Error {
  status: number;
  code: string;
  resolution: string;

  constructor(status: number, code: string, message: string, resolution: string) {
    super(message);
    this.name = "ScanDomainError";
    this.status = status;
    this.code = code;
    this.resolution = resolution;
  }
}

export function isClientValidationMessage(message: string): boolean {
  return (
    message.includes("valid") ||
    message.includes("raw IP") ||
    message.includes("Local and internal") ||
    message.includes("private or non-routable")
  );
}

export async function runPublicScan(rawDomain: string): Promise<PublicScanOutcome> {
  let domain: string;
  try {
    domain = normalizeDomain(rawDomain);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid domain name.";
    throw new ScanDomainError(
      400,
      "invalid_domain",
      message,
      "Provide a valid public domain name such as 'cloudflare.com' or 'https://example.com'."
    );
  }

  const cached = await getCachedReport(domain);
  if (cached) {
    return { report: cached, cached: true };
  }

  try {
    const probe = await probeWebsite(domain);
    const report = scoreProbeResult(probe);
    if (report.raw.certificatesAvailable && report.raw.minTlsVersion !== "inconclusive") {
      await setCachedReport(domain, report);
    }
    return { report, cached: false };
  } catch (err) {
    const message = friendlyProbeError(err);
    if (isClientValidationMessage(message)) {
      throw new ScanDomainError(
        400,
        "blocked_target",
        message,
        "Provide a publicly routable domain name. Private, loopback, link-local, and raw IP targets are blocked."
      );
    }
    throw new ScanDomainError(
      502,
      "tls_probe_failed",
      message,
      "Verify that the domain resolves publicly and accepts TLS connections on port 443, then retry."
    );
  }
}

interface RateBucket {
  count: number;
  resetAtMs: number;
}

const RATE_WINDOW_SECONDS = 60;
const PUBLIC_RATE_LIMIT_MAX = 60;
const REPO_RATE_LIMIT_MAX = 6;
const rateBuckets = new Map<string, RateBucket>();

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  headers: Record<string, string>;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * True when the request came through the Cloudflare Worker in front of the origin. The Worker
 * sends ORIGIN_SHARED_SECRET in X-Origin-Auth; without a configured secret (local dev, self-hosted
 * behind your own proxy) every request is treated as coming from a trusted front end.
 */
export function isFromTrustedEdge(request: NextRequest | Request): boolean {
  const secret = process.env.ORIGIN_SHARED_SECRET;
  if (!secret) return true;
  const presented = request.headers.get("x-origin-auth") ?? "";
  return timingSafeEqualString(presented, secret);
}

export function getClientIp(request: NextRequest | Request): string {
  // The Cloudflare Worker sends the real client address in X-Client-IP (and CF-Connecting-IP). It is only
  // trusted when the request proves it came from that Worker; otherwise anyone calling the origin
  // directly could pick their own rate-limit bucket.
  const trusted = isFromTrustedEdge(request);
  if (trusted) {
    const edgeIp =
      request.headers.get("x-client-ip")?.trim() || request.headers.get("cf-connecting-ip")?.trim();
    if (edgeIp) return edgeIp;
  }
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    // Untrusted callers can prepend anything; the hop appended by the platform's own front end
    // (Cloud Run, most load balancers) is the last entry.
    const pick = trusted ? parts[0] : parts[parts.length - 1];
    if (pick) return pick;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous";
}

export function checkRateLimit(clientIp: string, scope: "mcp" | "api" | "web" | "badge" | "repo"): RateLimitResult {
  // A repository scan downloads and unpacks a whole tarball, so it gets a much smaller quota.
  const RATE_LIMIT_MAX = scope === "repo" ? REPO_RATE_LIMIT_MAX : PUBLIC_RATE_LIMIT_MAX;
  const now = Date.now();
  const key = `${scope}:${clientIp}`;

  // Prune expired buckets opportunistically to keep memory bounded
  if (rateBuckets.size > 1000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAtMs <= now) rateBuckets.delete(k);
    }
  }

  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAtMs <= now) {
    bucket = { count: 0, resetAtMs: now + RATE_WINDOW_SECONDS * 1000 };
    rateBuckets.set(key, bucket);
  }

  bucket.count += 1;
  const remaining = Math.max(0, RATE_LIMIT_MAX - bucket.count);
  const resetSeconds = Math.max(1, Math.ceil((bucket.resetAtMs - now) / 1000));
  const allowed = bucket.count <= RATE_LIMIT_MAX;

  const headers: Record<string, string> = {
    "RateLimit-Policy": `"public-${scope}";q=${RATE_LIMIT_MAX};w=${RATE_WINDOW_SECONDS}`,
    RateLimit: `"public-${scope}";r=${remaining};t=${resetSeconds}`,
    "RateLimit-Limit": String(RATE_LIMIT_MAX),
    "RateLimit-Remaining": String(remaining),
    "RateLimit-Reset": String(resetSeconds),
  };

  if (!allowed) {
    headers["Retry-After"] = String(resetSeconds);
  }

  return {
    allowed,
    limit: RATE_LIMIT_MAX,
    remaining,
    resetSeconds,
    headers,
  };
}

export function problemJson(
  status: number,
  code: string,
  title: string,
  detail: string,
  resolution: string,
  extraHeaders: Record<string, string> = {}
): NextResponse {
  return NextResponse.json(
    {
      type: `${SITE_URL}/docs#errors`,
      title,
      status,
      code,
      detail,
      resolution,
    },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json; charset=utf-8",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        ...extraHeaders,
      },
    }
  );
}
