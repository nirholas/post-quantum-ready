# post-quantum-ready

Is your website ready for quantum computers? `post-quantum-ready` is a command line scanner and MCP server that performs a real TLS 1.3 handshake against any public host, checks whether it negotiates hybrid post-quantum key exchange (**ML-KEM**, `X25519MLKEM768`), audits the full X.509 certificate chain, and grades the result from **A+ to F**.

- **Real wire-level probe.** Sends a genuine `X25519MLKEM768` key share (generated with `@noble/post-quantum`) in a raw ClientHello and parses the ServerHello or HelloRetryRequest. It does not guess from headers or vendor lists.
- **Certificate chain audit.** Reads the leaf, intermediates and root: key type and size, signature algorithm, lifetime, and the ECDSA P-256 CA distrust that Chrome and Apple enforce on 2027-03-15.
- **Legacy protocol checks.** Detects TLS 1.0 and 1.1, and static RSA key exchange on TLS 1.2.
- **CI gate.** `--min-grade` and `--min-score` turn it into a pass or fail check with exit code 1.
- **Code scanner.** `post-quantum-ready code .` finds quantum-vulnerable crypto in your source and config with file and line, and exits 1 when something needs fixing.
- **MCP server.** `post-quantum-ready mcp` exposes the scanner to Claude, Cursor, VS Code and any other MCP client over stdio.
- **Zero runtime dependencies.** One bundled file. Node.js 20 or newer. Probes run from your machine, so you can scan staging hosts and corporate egress paths that a hosted scanner cannot reach.

## Quick start

```bash
npx post-quantum-ready example.com
```

Scan several hosts at once (four run in parallel):

```bash
npx post-quantum-ready google.com github.com cloudflare.com
```

Install globally if you prefer. Both `post-quantum-ready` and the short alias `pq-ready` are installed:

```bash
npm install -g post-quantum-ready
pq-ready example.com
```

## Sample output

Real output from `npx post-quantum-ready postquantumready.dev google.com`:

```text
postquantumready.dev  96/100  A  Post-quantum traffic, classical certificates
  Key exchange  X25519MLKEM768 (0x11ec)
  TLS           TLSv1.3, minimum accepted TLSv1.2
  Certificates  Strong classical interim
  Chain         leaf ECDSA P-384 > intermediate ECDSA P-384 > root ECDSA P-384 > root ECDSA P-384 > root RSA-4096
  Leaf          postquantumready.dev, 90 days remaining
  Provider      Cloudflare
  Next steps
    good  Traffic encryption is post-quantum ready
    good  Strong interim certificate posture
    good  Offer ML-KEM-1024 if you serve CNSA 2.0 customers
  https://postquantumready.dev/postquantumready.dev

google.com  50/100  C  Post-quantum traffic, P-256 CA losing Chrome & Apple trust
  Key exchange  X25519MLKEM768 (0x11ec)
  TLS           TLSv1.3, minimum accepted TLSv1.0
  Certificates  Chrome & Apple distrust P-256 CA in 95 days
  Chain         leaf ECDSA P-256 > intermediate ECDSA P-256 > root ECDSA P-384
  Leaf          *.google.com, 47 days remaining
  Provider      Google
  ! P-256 CA    chains to an ECDSA P-256 intermediate CA (WE2 (Google Trust Services)); Chrome and Apple distrust on 2027-03-15 (95 days left)
  Next steps
    now   Replace P-256 CA certificate before March 15, 2027 (in 95 days)
    now   Disable deprecated TLSv1.0 (enforce TLS 1.2 minimum)
    next  Disable non-forward-secret RSA key exchange on TLS 1.2
  https://postquantumready.dev/google.com
```

Output is colored on a terminal and plain when piped. `NO_COLOR` and `--no-color` are respected, `FORCE_COLOR` forces color on.

## Options

| Flag | Effect |
| --- | --- |
| `--json` | Full reports as JSON. One domain prints an object, several print an array. A domain that could not be probed appears as `{ "domain", "error" }`. |
| `--markdown` | Reports as Markdown, the same format the website and MCP server return. |
| `--min-grade <grade>` | Exit 1 if any domain grades below it. One of `A+ A A- B+ B C D F`. |
| `--min-score <n>` | Exit 1 if any domain scores below `n` (0 to 100). |
| `--timeout <ms>` | Per-domain time limit, 1000 to 300000 (default 30000). |
| `--no-color` | Disable colors. |
| `-h`, `--help` / `-v`, `--version` | Help and version. |

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Scan finished and every gate you set passed. |
| 1 | A domain graded below `--min-grade` or scored below `--min-score`. With a gate set, a domain that could not be probed also counts as a failure. |
| 2 | Usage error (missing domain, unknown flag, invalid value). |
| 3 | Every domain failed to probe (DNS failure, no TLS on 443, blocked target, timeout). |

Private, loopback, link-local and raw IP targets are rejected before any packet is sent.

## Scan your code

The TLS grade covers the wire. `code` covers what you ship: classical key exchange and public-key encryption (ECDH, X25519, NaCl and libsodium boxes, RSA-OAEP, ECIES), TLS settings that block ML-KEM, runtimes without ML-KEM (Node images before 22.20 and 24.5, Go before 1.24, distro OpenSSL 3.0), weak symmetric crypto and classical signatures, across JS, TS, Python, Go, Rust, Dockerfiles and server configs.

