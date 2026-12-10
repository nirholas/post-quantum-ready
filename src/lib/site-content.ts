import type { SiteScoreReport } from "@/lib/scoring";

export const DEFAULT_SITE_URL = "https://postquantumready.dev";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
export const REPO_URL = "https://github.com/nirholas/post-quantum-ready";
export const UPSTREAM_REPO_URL = "https://github.com/rauchg/ismywebsitepostquantum";
export const NPM_PACKAGE = "post-quantum-ready";
export const NPM_URL = `https://www.npmjs.com/package/${NPM_PACKAGE}`;
export const MCP_URL = `${SITE_URL}/mcp`;
export const MCP_SERVER_NAME = "io.github.nirholas/post-quantum-ready";
export const MCP_SERVER_VERSION = "1.2.0";
export const SITE_TITLE = "Post-Quantum Ready";
export const SITE_TAGLINE = "Is your website ready for quantum computers?";
export const SITE_DESCRIPTION =
  "Free, open-source post-quantum readiness scanner: live TLS 1.3 ML-KEM handshake, X.509 chain audit, CNSA 2.0 and server-preference probes, DNSSEC and CAA checks, and every browser, CA and government deadline in one place.";

export const CHANGELOG_ENTRIES = [
  {
    date: "2026-12-10",
    summary:
      "Added Apple Root Program Policy v2.1 (Section 1.7.1) ECDSA P-256 CA deprecation milestones (immediate ban on signing P-256 subordinate CAs, January 15, 2027 ban on P-256 CA signing of subscriber certificates, and March 15, 2027 block of all P-256 CAs alongside Chrome) plus non-scoring policy-violation checks flagging P-256 sub-CAs or subscriber certificates issued on or after those dates.",
  },
  {
    date: "2026-12-04",
    summary:
      "Shipped the public Streamable HTTP MCP server at /mcp, versioned JSON API at /api/v1/check, OpenAPI spec, Markdown content negotiation, and agent discovery metadata.",
  },
  {
    date: "2026-12-04",
    summary:
      "Demoted ECDSA P-256 CAs (intermediate or terminating root) to 0/40 certificate points ahead of Chrome's March 15, 2027 P-256 CA distrust deadline, and tightened P-256 leaf key scoring to 2 points.",
  },
  {
    date: "2026-12-03",
    summary:
      "Launched live TLS 1.3 X25519MLKEM768 handshake probe and X.509 certificate chain inspector.",
  },
] as const;

export const HOME_MARKDOWN = `# Post-Quantum Ready

> Live TLS 1.3 handshake probe and X.509 certificate chain inspector scoring public websites on post-quantum readiness, based solely on observable wire-level checks.

- Web app: ${SITE_URL}/
- Streamable HTTP MCP server: ${MCP_URL}
- Public JSON API: ${SITE_URL}/api/v1/check?domain=cloudflare.com
- OpenAPI specification: ${SITE_URL}/openapi.json
- Source (MIT): ${REPO_URL}

## When to use this tool

Use Post-Quantum Ready whenever you need wire-level proof of whether a public domain negotiates hybrid post-quantum TLS key exchange (\`X25519MLKEM768\` or another standardized NIST ML-KEM group) and whether its presented X.509 certificate chain is ready for upcoming browser and cryptographic transitions.

Best-fit jobs for AI agents and engineers:
- Auditing production domains, APIs, and third-party vendors for \`X25519MLKEM768\` (RFC 10024 / FIPS 203) support.
- Detecting deprecated \`TLSv1.0\` / \`TLSv1.1\` protocol acceptance or non-forward-secret static RSA key exchange (\`TLS_RSA_WITH_*\`).
- Identifying certificate chains that rely on an ECDSA P-256 intermediate or root CA ahead of Chrome and Apple's March 15, 2027 distrust deadline (and Apple's January 15, 2027 subscriber signing ban).
- Checking leaf certificate lifetimes against the CA/Browser Forum schedule (200 days in 2026, 100 days in March 2027, 47 days in 2029).

Do not use this tool for private/internal hosts, raw IP addresses, or compliance certification. Every score is an observable network snapshot.

## Scoring model (100 points)

\`Total Score (0-100) = Traffic Encryption (0-60) + Certificates (0-40)\`

- **Traffic Encryption (60 pts):** 45 points for standardized NIST ML-KEM hybrid or pure key exchange (\`X25519MLKEM768\`, \`SecP256r1MLKEM768\`, \`SecP384r1MLKEM1024\`, \`MLKEM512/768/1024\`), plus 15 points for \`TLSv1.3\` with \`TLSv1.2+\` minimum version and forward secrecy.
- **Certificates (40 pts):** 28 points for certificate key and signature posture across the full chain plus 12 points for short leaf certificate lifetime (\`<= 100\` days). Any chain relying on an ECDSA P-256 CA receives \`0/40\` ahead of Chrome and Apple's March 15, 2027 distrust deadline.
- **Grades:** \`A+\` (97-100, reserved for full PQ certificates not yet available on the public WebPKI), \`A\` (88-96, highest achievable today), \`A-\` (82-87), \`B+\` (75-81), \`B\` (65-74), \`C\` (50-64), \`D\` (35-49), \`F\` (0-34 or any P-256 CA chain on/after March 15, 2027).

## Connect via MCP

Connect any Streamable HTTP MCP client without credentials:

- Endpoint: \`${MCP_URL}\`
- Tools: \`check_domain\`, \`get_scoring_methodology\`, \`get_developer_docs\`
- Discovery: \`${SITE_URL}/.well-known/ai-catalog.json\`, \`${SITE_URL}/mcp/server-card\`, \`${SITE_URL}/server.json\`

## Pages and machine-readable indexes

- [Developer docs (MCP & REST API)](${SITE_URL}/docs)
- [Scoring methodology](${SITE_URL}/methodology)
- [About this project](${SITE_URL}/about)
- [Contact and bug reports](${SITE_URL}/contact)
- [Privacy policy](${SITE_URL}/privacy)
- [llms.txt](${SITE_URL}/llms.txt)
- [agents.md](${SITE_URL}/agents.md)
- [XML sitemap](${SITE_URL}/sitemap.xml)
`;

