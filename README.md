# Post-Quantum Ready

**Is your website post-quantum ready? Find out in one command.**

[![npm](https://img.shields.io/npm/v/post-quantum-ready?label=npm)](https://www.npmjs.com/package/post-quantum-ready)
[![MCP](https://img.shields.io/badge/MCP-io.github.nirholas%2Fpost--quantum--ready-blue)](https://registry.modelcontextprotocol.io/v0/servers?search=post-quantum-ready)
[![post-quantum](https://postquantumready.dev/api/v1/badge?domain=postquantumready.dev)](https://postquantumready.dev/postquantumready.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Live](https://img.shields.io/badge/live-postquantumready.dev-black)](https://postquantumready.dev)

Post-Quantum Ready grades any public website on how well it holds up against quantum attacks. It runs a real TLS 1.3 handshake, checks for hybrid ML-KEM key exchange (X25519MLKEM768), checks whether the server prefers it, tests CNSA 2.0 groups (SecP384r1MLKEM1024, MLKEM1024), and reads the full X.509 chain, DNSSEC and CAA records. You get a 0 to 100 score, an A+ to F grade, and a fix list.

```bash
npx post-quantum-ready yourdomain.com
```

**Web:** [postquantumready.dev](https://postquantumready.dev) &nbsp;|&nbsp; **API:** `GET /api/v1/check?domain=` &nbsp;|&nbsp; **MCP:** `https://postquantumready.dev/mcp` &nbsp;|&nbsp; **Deadlines:** [/research](https://postquantumready.dev/research)

---

## Why now

- **2027-03-15:** Chrome, Edge and Apple stop trusting certificates issued by P-256 (ECDSA) certificate authorities. A site that chains to one breaks for most users that day.
- **Harvest now, decrypt later:** traffic recorded today with classical key exchange (X25519, ECDHE, RSA) can be decrypted once a large quantum computer exists. Hybrid ML-KEM closes that gap now, at no visible cost.
- **Certificate lifetimes shrink:** 200 days in 2026, 100 in 2027, 47 in 2029. Manual renewal stops working.
- **CNSA 2.0:** US national security systems must prefer ML-KEM-1024 from 2027 and use it exclusively by 2033.

Post-Quantum Ready tells you exactly where you stand on each of these.

## Use it

### 1. In the browser
Open [postquantumready.dev](https://postquantumready.dev) and type a domain. Every report has a shareable URL (`/yourdomain.com`) and its own social card.

### 2. From the terminal or CI
```bash
npx post-quantum-ready google.com cloudflare.com          # human report
npx post-quantum-ready yourdomain.com --json              # machine readable
npx post-quantum-ready yourdomain.com --markdown          # paste into a PR or issue
npx post-quantum-ready yourdomain.com --min-grade A       # exit 1 below A: a CI gate
```
Exit codes: `0` pass, `1` gate failed, `2` usage error, `3` every domain failed to probe. Short alias: `pq-ready`.

### 3. From any AI agent (MCP)

Remote, nothing to install:
```bash
claude mcp add --transport http post-quantum-ready https://postquantumready.dev/mcp
```

Local stdio server:
```json
{
  "mcpServers": {
    "post-quantum-ready": { "command": "npx", "args": ["-y", "post-quantum-ready", "mcp"] }
  }
}
```
Works in Claude Code, Claude Desktop, Cursor, VS Code, Windsurf, Gemini CLI, Codex, Zed and any MCP client.

| Tool | What it does |
|---|---|
| `check_domain` | Live TLS 1.3 + certificate audit of a domain: score, grade, key exchange, PQ preference, CNSA 2.0, chain, DNSSEC, CAA, fixes |
| `get_pq_deadlines` | Sourced timeline of post-quantum deadlines and standards (browsers, CAs, NIST, NSA, EU, UK, AU, CA), filterable |
| `get_scoring_methodology` | The exact scoring rubric |
| `get_developer_docs` | API and integration docs |

| `scan_repository` | Scan a public GitHub repo's source and config for quantum-vulnerable crypto, with file and line |
| `scan_source` | The same scan over files you pass in (private code, nothing stored) |

Prompt: `audit_post_quantum_readiness` audits a list of domains end to end.

**Claude Code plugin** (MCP tools plus the audit skill):
```
/plugin marketplace add nirholas/post-quantum-ready
/plugin install post-quantum-ready@post-quantum-ready
```
**Gemini CLI:** `gemini extensions install https://github.com/nirholas/post-quantum-ready`
**ChatGPT (custom GPT Actions):** import `https://postquantumready.dev/openapi.json`, no auth.
**Agent skill:** [`skills/post-quantum-ready/SKILL.md`](skills/post-quantum-ready/SKILL.md) works in any agent that reads skills.

### 4. Scan your code
Your TLS grade covers the wire. The code scanner covers what you ship: classical key exchange (ECDH, X25519, NaCl and libsodium boxes, RSA-OAEP, ECIES), TLS settings that block ML-KEM, runtimes without ML-KEM (old Node, Go, Debian images), weak symmetric crypto and classical signatures, in JS, TS, Python, Go, Rust, Dockerfiles and server configs.
```bash
npx post-quantum-ready code .                                   # local folder, exit 1 when fixes are needed
npx post-quantum-ready code github:owner/repo --markdown        # any public repo
curl "https://postquantumready.dev/api/v1/scan-repo?repo=owner/repo"
```
Or paste a repo at [postquantumready.dev/code](https://postquantumready.dev/code). Grades: **A+** (100) no classical public-key crypto, or blockchain keys only; **A** (90 to 96) classical signatures only; **B+ or lower** something to fix, since any `fix` finding caps the score at 79. The score starts at 100 and each class costs points: key exchange 35 for the first finding (up to 50), TLS settings and runtimes 15 (up to 20), weak symmetric crypto 13 (up to 18), signatures 4 (up to 10), blockchain keys 0.

 Mark a deliberate exception with `pq-allow: <reason>` on the line, or `pq-allow-file: <reason>` near the top of a file.

### 5. README badge
```markdown
[![post-quantum](https://postquantumready.dev/api/v1/badge?domain=yourdomain.com)](https://postquantumready.dev/yourdomain.com)
```
Shows your live grade and score, refreshed hourly.

Embed a live report card in any page:
```html
<iframe src="https://postquantumready.dev/embed/yourdomain.com" width="380" height="170" style="border:0" loading="lazy"></iframe>
```
Every report page also has one-click sharing (X, LinkedIn, Bluesky, Reddit, Hacker News), a downloadable social card PNG (`/og/yourdomain.com`) and copy-ready badge and embed snippets.

### 6. REST API
```bash
curl "https://postquantumready.dev/api/v1/check?domain=cloudflare.com"
curl "https://postquantumready.dev/api/v1/research?scope=upcoming"
```
OpenAPI 3.1 at [`/openapi.json`](https://postquantumready.dev/openapi.json). Errors are RFC 9457 `application/problem+json`. Rate limits are sent in IETF `RateLimit` headers. CORS is open.

## What gets checked

| Area | Points | Checks |
|---|---|---|
| Key exchange | 45 | X25519MLKEM768, SecP256r1MLKEM768, SecP384r1MLKEM1024, pure ML-KEM, legacy Kyber draft, classical fallback |
| Protocol | 15 | TLS 1.3 required, TLS 1.0/1.1 and static RSA refused |
| Certificate algorithm | 28 | Every CA in the chain against the 2027-03-15 P-256 distrust and Apple Root Program Policy v2.1 |
| Certificate lifetime | 12 | Validity against the 200 / 100 / 47 day schedule |
| Extended (reported, 0 points) | | Server prefers PQ (HelloRetryRequest), CNSA 2.0 groups, DNSSEC with algorithm, CAA policy |

Shared platform hostnames (`*.workers.dev`, `*.vercel.app`, `*.github.io`, `*.run.app` and others) are scored the same way, and the report says the platform controls their certificate and how to move to your own domain.

Grades: A+ 97, A 88, A- 82, B+ 75, B 65, C 50, D 35, otherwise F. Full rubric: [/methodology](https://postquantumready.dev/methodology).

## Guides

- [Turn on post-quantum TLS by stack](docs/enable-ml-kem.md): nginx, Node.js, Go, Caddy, Cloudflare, certificates
- [Post-quantum briefing, December 2026](docs/post-quantum-briefing-2026-12.md): the NSA advisory, standards, timelines and vendor moves, sourced

## For AI agents and crawlers

Everything is machine readable:

- [`/llms.txt`](https://postquantumready.dev/llms.txt), [`/llms-full.txt`](https://postquantumready.dev/llms-full.txt) and [`/agents.md`](https://postquantumready.dev/agents.md)
- Any page as Markdown: send `Accept: text/markdown`
- [`/server.json`](https://postquantumready.dev/server.json) (MCP registry manifest), [`/.well-known/mcp/server-card.json`](https://postquantumready.dev/.well-known/mcp/server-card.json)
- [`/.well-known/agent-skills/index.json`](https://postquantumready.dev/.well-known/agent-skills/index.json), [`/.well-known/ai-catalog.json`](https://postquantumready.dev/.well-known/ai-catalog.json), [`/.well-known/api-catalog`](https://postquantumready.dev/.well-known/api-catalog) (RFC 9727)
- [`/api/v1/research`](https://postquantumready.dev/api/v1/research): the deadline dataset as JSON ([source](src/data/pq-research.json))

## Run it yourself

```bash
git clone https://github.com/nirholas/post-quantum-ready && cd post-quantum-ready
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # vitest
docker build -t post-quantum-ready . && docker run -p 8080:8080 post-quantum-ready
```

Production runs as a container (Node 24, OpenSSL 3.5) behind a Cloudflare Worker ([`worker/`](worker)). The scanner needs raw TCP sockets to arbitrary hosts, so it cannot run inside a Worker by itself. Set `ORIGIN_SHARED_SECRET` on both sides so only the Worker can vouch for client IPs.

## Repository map

| Path | What |
|---|---|
| `src/lib/tls-probe.ts` | Raw TLS 1.3 ClientHello builder and handshake probes (hybrid, PQ preference, CNSA 2.0) |
| `src/lib/dns-probe.ts` | DNSSEC and CAA over DNS-over-HTTPS |
| `src/lib/scoring.ts` | The rubric |
| `src/lib/code-scan.ts` | Source-code rules for quantum-vulnerable crypto (`github-scan.ts` fetches repos, `code-scan-fs.ts` walks folders) |
| `src/lib/mcp-tools.ts` | MCP tools shared by the remote and stdio servers |
| `src/data/pq-research.json` | Sourced post-quantum deadline timeline |
| `cli/` | The `post-quantum-ready` npm package (CLI + stdio MCP) |
| `worker/` | Cloudflare Worker front |

## Contributing

Issues and pull requests welcome. New deadline or standard? Add it to `src/data/pq-research.json` with a primary source link.

## Author

Built by **nirholas** ([@nichxbt](https://x.com/nichxbt)), [github.com/nirholas](https://github.com/nirholas).

## License

MIT. See [LICENSE](LICENSE).

<sub>The TLS probe core was originally adapted from [ismywebsitepostquantum](https://github.com/rauchg/ismywebsitepostquantum) by Guillermo Rauch, also MIT licensed.</sub>
