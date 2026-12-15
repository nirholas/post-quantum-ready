// Edge front for Post-Quantum Ready.
//
// Workers cannot open raw TCP sockets to Cloudflare-hosted IPs, and the scanner must handshake
// with any public site (many sit behind Cloudflare). So the app runs in a container and this
// Worker is the public front door: it forwards every request unchanged, proves itself to the app
// with a shared secret, and passes the real client IP for per-client rate limiting.
//
// The container is a Cloudflare Container (the SCANNER Durable Object binding, see scanner.js)
// when the Worker is deployed with it, or any HTTPS origin at ORIGIN_URL otherwise.

// One long-lived container serves every request; the Durable Object queues concurrent ones.
export const SCANNER_INSTANCE = "scanner";

const HOP_BY_HOP = ["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "te", "trailer"];

export default {
  /**
   * @param {Request} request
   * @param {{ ORIGIN_URL?: string, ORIGIN_SHARED_SECRET: string, CANONICAL_HOST?: string, SCANNER?: DurableObjectNamespace }} env
   */
  async fetch(request, env) {
    const incoming = new URL(request.url);
    // www is an alias of the apex: send every request there, keeping method and body (308) for writes.
    if (env.CANONICAL_HOST && incoming.hostname === `www.${env.CANONICAL_HOST}`) {
      const status = request.method === "GET" || request.method === "HEAD" ? 301 : 308;
      return Response.redirect(`https://${env.CANONICAL_HOST}${incoming.pathname}${incoming.search}`, status);
    }
    // Send page views on the old workers.dev address to the canonical domain. API, MCP and
    // .well-known calls are proxied as before so existing clients and POST bodies keep working.
    if (
      env.CANONICAL_HOST &&
      incoming.hostname.endsWith(".workers.dev") &&
      (request.method === "GET" || request.method === "HEAD") &&
      !/^\/(api|mcp|sse|\.well-known)(\/|$)/.test(incoming.pathname)
    ) {
      return Response.redirect(`https://${env.CANONICAL_HOST}${incoming.pathname}${incoming.search}`, 301);
    }
    // The container answers on any host name; ORIGIN_URL is only needed without the binding.
    const origin = new URL(env.SCANNER ? "http://container" : env.ORIGIN_URL);
    // Copy the path onto the origin URL instead of resolving it against the origin: a path such
    // as "//evil.example/x" resolves as a protocol-relative URL to another host, which would
    // receive X-Origin-Auth (the shared secret) and the client's headers.
    const target = new URL(origin.href);
    target.pathname = incoming.pathname;
    target.search = incoming.search;
    if (target.host !== origin.host) return problem(400, "Bad request", "The request path is not valid.");

    const headers = new Headers(request.headers);
    for (const h of HOP_BY_HOP) headers.delete(h);
    const clientIp = request.headers.get("cf-connecting-ip") || "";
    headers.set("x-client-ip", clientIp);
    headers.set("x-origin-auth", env.ORIGIN_SHARED_SECRET);
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", "https");
    headers.delete("host");

    const init = {
      method: request.method,
      headers,
      redirect: "manual",
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      duplex: "half",
    };

    let upstream;
    try {
      upstream = env.SCANNER
        ? await env.SCANNER.getByName(SCANNER_INSTANCE).fetch(new Request(target.toString(), init))
        : await fetch(target.toString(), init);
    } catch (err) {
      return problem(502, "Origin unreachable", "The scanner origin did not answer. Try again in a few seconds.");
    }

    const out = new Headers(upstream.headers);
    const location = out.get("location");
    if (location) {
      try {
        const loc = new URL(location, target);
        if (loc.host === origin.host) {
          loc.protocol = "https:";
          loc.host = incoming.host;
          out.set("location", loc.toString());
        }
      } catch {
        // A malformed Location header is passed through untouched.
      }
    }
    out.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
  },
};

function problem(status, title, detail) {
  return new Response(JSON.stringify({ type: "about:blank", title, status, detail }), {
    status,
    headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
  });
}