export const METHODOLOGY_MARKDOWN = `# Scoring Methodology

Post-Quantum Ready scores any public website from 0 to 100 based strictly on observable wire-level facts from a live TLS handshake on port 443 and full X.509 DER certificate chain inspection.

- Canonical URL: ${SITE_URL}/methodology
- Implementation: ${REPO_URL}/blob/main/src/lib/scoring.ts
- Wire probe: ${REPO_URL}/blob/main/src/lib/tls-probe.ts
- ASN.1 parser: ${REPO_URL}/blob/main/src/lib/asn1.ts

## Two independent pillars

\`Total Score (0-100) = Traffic Encryption (0-60) + Certificates (0-40)\`

TLS performs two separate jobs: protecting traffic confidentiality against future decryption (key exchange and protocol settings) and proving server identity (certificate authentication).

Note on public WebPKI certificates: standalone post-quantum X.509 roots (ML-DSA) are not yet available in public browser root stores. Chrome targets Merkle Tree Certificates in a separate root store starting around Q3 2027. Because of this, \`A+\` (97-100) is reserved for full post-quantum certificate chains and is not reachable on the public web today. \`A\` (88-96) is the highest grade achievable right now.

## 1. Traffic Encryption (60 points)

The probe sends a real raw TLS 1.3 \`ClientHello\` on port 443 containing a genuine \`X25519MLKEM768\` (\`0x11ec\`) key share generated with \`@noble/post-quantum\` alongside an \`X25519\` fallback, advertising \`X25519MLKEM768\`, \`SecP256r1MLKEM768\`, \`SecP384r1MLKEM1024\`, pure \`MLKEM1024\`/\`768\`/\`512\`, \`X25519Kyber768Draft00\`, \`X25519\`, \`P-256\`, \`P-384\`, and \`P-521\`. Both \`ServerHello\` and \`HelloRetryRequest\` are parsed directly from the wire.

In parallel, separate raw probes test whether deprecated \`TLSv1.0\` (\`0x0301\`) or \`TLSv1.1\` (\`0x0302\`) are accepted, whether \`TLSv1.2\` (\`0x0303\`) is supported, and whether non-forward-secret static RSA key exchange (\`TLS_RSA_WITH_*\`) is accepted on \`TLSv1.2\`.

### Key Exchange (45 points)

| Negotiated Group | Wire ID | Points | Rationale |
| --- | --- | ---: | --- |
| X25519MLKEM768, SecP256r1MLKEM768, SecP384r1MLKEM1024, MLKEM1024/768/512 | 0x11ec, 0x11eb, 0x11ed, 0x0200-0x0202 | 45 | Standardized NIST ML-KEM hybrid (RFC 10024) or pure ML-KEM protecting recorded traffic |
| X25519Kyber768Draft00 | 0x6399 | 30 | Pre-standard Kyber draft; should upgrade to standardized ML-KEM |
| secp384r1 (P-384), secp521r1 (P-521) | 0x0018, 0x0019 | 18 | Larger classical curves accepted by NSA interim guidance (CNSA 1.0), not yet PQ |
| X25519, secp256r1 (P-256), or other classical | 0x001d, 0x0017 | 0 | Classical 256-bit ECC excluded from the NSA approved interim list |

### Protocol, Minimum Version, and Forward Secrecy (15 points)

| Negotiated Protocol and Minimum Version | Points | Rationale |
| --- | ---: | --- |
| TLSv1.3 with TLSv1.2+ minimum (TLSv1.0/1.1 disabled) | 15 | Modern TLS with mandatory forward secrecy and deprecated protocols (RFC 8996) disabled |
| TLSv1.3 with TLSv1.0 or TLSv1.1 still accepted | 5 | Deducts 10 pts until minimum TLS version is raised to TLSv1.2+ |
| TLSv1.2 with ECDHE forward secrecy (TLSv1.2 min) | 8 | Classical forward secrecy, cannot negotiate ML-KEM hybrids (0 pts if TLSv1.0/1.1 enabled) |
| Older TLS or non-PFS cipher suites | 0 | Deprecated protocol or lacks forward secrecy |

## 2. Certificates (40 points)

The full presented X.509 DER certificate chain (leaf, intermediates, and root) is parsed for exact \`SubjectPublicKeyInfo\` and \`signatureAlgorithm\` OIDs. Authentication is scored by the weakest non-root link in the chain.

### Algorithm Strength and Chrome / Apple CA Trust (28 points)

On December 3, 2026, Chrome announced it will stop trusting Certification Authority (CA) keys using ECDSA P-256 (\`secp256r1\`) starting March 15, 2027. On December 10, 2026, Apple Root Program Policy v2.1 (Section 1.7.1, https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62) added matching ECDSA P-256 CA deprecation rules for every Trust Purpose: CA owners must immediately stop signing Subordinate CA certificates with an ECDSA P-256 key (including cross-certificates), must not use an ECDSA P-256 key to sign Subscriber certificates or precertificates starting January 15, 2027, and on March 15, 2027 Apple will block all CA certificates in the Apple Root Program with an ECDSA P-256 key regardless of the subscriber key. Apple also encourages CA owners to immediately stop issuing Subscriber certificates that have or are signed with an ECDSA P-256 key. Any site chaining to an ECDSA P-256 intermediate or terminating root CA receives \`0/40\` on Certificates (no lifetime bonus) and is capped at grade \`F\` on and after March 15, 2027.

| Certificate Chain Posture | Points | Rationale |
| --- | ---: | --- |
| Full post-quantum chain (ML-DSA / SLH-DSA) | 28 | Standardized NIST post-quantum signatures across leaf and intermediates |
| Strong classical interim (P-384, P-521, RSA-3072+) | 24 | Aligns with NSA interim PKI guidance while browsers prepare Merkle Tree Certificates |
| Classical RSA-2048 | 18 | Most common practical stopgap on the public web today |
| Non-CNSA ECC / EdDSA leaf under non-P-256 CA (P-256 leaf, Ed25519, Ed448) | 2 | Excluded from the NSA approved interim list; Chrome and Apple encourage moving server leaf keys off P-256 |
| Chains to an ECDSA P-256 CA (intermediate or terminating root) | 0 | Chrome stops trusting and Apple blocks P-256 CA keys on March 15, 2027 (Apple bans P-256 CA subscriber signing Jan 15, 2027); forfeits lifetime bonus (0/40 total), and flags post-cutoff Apple issuance violations (sub-CA >= 2026-12-10 or leaf >= 2027-01-15) |
| Weak (RSA < 2048, SHA-1/MD5), expired, or untrusted chain | 0-4 | Fails baseline trust or uses deprecated cryptography (0 if expired/untrusted, no lifetime bonus) |

### Certificate Lifetime: Rotation Agility Proxy (12 points)

Certificate lifetime is a proxy for automated issuance and rotation readiness. The CA/Browser Forum maximum lifetime is 200 days in 2026 (100 days in March 2027, 47 days in 2029). Awarded only for valid, non-weak chains that do not chain to a P-256 CA:

- \`<= 100\` days: 12 points
- \`101-200\` days: 8 points
- \`201-400\` days: 4 points
- \`> 400\` days, P-256 CA chain, or invalid/expired chain: 0 points

## Letter Grades

- \`A+\` (97-100): Full ML-KEM traffic + post-quantum certificate chain (not yet reachable on public WebPKI)
- \`A\` (88-96): ML-KEM traffic active (TLSv1.2+ min) + strong interim (P-384/RSA-3072+) or short-lived RSA-2048 chain
- \`A-\` (82-87): ML-KEM traffic active + longer-lived RSA-2048 chain
- \`B+\` (75-81): ML-KEM traffic active + RSA-2048 with TLSv1.0/1.1 still enabled
- \`B\` (65-74): Partial post-quantum adoption (legacy Kyber draft, or ML-KEM + P-256 leaf under non-P-256 CA)
- \`C\` (50-64): ML-KEM traffic + P-256 CA losing Chrome and Apple trust on March 15, 2027, or classical TLS with stronger interim curves
- \`D\` (35-49): Classical TLS only (such as X25519 + RSA-2048)
- \`F\` (0-34): Pure 256-bit ECC end-to-end, broken/legacy TLS, or any P-256 CA chain on/after March 15, 2027

## Limitations

- Probes only publicly routable domains on TCP port 443. Private, loopback, link-local, NAT64, and reserved IPs are rejected.
- Reflects the TLS configuration observed from the probing region at scan time; regional Anycast edges or CDN rollouts can vary.
- Informational diagnostic only, not a formal security audit or compliance certification.
`;

