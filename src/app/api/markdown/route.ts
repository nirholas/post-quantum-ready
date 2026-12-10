import { researchMarkdown } from "@/lib/research";
import { NextRequest } from "next/server";
import { getCachedReport } from "@/lib/scan-cache";
import {
  ABOUT_MARKDOWN,
  CODE_MARKDOWN,
  CONTACT_MARKDOWN,
  DOCS_MARKDOWN,
  formatReportMarkdown,
  HOME_MARKDOWN,
  MCP_URL,
  METHODOLOGY_MARKDOWN,
  NOT_FOUND_MARKDOWN,
  PRIVACY_MARKDOWN,
  SITE_URL,
} from "@/lib/site-content";
import { normalizeDomain } from "@/lib/tls-probe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATIC_ASSET_EXT_RE =
  /\.(?:txt|md|ico|xml|png|jpe?g|gif|webp|svg|json|js|mjs|cjs|css|map|webmanifest|html?|php|env|woff2?|ttf|otf)$/i;

const STATIC_PAGES: Record<string, string> = {
  "/": HOME_MARKDOWN,
  "/docs": DOCS_MARKDOWN,
  "/methodology": METHODOLOGY_MARKDOWN,
  "/code": CODE_MARKDOWN,
  "/research": researchMarkdown(),
  "/about": ABOUT_MARKDOWN,
  "/contact": CONTACT_MARKDOWN,
  "/privacy": PRIVACY_MARKDOWN,
};

function markdownResponse(body: string, status: number, cacheControl: string): Response {
  const headers: Record<string, string> = {
    "Content-Type": "text/markdown; charset=utf-8",
    Vary: "Accept",
    "Cache-Control": cacheControl,
    "Access-Control-Allow-Origin": "*",
  };
  if (status === 404) {
    headers["X-Robots-Tag"] = "noindex";
  }
  return new Response(body, { status, headers });
}

export async function GET(request: NextRequest) {
  const rawPath =
    request.headers.get("x-markdown-path") ||
    request.nextUrl.searchParams.get("path") ||
    "/";
  const normalizedPath =
    rawPath.length > 1 && rawPath.endsWith("/") ? rawPath.slice(0, -1) : rawPath;

  const staticContent = STATIC_PAGES[normalizedPath];
  if (staticContent) {
    return markdownResponse(staticContent, 200, "public, s-maxage=300, stale-while-revalidate=600");
  }

  // Check if path is a single-segment public domain (e.g. /vercel.com)
  const segments = normalizedPath.split("/").filter(Boolean);
  if (segments.length === 1) {
    const candidate = decodeURIComponent(segments[0]).trim();
    if (candidate && candidate.includes(".") && !STATIC_ASSET_EXT_RE.test(candidate)) {
      try {
        const domain = normalizeDomain(candidate);
        const cached = await getCachedReport(domain);
        if (cached) {
          return markdownResponse(
            formatReportMarkdown(cached, true),
            200,
            "public, s-maxage=60, stale-while-revalidate=300"
          );
        }
        const uncachedMd = `# Post-Quantum TLS Check: ${domain}

No cached scan report is currently stored for \`${domain}\`.

Run a live TLS 1.3 \`X25519MLKEM768\` handshake and X.509 certificate chain check using any of these public interfaces:

- Streamable HTTP MCP server: connect to \`${MCP_URL}\` and call \`check_domain\` with \`{"domain": "${domain}"}\`.
- Public JSON API: \`GET ${SITE_URL}/api/v1/check?domain=${encodeURIComponent(domain)}\`
- Interactive web report: ${SITE_URL}/${encodeURIComponent(domain)}

Learn more in the [developer docs](${SITE_URL}/docs) or [scoring methodology](${SITE_URL}/methodology).
`;
        return markdownResponse(uncachedMd, 200, "public, max-age=0, must-revalidate");
      } catch {
        // Fall through to 404 Markdown
      }
    }
  }

  return markdownResponse(NOT_FOUND_MARKDOWN, 404, "no-store");
}
