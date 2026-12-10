import { NextRequest, NextResponse } from "next/server";
import { queryEvents, RESEARCH, RESEARCH_CATEGORIES, daysUntil } from "@/lib/research";
import { problemJson } from "@/lib/scan-service";
import { SITE_URL } from "@/lib/site-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPES = new Set(["upcoming", "past", "all"]);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  Link: `<${SITE_URL}/openapi.json>; rel="service-desc", <${SITE_URL}/research>; rel="alternate"; type="text/html"`,
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: { ...CORS, "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Cache-Control": "public, max-age=3600" },
  });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const scope = params.get("scope") ?? "all";
  const category = params.get("category") ?? undefined;
  const limitRaw = params.get("limit");
  const limit = limitRaw === null ? undefined : Number.parseInt(limitRaw, 10);

  if (!SCOPES.has(scope)) {
    return problemJson(400, "invalid_scope", "Invalid scope", `Unknown scope '${scope}'.`, "Use scope=upcoming, past or all.", CORS);
  }
  if (category && !RESEARCH_CATEGORIES.includes(category as (typeof RESEARCH_CATEGORIES)[number])) {
    return problemJson(
      400,
      "invalid_category",
      "Invalid category",
      `Unknown category '${category}'.`,
      `Use one of: ${RESEARCH_CATEGORIES.join(", ")}.`,
      CORS
    );
  }
  if (limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
    return problemJson(400, "invalid_limit", "Invalid limit", "limit must be a positive integer.", "Pass limit=10, for example.", CORS);
  }

  const now = new Date();
  const events = queryEvents({
    scope: scope as "upcoming" | "past" | "all",
    category,
    jurisdiction: params.get("jurisdiction") ?? undefined,
    query: params.get("q") ?? undefined,
    limit,
    now,
  }).map((event) => ({ ...event, days_until: daysUntil(event, now) }));

  return NextResponse.json(
    {
      updated: RESEARCH.updated,
      generated_at: now.toISOString(),
      count: events.length,
      events,
      standards: params.get("include") === "events" ? undefined : RESEARCH.standards,
      faq: params.get("include") === "events" ? undefined : RESEARCH.faq,
      source: `${SITE_URL}/research`,
    },
    { headers: { ...CORS, "Cache-Control": "public, max-age=300, s-maxage=3600" } }
  );
}