export const DOCS_MARKDOWN = `# Developer Documentation

Post-Quantum Ready provides three public, free, read-only interfaces for humans, scripts, and AI agents: a Streamable HTTP MCP server, a versioned REST JSON API, and Markdown content negotiation on all public pages. None requires authentication or an API key.

- Canonical URL: ${SITE_URL}/docs
- Source (MIT): ${REPO_URL}

## Streamable HTTP MCP Server

Connect any MCP client using Streamable HTTP without credentials:

- Endpoint: \`${MCP_URL}\`
- Protocol versions: \`2026-07-28\`, \`2025-11-25\`, \`2025-06-18\`
- Authentication: None required (public, read-only)

### MCP Tools

1. \`check_domain\` (read-only, open-world network probe):
   - Input: \`{ "domain": "cloudflare.com", "response_format": "markdown" | "json" }\`
   - Runs a live raw TLS 1.3 handshake and X.509 chain inspection (or returns the 5-minute cached result) and returns formatted text plus typed \`structuredContent\` matching its \`outputSchema\`.
2. \`get_scoring_methodology\` (read-only, local):
   - Input: \`{}\`
   - Returns the canonical 100-point scoring rubric, grade table, and Chrome and Apple March 15, 2027 P-256 CA rules.
3. \`get_developer_docs\` (read-only, local):
   - Input: \`{}\`
   - Returns this integration documentation as Markdown plus structured metadata.

### MCP Resources

- \`mcp://server-card.json\` (\`application/mcp-server-card+json\`)
- \`post-quantum-ready://methodology\` (\`text/markdown\`)
- \`post-quantum-ready://docs\` (\`text/markdown\`)

### MCP Client Configuration

fx:

\`\`\`sh
fx mcp add post-quantum-ready ${MCP_URL}
\`\`\`

Other CLI agents (Claude Code, Codex):

\`\`\`sh
claude mcp add --transport http post-quantum-ready ${MCP_URL}
codex mcp add post-quantum-ready --url ${MCP_URL}
\`\`\`

Example JSON config for MCP hosts (Cursor, Claude Desktop, OpenCode, VS Code):

\`\`\`json
{
  "mcpServers": {
    "post-quantum-ready": {
      "type": "http",
      "url": "${MCP_URL}"
    }
  }
}
\`\`\`

### MCP Discovery Metadata

- AI Catalog: \`${SITE_URL}/.well-known/ai-catalog.json\`
- Canonical Server Card: \`${SITE_URL}/mcp/server-card\`
- Well-known Server Card: \`${SITE_URL}/.well-known/mcp/server-card.json\`
- MCP Registry Manifest: \`${SITE_URL}/server.json\`
- Agent Skills Index: \`${SITE_URL}/.well-known/agent-skills/index.json\`

## Versioned Public REST API

Request \`GET ${SITE_URL}/api/v1/check?domain=cloudflare.com\` to inspect any public domain and retrieve its JSON readiness report.

- OpenAPI 3.1 contract: \`${SITE_URL}/openapi.json\`
- RFC 9727 API catalog: \`${SITE_URL}/.well-known/api-catalog\`
- Caching: Complete scan reports are cached regionally for 5 minutes (\`X-Cache: HIT\` or \`MISS\`). Partial or inconclusive probes are never cached.
- Errors: All errors use RFC 9457 \`application/problem+json\` with a stable \`code\`, human-readable \`detail\`, and \`resolution\` hint (\`400\` invalid/blocked domain, \`405\` unsupported method, \`429\` rate limit exceeded, \`502\` upstream TLS handshake failed).
- Compatibility alias: \`GET ${SITE_URL}/api/check?domain=<domain>\` serves cached reports for legacy callers, while \`POST ${SITE_URL}/api/check\` serves the interactive browser UI.

### Versioning and Rate Limits

Stable REST paths use a major-version prefix (\`/api/v1\`). Breaking schema changes require a new major path (\`/api/v2\`).

Public endpoints enforce per-IP rate limits (60 requests per 60 seconds per instance for \`/api/v1/check\` and \`/mcp\`) and return IETF \`RateLimit-Policy\` and \`RateLimit\` response headers, plus \`Retry-After\` on \`429\` responses.

## Markdown Content Negotiation

All public documentation and overview pages honor \`Accept: text/markdown\`. Negotiated responses return \`Content-Type: text/markdown; charset=utf-8\` and \`Vary: Accept\`. Requests whose \`Accept\` header rejects both \`text/html\` and \`text/markdown\` receive \`406 Not Acceptable\`. Nonexistent paths requested with \`Accept: text/markdown\` return HTTP \`404\` with a Markdown error body and recovery links.

## Security, SSRF Protection, and Scope

The TLS probe resolves DNS once per check, blocks private, loopback, link-local, carrier-grade NAT, NAT64 (\`64:ff9b::/96\`), documentation/test, and reserved IP ranges, and pins all outbound sockets directly to the validated IP on port 443.

This service is strictly public and read-only. There are no user accounts, write APIs, webhooks, OAuth scopes, pagination cursors, or paid plans. See \`${SITE_URL}/pricing.md\`.
`;

