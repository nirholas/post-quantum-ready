# post-quantum-ready — agent ledger
Last run: 2026-12-14 · Status: done for now (deploy awaits Workers Paid)

## Project
Post-Quantum Ready grades public websites on post-quantum readiness: a raw TLS 1.3 handshake
tests hybrid ML-KEM key exchange, server preference and CNSA 2.0 groups; it reads the X.509 chain,
DNSSEC and CAA and scores 0–100 with a fix list. It also scans source code for quantum-vulnerable
crypto and serves a sourced deadline dataset. One TypeScript codebase ships a Next.js 16 web app +
REST API + remote MCP server (`src/`, container behind a Cloudflare Worker in `worker/`), the
`post-quantum-ready` npm CLI + stdio MCP (`cli/`, esbuild), a Claude Code plugin, a Gemini
extension and a skill. pnpm 12.26 (pinned), Node ≥ 22.20. Test: `pnpm test` (vitest),
`pnpm typecheck`, `pnpm build`, `pnpm build:cli`. Live at postquantumready.dev.

## Audit findings (2026-12-14), severity order

| # | Sev | Where | Finding |
|---|---|---|---|
| P1 | High | worker/src/index.js:33 | The Worker resolved `pathname + search` against the origin URL. A path starting with `//` is protocol-relative, so `https://postquantumready.dev//evil.example/x` made the Worker fetch evil.example **with `X-Origin-Auth` (ORIGIN_SHARED_SECRET)**, X-Client-IP and the client's headers. With the secret anyone can call the origin as the Worker and pick their own rate-limit bucket. Cloudflare's default URL normalization may merge `//` before the Worker sees it; not verified, and not probed live because a hit would leak the real secret. |
| P2 | High | Dockerfile:7,13 | Dependabot moved the image to node:26-slim; Node 25+ ships no corepack, so `corepack enable` fails and the image cannot build. |
| P3 | Med | src/lib/scan-service.ts:121-150 | Rate-limit buckets keyed by full client IP: an IPv6 client rotates through its /64 to skip every quota (repo scans: 6/min, each up to a 60 MB download), and the table only drops expired entries, so it grows per address. |
| P4 | Low | src/lib/tls-probe.ts:146 | The private-address blocklist misses deprecated IPv6 forms (IPv4-compatible `::a.b.c.d`, site-local `fec0::/10`, 6to4 `2002::/16` wrapping private v4). Connections are pinned to the checked IP, so DNS rebinding is not possible; these forms are not normally routable. |
| P5 | Low | src/lib/scan-service.ts:110 | With ORIGIN_SHARED_SECRET unset, every request is "from the trusted edge" (documented for local dev). A production container started without the secret trusts spoofed X-Client-IP silently. |

Checked and fine: probes connect to the resolved, checked IP (no rebinding), tarball scan caps download/unpack size and concurrency, badge SVGs contain only fixed strings, problem+json errors, security headers (no CSP: Next inline scripts need per-request nonces).

## Done
- [server] 2026-12-15 (this commit): the origin was Google Cloud Run, gone with GCP, so the site answered 500/503. The app now runs as a Cloudflare Container behind the same Worker: `worker/src/scanner.js` (Durable Object, `enableInternet: true`, instance `basic`, 15 min idle timeout, readiness on /api/v1/research), `worker/src/main.js` entry, `wrangler.toml` `[[containers]]` with Durable Object scheduling, the Worker forwards to `SCANNER.getByName("scanner")` and falls back to ORIGIN_URL without the binding. Container-path test; `docs/deploy.md`.
- [server] 2026-12-15: rotated ORIGIN_SHARED_SECRET on the live Worker (`wrangler secret put`, new random 32-byte value). The old value only ever unlocked the dead Cloud Run origin.
- [server] f8da518: claim ledger.
- [server] cb3b53c: P1 fixed. The Worker copies the path onto the origin URL and refuses any other host; regression test (fails on the old Worker, passes now).
- [server] 9d10c1c: P2 fixed. Each Docker stage installs the pnpm pinned in `packageManager`.
- [server] 6adc52e: P3 fixed. IPv6 shares one bucket per /64 (`rateLimitSubject`), table capped at 50,000; tests.
- [server] 9512485: P4 + P5 fixed. Blocklist expands IPv6 and covers ::/96, written-out mapped v4, fec0::/10, 100::/64, Teredo, 6to4-wrapped private v4 (35-case test; 10 fail on the old function); one-time warning when production runs without ORIGIN_SHARED_SECRET.

## Verified
- [server] 2026-12-15: Worker tests 5/5 (incl. container path); `wrangler deploy --dry-run` bundles (5 KB), resolves the SCANNER binding and builds the Docker image locally.
- [server] Docker (P2): image built from `git archive HEAD` on node:26-slim with the pinned pnpm; container served `/`, `/api/v1/research`, `/openapi.json`, `/llms.txt` with 200.
- [server] Clean worktree, pnpm 12.26.0 (pinned): `pnpm test` 138 passed, 4 skipped (live probes, LIVE=1 only) before my changes; new tests pass; `pnpm typecheck` (TypeScript 7.0.2 from Dependabot) exit 0.
- [server] After all fixes: `pnpm test` 175 passed, 4 skipped; `pnpm typecheck` OK; `pnpm build` (Next 16.5.1, Turbopack, TypeScript 7 check) exit 0. Worker and blocklist regression tests fail on the old code.

## Failed

## Skipped
- [server] CSP → Next app-router inline scripts need per-request nonces, which forces dynamic rendering of every page; headers already set nosniff, XFO DENY (except /embed), Referrer-Policy, Permissions-Policy, HSTS at the Worker.

## Awaiting owner
- [server] **Upgrade Cloudflare account 207e20… (holds postquantumready.dev) to Workers Paid** ($5/month; Containers are refused on Free). Then: `cd worker && npx wrangler deploy` with a token that has Workers Scripts, Routes and Containers edit (Docker running locally). The secret is already set. Check with the three curl lines in docs/deploy.md, including a Cloudflare-hosted target. Until then the site answers 500.

## Backlog
- [server] (low/low) Vendor the Geist fonts for OG cards instead of fetching Google Fonts at runtime (works without them today).

## Ideas for other repos
- [server] Any Worker/edge proxy: build the upstream URL by setting pathname/search on the origin URL, never `new URL(path, origin)`, and assert the host. Any per-IP limiter: bucket IPv6 by /64.
