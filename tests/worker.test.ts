// Edge Worker routing: the canonical-host redirects run before any request reaches the origin.
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS Worker module without type declarations
import worker from "../worker/src/index.js";

const env = { CANONICAL_HOST: "postquantumready.dev", ORIGIN_URL: "https://origin.invalid", ORIGIN_SHARED_SECRET: "s" };
const run = (url: string, method = "GET") => worker.fetch(new Request(url, { method, body: method === "POST" ? "{}" : undefined }), env) as Promise<Response>;

describe("edge worker redirects", () => {
  it("sends www to the apex with path and query intact", async () => {
    const res = await run("https://www.postquantumready.dev/three.ws?x=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://postquantumready.dev/three.ws?x=1");
  });
  it("keeps the method and body for writes to www (308), API and MCP included", async () => {
    const res = await run("https://www.postquantumready.dev/mcp", "POST");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("https://postquantumready.dev/mcp");
  });
  it("redirects workers.dev page views but not its API, MCP or .well-known paths", async () => {
    const page = await run("https://post-quantum-ready.nirholas.workers.dev/methodology");
    expect(page.status).toBe(301);
    expect(page.headers.get("location")).toBe("https://postquantumready.dev/methodology");
    const api = await run("https://post-quantum-ready.nirholas.workers.dev/api/v1/check?domain=x.dev");
    expect(api.status).not.toBe(301);
  });
});

describe("edge worker proxying", () => {
  // Regression: the target used to be new URL(pathname + search, origin), so a path starting
  // with "//" was a protocol-relative URL and the Worker sent X-Origin-Auth to another host.
  it("never sends a request, or the shared secret, to a host other than the origin", async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(input), auth: headers.get("x-origin-auth") });
      return new Response("ok", { status: 200 });
    }) as typeof fetch;
    try {
      for (const path of ["//evil.example/steal?x=1", "///evil.example/a", "/\\\\evil.example/a", "/api/v1/check?domain=x.dev"]) {
        await run(`https://postquantumready.dev${path}`);
      }
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(seen.length).toBeGreaterThan(0);
    for (const { url, auth } of seen) {
      expect(new URL(url).host).toBe("origin.invalid");
      expect(auth).toBe("s");
    }
    expect(seen.at(-1)?.url).toBe("https://origin.invalid/api/v1/check?domain=x.dev");
  });
});

describe("edge worker with the Cloudflare Container binding", () => {
  it("forwards to the SCANNER Durable Object with the secret, client IP and original path", async () => {
    const calls: { name: string; url: string; auth: string | null; ip: string | null; method: string; body: string }[] = [];
    const SCANNER = {
      getByName(name: string) {
        return {
          async fetch(req: Request) {
            calls.push({
              name,
              url: req.url,
              auth: req.headers.get("x-origin-auth"),
              ip: req.headers.get("x-client-ip"),
              method: req.method,
              body: await req.text(),
            });
            return new Response("from container", { status: 200 });
          },
        };
      },
    };
    const realFetch = globalThis.fetch;
    let externalFetches = 0;
    globalThis.fetch = (async () => {
      externalFetches++;
      return new Response("no");
    }) as typeof fetch;
    try {
      const env2 = { CANONICAL_HOST: "postquantumready.dev", ORIGIN_SHARED_SECRET: "s2", SCANNER };
      const get = await worker.fetch(
        new Request("https://postquantumready.dev/api/v1/check?domain=x.dev", { headers: { "cf-connecting-ip": "203.0.113.9" } }),
        env2
      );
      expect(await get.text()).toBe("from container");
      await worker.fetch(new Request("https://postquantumready.dev/mcp", { method: "POST", body: '{"a":1}' }), env2);
      await worker.fetch(new Request("https://postquantumready.dev//evil.example/x"), env2);
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(externalFetches).toBe(0);
    expect(calls.map((c) => c.name)).toEqual(["scanner", "scanner", "scanner"]);
    expect(calls[0]).toMatchObject({ url: "http://container/api/v1/check?domain=x.dev", auth: "s2", ip: "203.0.113.9", method: "GET" });
    expect(calls[1]).toMatchObject({ url: "http://container/mcp", method: "POST", body: '{"a":1}' });
    expect(new URL(calls[2].url).host).toBe("container");
  });
});
