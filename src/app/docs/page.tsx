import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { MCP_URL, SITE_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Developer Docs & MCP Server - Post-Quantum Ready",
  description:
    "Connect any AI agent via Streamable HTTP MCP, query the public JSON API, or request Markdown representations for live post-quantum TLS checks.",
  alternates: {
    canonical: "/docs",
  },
};

export default function DocsPage() {
  const mcpConfigSnippet = `{
  "mcpServers": {
    "post-quantum-ready": {
      "type": "http",
      "url": "${MCP_URL}"
    }
  }
}`;

  return (
    <DocShell
      title="Developer Docs & MCP Server"
      subtitle="Public, free, read-only interfaces for AI agents, scripts, and CI pipelines. No API key or OAuth required."
    >
      <section aria-labelledby="mcp-heading">
        <h2 id="mcp-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Streamable HTTP MCP server
        </h2>
        <p className="mt-2 text-[#666666]">
          Connect any Model Context Protocol client to{" "}
          <code className="rounded bg-[#f5f5f5] px-1.5 py-0.5 font-mono text-[13px] text-[#171717]">
            {MCP_URL}
          </code>{" "}
          using Streamable HTTP without credentials. All tools are public, read-only, and return
          both readable text and typed <code className="font-mono text-[13px]">structuredContent</code>{" "}
          conforming to their JSON <code className="font-mono text-[13px]">outputSchema</code>.
        </p>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">Available tools</h3>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-[#444444]">
          <li>
            <code className="font-mono text-[13px] text-[#171717]">check_domain</code>: Run a live
            raw TLS 1.3 handshake offering <code className="font-mono text-[13px]">X25519MLKEM768</code>{" "}
            and inspect the full X.509 certificate chain for any public domain. Accepts{" "}
            <code className="font-mono text-[13px]">domain</code> and optional{" "}
            <code className="font-mono text-[13px]">response_format</code> (
            <code className="font-mono text-[13px]">markdown</code> or{" "}
            <code className="font-mono text-[13px]">json</code>). Complete results are cached for 5
            minutes.
          </li>
          <li>
            <code className="font-mono text-[13px] text-[#171717]">get_scoring_methodology</code>:
            Retrieve the complete 100-point rubric, grade boundaries, and Chrome and Apple March 15,
            2027 ECDSA P-256 CA distrust rules without running a network scan.
          </li>
          <li>
            <code className="font-mono text-[13px] text-[#171717]">get_developer_docs</code>:
            Retrieve this MCP, REST API, rate-limit, and error-model documentation as Markdown and
            structured metadata.
          </li>
        </ul>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">Client configuration</h3>
        <p className="mt-2 text-[#666666]">
          Add the server in{" "}
          <a
            href="https://fx.sh"
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[13px] text-[#171717] underline underline-offset-2"
          >
            fx
          </a>{" "}
          with one command:
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md border border-[#eaeaea] bg-[#fafafa] p-3.5 font-mono text-[12px] leading-[1.6] text-[#171717]">
          <code>{`fx mcp add post-quantum-ready ${MCP_URL}`}</code>
        </pre>

        <p className="mt-4 text-[#666666]">
          Other CLI agents (Claude Code, Codex):
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md border border-[#eaeaea] bg-[#fafafa] p-3.5 font-mono text-[12px] leading-[1.6] text-[#171717]">
          <code>{`claude mcp add --transport http post-quantum-ready ${MCP_URL}\ncodex mcp add post-quantum-ready --url ${MCP_URL}`}</code>
        </pre>

        <p className="mt-4 text-[#666666]">
          Or add it to any MCP client configuration file (Cursor, Claude Desktop, OpenCode, VS
          Code):
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md border border-[#eaeaea] bg-[#fafafa] p-3.5 font-mono text-[12px] leading-[1.6] text-[#171717]">
          <code>{mcpConfigSnippet}</code>
        </pre>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">MCP resources and discovery</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#444444]">
          <li>
            Resources: <code className="font-mono text-[13px]">mcp://server-card.json</code>,{" "}
            <code className="font-mono text-[13px]">post-quantum-ready://methodology</code>, and{" "}
            <code className="font-mono text-[13px]">post-quantum-ready://docs</code>
          </li>
          <li>
            AI Catalog:{" "}
            <a href="/.well-known/ai-catalog.json" className="underline underline-offset-2">
              /.well-known/ai-catalog.json
            </a>
          </li>
          <li>
            Remote Server Card:{" "}
            <a href="/mcp/server-card" className="underline underline-offset-2">
              /mcp/server-card
            </a>{" "}
            (and compatibility copy at{" "}
            <a href="/.well-known/mcp/server-card.json" className="underline underline-offset-2">
              /.well-known/mcp/server-card.json
            </a>
            )
          </li>
          <li>
            Registry Manifest:{" "}
            <a href="/server.json" className="underline underline-offset-2">
              /server.json
            </a>
          </li>
          <li>
            Agent Skills Index:{" "}
            <a href="/.well-known/agent-skills/index.json" className="underline underline-offset-2">
              /.well-known/agent-skills/index.json
            </a>
          </li>
        </ul>
      </section>

      <section id="api" aria-labelledby="api-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="api-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Public versioned JSON API
        </h2>
        <p className="mt-2 text-[#666666]">
          Call{" "}
          <code className="rounded bg-[#f5f5f5] px-1.5 py-0.5 font-mono text-[13px] text-[#171717]">
            GET {SITE_URL}/api/v1/check?domain=cloudflare.com
          </code>{" "}
          to inspect a public domain and receive the full JSON readiness report. Complete results
          are served from in-memory cache for 5 minutes (<code className="font-mono text-[13px]">X-Cache: HIT</code>{" "}
          or <code className="font-mono text-[13px]">MISS</code>).
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#444444]">
          <li>
            OpenAPI 3.1 contract:{" "}
            <a href="/openapi.json" className="underline underline-offset-2">
              /openapi.json
            </a>
          </li>
          <li>
            RFC 9727 API catalog:{" "}
            <a href="/.well-known/api-catalog" className="underline underline-offset-2">
              /.well-known/api-catalog
            </a>
          </li>
          <li>
            Versioning policy: stable REST endpoints live under{" "}
            <code className="font-mono text-[13px]">/api/v1</code>; breaking changes require a new
            major path.
          </li>
        </ul>
      </section>

      <section id="errors" aria-labelledby="errors-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="errors-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Errors, rate limits, and SSRF protection
        </h2>
        <p className="mt-2 text-[#666666]">
          Errors on <code className="font-mono text-[13px]">/api/v1/check</code> use RFC 9457{" "}
          <code className="font-mono text-[13px]">application/problem+json</code> with a stable{" "}
          <code className="font-mono text-[13px]">code</code>, <code className="font-mono text-[13px]">detail</code>,
          and <code className="font-mono text-[13px]">resolution</code> hint (<code className="font-mono text-[13px]">400</code>{" "}
          for invalid or blocked targets, <code className="font-mono text-[13px]">405</code> for
          unsupported methods, <code className="font-mono text-[13px]">429</code> when quota is
          exceeded, and <code className="font-mono text-[13px]">502</code> if the target handshake
          fails).
        </p>
        <p className="mt-3 text-[#666666]">
          Both <code className="font-mono text-[13px]">/mcp</code> and{" "}
          <code className="font-mono text-[13px]">/api/v1/check</code> allow 60 requests per client
          IP per 60 seconds and return IETF <code className="font-mono text-[13px]">RateLimit-Policy</code>{" "}
          and <code className="font-mono text-[13px]">RateLimit</code> headers (plus{" "}
          <code className="font-mono text-[13px]">Retry-After</code> on 429). DNS is resolved once
          per probe, private/loopback/link-local/NAT64/reserved IP ranges are rejected, and all
          sockets pin directly to the validated public IP on port 443.
        </p>
      </section>

      <section aria-labelledby="negotiation-heading" className="border-t border-[#eaeaea] pt-8">
        <h2
          id="negotiation-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Markdown content negotiation and scope
        </h2>
        <p className="mt-2 text-[#666666]">
          Every public page (<code className="font-mono text-[13px]">/</code>,{" "}
          <code className="font-mono text-[13px]">/docs</code>,{" "}
          <code className="font-mono text-[13px]">/methodology</code>,{" "}
          <code className="font-mono text-[13px]">/about</code>,{" "}
          <code className="font-mono text-[13px]">/contact</code>,{" "}
          <code className="font-mono text-[13px]">/privacy</code>, and cached domain pages)
          supports <code className="font-mono text-[13px]">Accept: text/markdown</code> with{" "}
          <code className="font-mono text-[13px]">Content-Type: text/markdown; charset=utf-8</code>{" "}
          and <code className="font-mono text-[13px]">Vary: Accept</code>. All interfaces are
          public, read-only, and free (see{" "}
          <a href="/pricing.md" className="underline underline-offset-2">
            pricing.md
          </a>{" "}
          and{" "}
          <Link href="/methodology" className="underline underline-offset-2">
            scoring methodology
          </Link>
          ). There are no write APIs, OAuth scopes, webhooks, or paid tiers.
        </p>
      </section>
    </DocShell>
  );
}
