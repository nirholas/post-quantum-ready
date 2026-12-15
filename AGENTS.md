# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this is

Post-Quantum Ready grades public websites on post-quantum readiness. It runs a raw TLS 1.3
handshake to test hybrid ML-KEM key exchange, server preference and CNSA 2.0 groups, reads the
X.509 chain, DNSSEC and CAA, and scores the result. It also scans source code for
quantum-vulnerable crypto and serves a sourced deadline dataset. One codebase ships as:

- a Next.js web app, REST API and remote MCP server (`src/`), run as a container (Node 24+,
  OpenSSL 3.5) behind a Cloudflare Worker (`worker/`). The container is a Cloudflare Container
  the Worker starts (`worker/src/scanner.js`, Workers Paid plan); see `docs/deploy.md`. The
  scanner needs raw TCP sockets to arbitrary hosts, so it cannot run inside the Worker;
- the `post-quantum-ready` npm package (`cli/`): the CLI and a stdio MCP server, bundled from the
  same `src/lib` code with esbuild;
- a Claude Code plugin (`.claude-plugin/`), a Gemini CLI extension (`gemini-extension.json`) and an
  agent skill (`skills/post-quantum-ready/SKILL.md`).

## Source of truth

- `src/lib/mcp-tools.ts` defines the MCP tools for both the remote server (`src/app/mcp/route.ts`
  via `src/lib/mcp-server.ts`) and the stdio server in the CLI. Change tools there, once.
- `src/data/pq-research.json` is the deadline dataset read by the site, `/api/v1/research`, the
  `get_pq_deadlines` tool and the CLI. New entries need a primary source link (`research/README.md`
  describes the fields).
- `public/llms.txt` is the site's served `llms.txt`, and `/llms-full.txt`
  (`src/app/llms-full.txt/route.ts`) is built from it plus the page content in
  `src/lib/site-content.ts`. A repository-root `llms.txt` is not served by the site.
- The release version (currently 1.2.0) is repeated in `cli/package.json`, `server.json`,
  `.claude-plugin/plugin.json`, `gemini-extension.json` and `MCP_SERVER_VERSION` in
  `src/lib/site-content.ts`. Bump them together. The root `package.json` is the private web app
  and has its own version.

## Layout

```
src/lib/tls-probe.ts      raw TLS 1.3 ClientHello builder and handshake probes
src/lib/dns-probe.ts      DNSSEC and CAA over DNS-over-HTTPS
src/lib/scoring.ts        the rubric
src/lib/code-scan.ts      source-code rules (github-scan.ts fetches repos, code-scan-fs.ts walks folders)
src/lib/mcp-tools.ts      MCP tools shared by the remote and stdio servers
src/lib/scan-service.ts   scan entry point, rate limiting, client IP from the Worker
src/lib/site-content.ts   site URLs, names, version and page Markdown
src/app/                  Next.js pages, /api/v1/*, /mcp, /openapi.json, /.well-known/*
src/data/pq-research.json sourced post-quantum deadline timeline
cli/                      the post-quantum-ready npm package (CLI + stdio MCP), built by cli/build.mjs
worker/                   Cloudflare Worker front: wrangler.toml, src/index.js (proxy), src/scanner.js (Container), src/main.js (entry)
public/                   static files: llms.txt, agents.md, pricing.md, robots.txt, icons
docs/                     guides: enable-ml-kem.md, the December 2026 briefing
research/                 notes on the deadline dataset
skills/                   the agent skill
tests/                    vitest suites
```

## Commands

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # vitest; tests/cli.test.ts builds cli/dist first
LIVE=1 pnpm test  # also runs tests/probe-live.test.ts against real hosts (needs outbound 443 and DoH)
pnpm typecheck
pnpm build
pnpm build:cli    # bundle cli/dist/cli.mjs
docker build -t post-quantum-ready . && docker run -p 8080:8080 post-quantum-ready
```

Node 22.20 or newer for the web app (the CLI targets Node 20). pnpm is pinned in `packageManager`.
There is no CI workflow in this repository; run the tests before you push.

## Conventions

- The probe only targets public hosts. Do not weaken the SSRF protection that blocks private and
  internal hostnames, localhost and raw IP addresses.
- `ORIGIN_SHARED_SECRET` must be set on both the Worker and the container so only the Worker can
  vouch for client IPs. Never commit it or any other secret; `.env` files are gitignored.
- The public API returns RFC 9457 `application/problem+json` errors and IETF `RateLimit` headers.
  Keep both when adding endpoints.
- `pq-allow: <reason>` on a line, or `pq-allow-file: <reason>` near the top of a file, marks a
  deliberate exception for the code scanner. `src/lib/code-scan.ts` uses `pq-allow-file` because it
  names every pattern it looks for.
- The TLS probe core was adapted from rauchg/ismywebsitepostquantum (MIT). Keep both copyright
  lines in `LICENSE`.
- Add tests next to the behavior you change.
