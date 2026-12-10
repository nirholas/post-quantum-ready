import { NextRequest, NextResponse } from "next/server";

const BYPASS_PREFIXES = ["/_next", "/api", "/mcp", "/og", "/.well-known"];
const BYPASS_EXACT = new Set([
  "/server.json",
  "/openapi.json",
  "/sitemap.xml",
  "/robots.txt",
  "/llms.txt",
  "/agents.md",
  "/pricing.md",
  "/og.png",
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
]);

interface MediaRange {
  type: string;
  subtype: string;
  q: number;
}

function parseAcceptHeader(header: string): MediaRange[] {
  return header
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [mediaRaw, ...params] = part.split(";").map((p) => p.trim());
      const [type = "*", subtype = "*"] = mediaRaw.toLowerCase().split("/");
      let q = 1;
      for (const param of params) {
        if (param.toLowerCase().startsWith("q=")) {
          const parsed = Number.parseFloat(param.slice(2));
          if (!Number.isNaN(parsed)) {
            q = Math.max(0, Math.min(1, parsed));
          }
        }
      }
      return { type, subtype, q };
    });
}

function qualityFor(ranges: MediaRange[], targetType: string, targetSubtype: string): number {
  let exact = -1;
  let typeWildcard = -1;
  let fullWildcard = -1;

  for (const r of ranges) {
    if (r.type === targetType && r.subtype === targetSubtype) {
      exact = Math.max(exact, r.q);
    } else if (r.type === targetType && r.subtype === "*") {
      typeWildcard = Math.max(typeWildcard, r.q);
    } else if (r.type === "*" && r.subtype === "*") {
      fullWildcard = Math.max(fullWildcard, r.q);
    }
  }

  if (exact >= 0) return exact;
  if (typeWildcard >= 0) return typeWildcard;
  if (fullWildcard >= 0) return fullWildcard;
  return 0;
}

function explicitMarkdownQuality(ranges: MediaRange[]): number {
  let best = 0;
  for (const r of ranges) {
    if (r.type === "text" && r.subtype === "markdown") {
      best = Math.max(best, r.q);
    }
  }
  return best;
}

function appendVaryAccept(response: NextResponse): NextResponse {
  const existing = response.headers.get("Vary");
  if (!existing) {
    response.headers.set("Vary", "Accept");
  } else if (
    !existing
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .includes("accept")
  ) {
    response.headers.set("Vary", `${existing}, Accept`);
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Never intercept non-GET/HEAD or internal/API/static endpoints
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }
  if (
    BYPASS_EXACT.has(pathname) ||
    BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return NextResponse.next();
  }

  // Never interfere with Next.js App Router RSC/prefetch navigation
  if (
    request.headers.has("rsc") ||
    request.headers.has("next-router-state-tree") ||
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch")
  ) {
    return NextResponse.next();
  }

  const accept = request.headers.get("accept");
  if (!accept || !accept.trim()) {
    return appendVaryAccept(NextResponse.next());
  }

  const ranges = parseAcceptHeader(accept);
  const mdExplicitQ = explicitMarkdownQuality(ranges);
  const htmlQ = qualityFor(ranges, "text", "html");
  const mdAnyQ = qualityFor(ranges, "text", "markdown");

  // Prefer Markdown when explicitly requested with quality >= HTML
  if (mdExplicitQ > 0 && mdExplicitQ >= htmlQ) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = "/api/markdown";
    rewriteUrl.search = "";
    rewriteUrl.searchParams.set("path", pathname);
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-markdown-path", pathname);
    return NextResponse.rewrite(rewriteUrl, {
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Reject when client explicitly accepts neither text/html nor text/markdown
  if (htmlQ === 0 && mdAnyQ === 0) {
    return new NextResponse("Not Acceptable\n", {
      status: 406,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        Vary: "Accept",
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    });
  }

  return appendVaryAccept(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/|mcp|og/|\\.well-known/|favicon\\.ico|icon\\.svg|apple-icon\\.png|icon-\\d+\\.png|manifest\\.webmanifest|og\\.png|robots\\.txt|sitemap\\.xml|llms\\.txt|agents\\.md|pricing\\.md|server\\.json|openapi\\.json).*)",
  ],
};
