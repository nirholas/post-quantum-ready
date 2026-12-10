import { buildApiCatalog } from "@/lib/discovery";
import { SITE_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export function GET() {
  return new Response(`${JSON.stringify(buildApiCatalog(), null, 2)}\n`, {
    status: 200,
    headers: {
      "Content-Type":
        'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"; charset=utf-8',
      Link: `<${SITE_URL}/.well-known/api-catalog>; rel="api-catalog", <${SITE_URL}/api/v1/check>; rel="item", <${SITE_URL}/openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"`,
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      Vary: "Accept",
    },
  });
}