export const CODE_MARKDOWN = `# Post-quantum code scanner

Scan a public GitHub repository, a local folder or files you pass in for cryptography that quantum computers break. Free, nothing stored.

- Web: ${DEFAULT_SITE_URL}/code?repo=owner/name
- API: \`GET ${DEFAULT_SITE_URL}/api/v1/scan-repo?repo=owner/name[&ref=branch]\` (6 per minute, cached 10 minutes)
- CLI: \`npx post-quantum-ready code .\` or \`npx post-quantum-ready code github:owner/name\` (exit 1 when fixes are needed; \`--strict\` also fails on classical signatures)
- MCP: \`scan_repository\` ({repo, ref?}) and \`scan_source\` ({files:[{path, content}]}) on ${DEFAULT_SITE_URL}/mcp

## Verdicts

- **fix**: classical key exchange or public-key encryption (ECDH, X25519, NaCl and libsodium boxes, RSA-OAEP, ECIES), TLS settings that block ML-KEM, runtimes without ML-KEM (Node images before 22.20 and 24.5, Go before 1.24, distro OpenSSL 3.0), or weak symmetric crypto (AES-128, DES, RC4, HMAC over MD5 or SHA-1). Recorded traffic and ciphertext can be decrypted later.
- **plan**: only classical signatures (ECDSA, Ed25519, RSA signing). Not harvestable; move to ML-DSA on your schedule.
- **chain-only**: only blockchain wallet keys, which change only through a protocol upgrade.
- **none**: no classical public-key cryptography found.

## Grade

Every scan also returns a 0 to 100 \`score\` and a letter \`grade\` on the same A+ to F scale as the TLS report. Grades: **A+** (100) no classical public-key crypto, or blockchain keys only; **A** (90 to 96) classical signatures only; **B+ or lower** something to fix, since any \`fix\` finding caps the score at 79. The score starts at 100 and each class costs points: key exchange 35 for the first finding (up to 50), TLS settings and runtimes 15 (up to 20), weak symmetric crypto 13 (up to 18), signatures 4 (up to 10), blockchain keys 0.

## Exceptions

Add \`pq-allow: <reason>\` on a line, or \`pq-allow-file: <reason>\` in the first five lines of a file. Allowed findings are reported but never set the verdict.
`;

