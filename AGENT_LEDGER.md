# post-quantum-ready — agent ledger
Last run: 2026-12-14 · Status: in progress (claimed by the pq-agent-wallets server session)

## Project
Post-Quantum Ready grades public websites on post-quantum readiness: a raw TLS 1.3 handshake
tests hybrid ML-KEM key exchange, server preference and CNSA 2.0 groups; it reads the X.509 chain,
DNSSEC and CAA and scores 0–100 with a fix list. It also scans source code for quantum-vulnerable
crypto and serves a sourced deadline dataset. One TypeScript codebase ships a Next.js 16 web app +
REST API + remote MCP server (`src/`, container behind a Cloudflare Worker in `worker/`), the
`post-quantum-ready` npm CLI + stdio MCP (`cli/`, esbuild), a Claude Code plugin, a Gemini
extension and a skill. pnpm 12.26 (pinned), Node ≥ 22.20. Test: `pnpm test` (vitest),
`pnpm typecheck`, `pnpm build`, `pnpm build:cli`. Live at postquantumready.dev.

## Done

## Verified

## Failed

## Skipped

## Awaiting owner

## Backlog

## Ideas for other repos
