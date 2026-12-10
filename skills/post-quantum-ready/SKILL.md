---
name: post-quantum-ready
description: Audit a website or API for post-quantum readiness. Use when the user asks whether a domain supports ML-KEM / X25519MLKEM768, is safe from harvest-now-decrypt-later, will break on the 2027-03-15 P-256 CA distrust, meets CNSA 2.0, or wants a post-quantum grade, fix list, CI gate or README badge for their site.
---

# Post-Quantum Ready

Grades any public domain from A+ to F on post-quantum TLS (hybrid ML-KEM key exchange) and certificate readiness, with a concrete fix list. Source: https://github.com/nirholas/post-quantum-ready

## Pick the fastest path

1. **MCP tools available?** Call `check_domain` with `{ "domain": "example.com" }`. Use `get_pq_deadlines` for the sourced timeline and `get_scoring_methodology` to explain a score.
2. **Shell available?** Run `npx -y post-quantum-ready example.com --json`. Several domains: list them. Markdown for a PR: `--markdown`.
3. **HTTP only?** `GET https://postquantumready.dev/api/v1/check?domain=example.com` returns the same JSON report.

## Scanning code, not just the site

- Local repo: `npx -y post-quantum-ready code .` (exit 1 when fixes are needed, `--json` for machine output, `--strict` to fail on classical signatures too).
- Public GitHub repo: MCP `scan_repository` with `{ "repo": "owner/name" }`, or `GET https://postquantumready.dev/api/v1/scan-repo?repo=owner/name`.
- Files you already have open: MCP `scan_source` with `{ "files": [{ "path": "src/crypto.ts", "content": "..." }] }`.
- Verdict `fix` means classical key exchange, a TLS setting, an old runtime or weak symmetric crypto: fix first, since recorded data can be decrypted later. `plan` means classical signatures only. Mark deliberate exceptions with `pq-allow: <reason>` on the line.

## Reading the report

- `grade` and `overallScore` (0 to 100): traffic 60 points (key exchange 45, protocol 15), certificates 40 (algorithm 28, lifetime 12).
- `traffic`: whether X25519MLKEM768 (0x11ec) or another hybrid group was negotiated. Classical-only key exchange means recorded traffic can be decrypted later.
- `chromeP256CaDeprecation`: a CA in the chain signs with P-256 and will be distrusted by Chrome, Edge and Apple on 2027-03-15. Treat as urgent.
- `extended`: zero-point checks: server prefers PQ (HelloRetryRequest), CNSA 2.0 groups (SecP384r1MLKEM1024, MLKEM1024), DNSSEC, CAA.
- `recommendations`: ordered fixes. Present them in order, with the provider-specific step when `provider` is set.

## Common fixes

- Behind Cloudflare, Fastly, Akamai, AWS CloudFront or Google Cloud: hybrid ML-KEM is usually on by default; check the origin and any self-managed load balancer.
- Self-hosted: OpenSSL 3.5+ or BoringSSL, then set groups to `X25519MLKEM768:X25519:secp256r1`. nginx: `ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;`. Go 1.24+ enables it by default.
- P-256 CA chain: reissue from a CA whose intermediates use RSA or P-384 before 2027-03-15.
- Long certificate lifetimes: automate renewal with ACME; lifetimes drop to 200 days (2026), 100 (2027), 47 (2029).

## CI gate and badge

- `npx -y post-quantum-ready example.com --min-grade A` exits 1 below A.
- README badge: `![post-quantum](https://postquantumready.dev/api/v1/badge?domain=example.com)` linking to `https://postquantumready.dev/example.com`.
