import { NextRequest } from "next/server";
import { normalizeDomain, probeWebsite } from "@/lib/tls-probe";
import { scoreProbeResult } from "@/lib/scoring";
import { getCachedReport, setCachedReport } from "@/lib/scan-cache";
import { renderFallbackOgImage, renderReportOgImage } from "@/lib/og-card";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const dynamicParams = true;
export const revalidate = 300;
export const maxDuration = 15;

export async function generateStaticParams() {
  return [];
}

const OG_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
  "CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
  "Vercel-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ domain: string }> }
) {
  const { domain: rawParam } = await context.params;
  const rawDomain = decodeURIComponent(rawParam || "");

  let domain: string;
  try {
    domain = normalizeDomain(rawDomain);
  } catch {
    return renderFallbackOgImage(undefined, OG_CACHE_HEADERS);
  }

  const cached = await getCachedReport(domain);
  if (cached) {
    return renderReportOgImage(cached, OG_CACHE_HEADERS);
  }

  try {
    const probe = await probeWebsite(domain);
    const report = scoreProbeResult(probe);
    if (report.raw.certificatesAvailable && report.raw.minTlsVersion !== "inconclusive") {
      await setCachedReport(domain, report);
    }
    return renderReportOgImage(report, OG_CACHE_HEADERS);
  } catch {
    return renderFallbackOgImage(domain, {
      "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120",
      "CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      "Vercel-CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    });
  }
}