export const ABOUT_MARKDOWN = `# About Post-Quantum Ready

Post-Quantum Ready is an open-source, MIT-licensed network diagnostic tool built to make post-quantum TLS adoption easy to measure and verify for any public website.

- Canonical URL: ${SITE_URL}/about
- Source repository: ${REPO_URL}
- Maintainer: nirholas (https://github.com/nirholas)
- Based on: ${UPSTREAM_REPO_URL} by Guillermo Rauch (MIT)

## Why this exists

Encrypted web traffic captured today can be stored and decrypted later if classical 256-bit elliptic curve key exchange is broken by future cryptanalytically relevant quantum computers (often called harvest-now, decrypt-later). Modern browsers and CDNs already support hybrid post-quantum TLS 1.3 key exchange (\`X25519MLKEM768\`, standardized in NIST FIPS 203 and IETF RFC 10024), while certificate authorities and browsers are transitioning away from ECDSA P-256 CA keys ahead of Chrome and Apple's March 15, 2027 distrust deadline (and Apple's January 15, 2027 subscriber signing ban) and shortening certificate lifetimes toward automated rotation.

This tool strips away guesswork by executing a real wire-level TLS 1.3 \`ClientHello\` with genuine ML-KEM-768 + X25519 key material, parsing the server's \`ServerHello\` or \`HelloRetryRequest\`, testing legacy TLS version fallbacks and static RSA acceptance in parallel, and inspecting every certificate in the presented X.509 DER chain.

## Open source and vendor neutrality

All probe logic, ASN.1 DER parsing, provider detection, scoring weights, and the Streamable HTTP MCP server are open source under the MIT license at ${REPO_URL}. Every score is derived strictly from observable wire behavior and public cryptographic standards (NIST FIPS 203/204/205, IETF RFC 10024 and RFC 8996, the December 2026 ONCD/NSA/CISA advisories, CA/Browser Forum validity schedules, and published browser root-store policies).
`;