```bash
npx post-quantum-ready code                          # current folder
npx post-quantum-ready code services/api web         # several folders
npx post-quantum-ready code github:owner/repo#main   # any public GitHub repo
npx post-quantum-ready code . --json                 # machine readable
npx post-quantum-ready code . --strict               # also fail on classical signatures
```

Verdicts: `fix` (exit 1), `plan` (classical signatures only), `chain-only` (blockchain keys only), `none`. Grades: **A+** (100) no classical public-key crypto, or blockchain keys only; **A** (90 to 96) classical signatures only; **B+ or lower** something to fix, since any `fix` finding caps the score at 79. The score starts at 100 and each class costs points: key exchange 35 for the first finding (up to 50), TLS settings and runtimes 15 (up to 20), weak symmetric crypto 13 (up to 18), signatures 4 (up to 10), blockchain keys 0. Vendored libraries, `node_modules` and minified bundles are skipped. Mark a deliberate exception with `pq-allow: <reason>` on the line, or `pq-allow-file: <reason>` in the first five lines of a file.

## Use it in CI

Fail the pipeline when a production hostname regresses below an `A-`:

```bash
npx post-quantum-ready --min-grade A- api.example.com www.example.com
```

GitLab CI, CircleCI, Jenkins, Buildkite and GitHub Actions all work the same way because the exit code is the contract:

```yaml
- name: Post-quantum TLS gate
  run: npx -y post-quantum-ready --min-grade A- api.example.com
```

## JSON mode

```bash
npx post-quantum-ready --json example.com | jq '{score: .overallScore, grade, kx: .raw.keyExchangeGroup}'
```

```bash
# Print every domain that is not yet negotiating ML-KEM
npx post-quantum-ready --json a.example.com b.example.com \
  | jq -r '.[] | select(.raw.keyExchangeGroup | test("MLKEM") | not) | .domain'
```

## MCP server for AI agents

The same scanner is available as a [Model Context Protocol](https://modelcontextprotocol.io) server. Tools: `check_domain` (live probe, returns structured results plus Markdown), `get_scoring_methodology`, and `get_developer_docs`. Everything is read only.

### Claude Code

```bash
claude mcp add post-quantum-ready -- npx -y post-quantum-ready mcp
```

### Claude Desktop, Cursor, Windsurf

Add this to `claude_desktop_config.json`, `~/.cursor/mcp.json`, or your client's MCP config:

```json
{
  "mcpServers": {
    "post-quantum-ready": {
      "command": "npx",
      "args": ["-y", "post-quantum-ready", "mcp"]
    }
  }
}
```

### VS Code

Add this to `.vscode/mcp.json`:

```json
{
  "servers": {
    "post-quantum-ready": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "post-quantum-ready", "mcp"]
    }
  }
}
```

Then ask: "Is example.com ready for post-quantum TLS?" The server keeps a five minute in-memory cache and writes only MCP frames to stdout (logs go to stderr).

### Zero install: remote MCP

No Node.js needed. Point any streamable HTTP MCP client at the hosted server:

```text
https://postquantumready.dev/mcp
```

```bash
claude mcp add --transport http post-quantum-ready https://postquantumready.dev/mcp
```

The remote server scans from the hosted region and is rate limited. Use the local `mcp` command to probe from your own network.

## How scoring works

A site scores 0 to 100 from two pillars:

| Pillar | Points | What counts |
| --- | ---: | --- |
| Traffic encryption | 60 | Negotiated key exchange group (45): standardized ML-KEM hybrids earn full marks, the old Kyber draft earns 30, classical curves earn little or nothing. Protocol and forward secrecy (15): TLS 1.3 with TLS 1.0 and 1.1 disabled. |
| Certificates | 40 | Chain algorithm strength (28): post-quantum, then P-384 or RSA-3072+, then RSA-2048, then non-CNSA ECC. Certificate lifetime (12) as a rotation agility proxy. Any chain through an ECDSA P-256 CA scores 0 on this pillar. |

Grades run `A+` (97 to 100, requires post-quantum certificates, not yet reachable on the public web), `A`, `A-`, `B+`, `B`, `C`, `D`, to `F`. The full rubric is at [the methodology page](https://postquantumready.dev/methodology). References include NIST FIPS 203, IETF `draft-ietf-tls-ecdhe-mlkem`, NSA CNSA 2.0, and the Chrome and Apple P-256 CA deprecation announcements.

## Links

- Website and web scanner: https://postquantumready.dev
- Methodology: https://postquantumready.dev/methodology
- Developer docs (REST API, OpenAPI, MCP): https://postquantumready.dev/docs
- Source and issues: https://github.com/nirholas/post-quantum-ready

## Credit

Built by [nirholas](https://github.com/nirholas) (nichxbt). MIT licensed. TLS probe core originally adapted from [ismywebsitepostquantum](https://github.com/rauchg/ismywebsitepostquantum) (MIT).

## License

MIT. See `LICENSE`.