export const CONTACT_MARKDOWN = `# Contact and Corrections

Post-Quantum Ready is maintained as an open-source project on GitHub. Use the channels below to report scoring bugs, false positives, provider detection issues, or protocol edge cases.

- Canonical URL: ${SITE_URL}/contact
- Bug reports and feature requests: ${REPO_URL}/issues
- Pull requests and scoring rubric discussions: ${REPO_URL}/pulls
- Maintainer profile: https://github.com/nirholas

## Reporting a scan discrepancy

When opening an issue about a specific domain's score or certificate chain, please include:

1. The exact public domain name tested and the report URL (\`${SITE_URL}/<domain>\`).
2. The JSON output from \`${SITE_URL}/api/v1/check?domain=<domain>\` or the \`check_domain\` MCP tool.
3. What you expected to observe (for example, the output of \`openssl s_client -connect <domain>:443 -groups X25519MLKEM768\`) and the relevant CDN or TLS terminator details.

## Security disclosures

If you discover a security bug in the probe, ASN.1 parser, SSRF protection, or MCP server, please report it responsibly via GitHub Security Advisories at ${REPO_URL}/security/advisories/new or open a minimal issue requesting a private channel. Do not test private or non-public infrastructure against this service.
`;

export const PRIVACY_MARKDOWN = `# Privacy Policy

Post-Quantum Ready is designed to be minimal, stateless, and privacy-preserving. It inspects only publicly accessible TLS endpoints on port 443 and does not require accounts, logins, or personal information.

- Canonical URL: ${SITE_URL}/privacy
- Effective date: 2026-12-04

## What data is processed

- **Queried domains:** When you submit a domain via the web UI, REST API, or MCP server, the server performs live TLS handshakes against that public hostname on port 443 and parses its public X.509 certificate chain.
- **Short-lived regional caching:** Complete scan reports for public domains are cached regionally for 5 minutes so repeated checks do not place unnecessary load on target origins. Cached entries expire automatically after 5 minutes.
- **Abuse and rate-limit protection:** Interactive browser submissions (\`POST /api/check\`) use bot verification to prevent automated scraping of the browser endpoint. Public agent endpoints (\`/mcp\` and \`/api/v1/check\`) apply ephemeral in-memory per-IP rate limiting that is discarded automatically after the 60-second window expires.
- **No user tracking or profiling:** The site does not sell data, run third-party advertising trackers, require cookies for reading reports, or store private credentials.

## Public scope reminder

Submit only public hostnames intended to be reachable on the public internet. Do not include secrets, tokens, query credentials, or personal data in domain inputs or URLs. Questions about this policy can be raised on GitHub at ${REPO_URL}/issues.
`;

export const NOT_FOUND_MARKDOWN = `# Page not found

The requested resource on Post-Quantum Ready does not exist. Use one of these public entry points to continue:

- Check a website in the web app: ${SITE_URL}/
- Connect to the Streamable HTTP MCP server: ${MCP_URL}
- Read the developer docs (MCP and JSON API): ${SITE_URL}/docs
- Read the 100-point scoring methodology: ${SITE_URL}/methodology
- Read the machine-readable site guide: ${SITE_URL}/llms.txt
- Browse the XML sitemap: ${SITE_URL}/sitemap.xml
`;

export function formatReportMarkdown(report: SiteScoreReport, cached: boolean): string {
  const reportUrl = `${SITE_URL}/${encodeURIComponent(report.domain)}`;
  const lines: string[] = [
    `# Post-Quantum TLS Report: ${report.domain}`,
    "",
    `- Score: ${report.overallScore}/100 (${report.grade})`,
    `- Verdict: ${report.verdict}`,
    `- Summary: ${report.summary}`,
    `- Traffic Encryption: ${report.traffic.score}/${report.traffic.maxScore} (${report.traffic.label})`,
    `- Certificates: ${report.certificates.score}/${report.certificates.maxScore} (${report.certificates.label})`,
    `- Negotiated Key Exchange: ${report.raw.keyExchangeGroup ?? "unknown"}${report.raw.keyExchangeHex ? ` (${report.raw.keyExchangeHex})` : ""}`,
    `- TLS Version: ${report.raw.tlsVersion} (minimum observed: ${report.raw.minTlsVersion})`,
    `- Static RSA Key Exchange on TLS 1.2: ${report.raw.acceptsRsaKeyExchange}`,
    `- Cipher Suite: ${report.raw.cipherSuite}`,
    `- Resolved IP: ${report.resolvedIp}`,
    `- Provider: ${report.provider ? report.provider.name : "Not detected"}`,
    `- Scanned At: ${report.scannedAt} (${cached ? "cached" : `${report.durationMs}ms live probe`})`,
    `- Canonical Report: ${reportUrl}`,
    "",
  ];

  if (report.chromeP256CaDeprecation?.affected) {
    const dep = report.chromeP256CaDeprecation;
    lines.push("## Chrome and Apple P-256 CA Distrust Alert", "");
    lines.push(
      `This site chains to an ECDSA P-256 ${dep.caRole} CA (\`${dep.caSubject}\`). Chrome stops trusting and Apple blocks P-256 CA keys on ${dep.cutoffDate} (${dep.cutoffPassed ? "deadline passed" : `${dep.daysUntilCutoff} days remaining`}), and Apple bans P-256 CA signing of subscriber certificates on 2027-01-15.`,
      ""
    );
  }

  lines.push("## Traffic Encryption Checks", "");
  for (const check of report.traffic.checks) {
    lines.push(`- ${check.label}: ${check.value} [${check.status}]`);
  }
  lines.push("");

  lines.push("## Certificate Checks", "");
  for (const check of report.certificates.checks) {
    lines.push(`- ${check.label}: ${check.value} [${check.status}]`);
  }
  lines.push("");

  if (report.chain.length > 0) {
    lines.push("## Presented Certificate Chain", "");
    lines.push("| Role | Subject | Public Key | Signature | Lifetime |");
    lines.push("| --- | --- | --- | --- | ---: |");
    for (const cert of report.chain) {
      lines.push(
        `| ${cert.role} | ${cert.subject.replace(/\|/g, "\\|")} | ${cert.crypto.publicKeyLabel} | ${cert.crypto.signatureAlgorithm} | ${cert.lifetimeDays}d |`
      );
    }
    lines.push("");
  }

  if (report.recommendations.length > 0) {
    lines.push("## Recommendations", "");
    for (const rec of report.recommendations) {
      lines.push(`- [${rec.priority.toUpperCase()}] ${rec.title}: ${rec.detail}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
