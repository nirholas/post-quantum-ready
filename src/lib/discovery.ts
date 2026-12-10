import crypto from "node:crypto";
import {
  MCP_SERVER_NAME,
  NPM_PACKAGE,
  MCP_SERVER_VERSION,
  MCP_URL,
  REPO_URL,
  SITE_DESCRIPTION,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site-content";

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = ["2026-07-28", "2025-11-25", "2025-06-18"];

export function buildMcpServerCard() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: MCP_SERVER_NAME,
    title: SITE_TITLE,
    description:
      "Probe any public website over live TLS 1.3 for hybrid post-quantum key exchange (X25519MLKEM768) and inspect its X.509 certificate chain.",
    version: MCP_SERVER_VERSION,
    websiteUrl: `${SITE_URL}/`,
    repository: {
      source: "github",
      url: REPO_URL,
    },
    remotes: [
      {
        type: "streamable-http",
        url: MCP_URL,
        supportedProtocolVersions: SUPPORTED_MCP_PROTOCOL_VERSIONS,
      },
    ],
  };
}

export function buildAiCatalog() {
  return {
    specVersion: "1.0",
    entries: [
      {
        identifier: "urn:air:postquantumready.dev:mcp:post-quantum-ready",
        type: "application/mcp-server-card+json",
        url: `${SITE_URL}/mcp/server-card`,
      },
    ],
  };
}

export function buildServerRegistryManifest() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    name: MCP_SERVER_NAME,
    title: SITE_TITLE,
    description: "Grade any website's post-quantum TLS (ML-KEM) and certificates, plus PQ migration deadlines.",
    version: MCP_SERVER_VERSION,
    websiteUrl: `${SITE_URL}/`,
    repository: { url: "https://github.com/nirholas/post-quantum-ready", source: "github", subfolder: "cli" },
    packages: [
      {
        registryType: "npm",
        registryBaseUrl: "https://registry.npmjs.org",
        identifier: NPM_PACKAGE,
        version: MCP_SERVER_VERSION,
        runtimeHint: "npx",
        transport: { type: "stdio" },
        packageArguments: [{ type: "positional", value: "mcp" }],
      },
    ],
    remotes: [
      {
        type: "streamable-http",
        url: MCP_URL,
      },
    ],
  };
}

export function buildApiCatalog() {
  return {
    linkset: [
      {
        anchor: `${SITE_URL}/api/v1/check`,
        "service-desc": [
          {
            href: `${SITE_URL}/openapi.json`,
            type: "application/vnd.oai.openapi+json",
          },
        ],
        "service-doc": [
          {
            href: `${SITE_URL}/docs`,
            type: "text/html",
          },
          {
            href: `${SITE_URL}/docs`,
            type: "text/markdown",
          },
        ],
      },
      {
        anchor: MCP_URL,
        "service-desc": [
          {
            href: `${SITE_URL}/mcp/server-card`,
            type: "application/mcp-server-card+json",
          },
        ],
        "service-doc": [
          {
            href: `${SITE_URL}/docs`,
            type: "text/markdown",
          },
        ],
      },
    ],
  };
}

export const AGENT_SKILL_MD = `---
name: post-quantum-tls
description: Check any public website for post-quantum TLS key exchange (X25519MLKEM768 / ML-KEM), minimum TLS version, static RSA fallback, and X.509 certificate chain readiness including Chrome and Apple's March 15, 2027 ECDSA P-256 CA distrust deadline.
---

# Post-Quantum TLS Check

Use Post-Quantum Ready to run live wire-level TLS 1.3 handshakes and X.509 certificate chain inspections on any public domain. All interfaces are public, read-only, and free without authentication.

## Streamable HTTP MCP server

Connect to \`${MCP_URL}\` using Streamable HTTP with no credentials.

Available tools:
- \`check_domain\`: Probes a public domain (e.g. \`vercel.com\`) and returns a 0-100 score, A+ to F grade, key exchange group, minimum TLS version, static RSA check, Chrome and Apple P-256 CA distrust status, full certificate chain, and recommendations.
- \`get_scoring_methodology\`: Returns the complete 100-point scoring rubric and grade boundaries.
- \`get_developer_docs\`: Returns API, MCP, rate limit, and Markdown negotiation documentation.

## Public REST API

\`\`\`sh
curl -sS "${SITE_URL}/api/v1/check?domain=cloudflare.com"
\`\`\`

Responses include \`overallScore\`, \`grade\`, \`verdict\`, \`traffic\`, \`certificates\`, \`chromeP256CaDeprecation\`, \`chain\`, \`recommendations\`, and \`raw\`. Errors follow RFC 9457 \`application/problem+json\`.

## When to use

- Checking whether domains your application serves or calls negotiate \`X25519MLKEM768\`.
- Auditing certificate chains for ECDSA P-256 CAs before Chrome stops trusting and Apple blocks them on March 15, 2027 (and Apple halts P-256 CA subscriber signing on January 15, 2027).
- Verifying that \`TLSv1.0\` / \`TLSv1.1\` and non-PFS static RSA key exchange are disabled.

## Limits

- Public hostnames on port 443 only; private, loopback, link-local, and raw IP addresses are rejected.
- Complete results are cached regionally for 5 minutes.
- Rate limit: 60 requests per IP per 60 seconds.
`;

export function buildAgentSkillsIndex() {
  const digest = crypto.createHash("sha256").update(AGENT_SKILL_MD, "utf8").digest("hex");
  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: [
      {
        name: "post-quantum-tls",
        type: "skill-md",
        description:
          "Check any public website for post-quantum TLS key exchange (X25519MLKEM768 / ML-KEM), minimum TLS version, and X.509 certificate chain readiness including Chrome and Apple's March 15, 2027 ECDSA P-256 CA cutoff.",
        url: `${SITE_URL}/.well-known/agent-skills/post-quantum-tls/SKILL.md`,
        digest: `sha256:${digest}`,
      },
    ],
  };
}

export function buildOpenApiSpec() {
  const rateLimitHeaders = {
    "RateLimit-Policy": {
      description: "Quota policy in the current IETF RateLimit structured-field format.",
      schema: { type: "string" },
    },
    RateLimit: {
      description: "Current remaining quota and reset time in IETF RateLimit structured-field format.",
      schema: { type: "string" },
    },
    "RateLimit-Limit": {
      description: "Compatibility form of the request quota.",
      schema: { type: "integer" },
    },
    "RateLimit-Remaining": {
      description: "Compatibility form of the remaining request quota.",
      schema: { type: "integer" },
    },
    "RateLimit-Reset": {
      description: "Seconds until the current quota window resets.",
      schema: { type: "integer" },
    },
  };

  return {
    openapi: "3.1.0",
    info: {
      title: `${SITE_TITLE} API`,
      version: "1.0.0",
      description: `${SITE_DESCRIPTION} Public, read-only, no authentication required.`,
      license: {
        name: "MIT",
        url: `${REPO_URL}/blob/main/LICENSE`,
      },
      contact: {
        name: "Project Issues and Corrections",
        url: `${SITE_URL}/contact`,
      },
    },
    externalDocs: {
      description: "Developer docs, MCP integration, versioning, and error model",
      url: `${SITE_URL}/docs`,
    },
    servers: [
      {
        url: SITE_URL,
        description: "Production API",
      },
    ],
    tags: [
      {
        name: "Checks",
        description: "Live and cached post-quantum TLS readiness checks.",
      },
    ],
    paths: {
      "/api/v1/scan-repo": {
        get: {
          operationId: "scanRepositoryPostQuantumV1",
          summary: "Scan a public GitHub repository for quantum-vulnerable cryptography",
          description:
            "Downloads a public GitHub repository and scans its source and config for classical key exchange and public-key encryption, TLS settings that block ML-KEM, runtimes without ML-KEM, weak symmetric crypto, classical signatures and blockchain keys. Returns a verdict (fix, plan, chain-only, none) with file and line findings. Cached 10 minutes; limited to 6 scans per minute per client.",
          tags: ["Checks"],
          security: [],
          parameters: [
            { in: "query", name: "repo", required: true, description: "owner/name or a github.com URL.", schema: { type: "string", minLength: 3, maxLength: 200 }, example: "nirholas/post-quantum-ready" },
            { in: "query", name: "ref", required: false, description: "Branch, tag or commit. Defaults to the default branch.", schema: { type: "string", maxLength: 200 } },
          ],
          responses: {
            "200": {
              description: "Code scan report",
              headers: rateLimitHeaders,
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["repo", "ref", "scannedAt", "files", "action", "score", "grade", "counts", "hits", "truncated"],
                    properties: {
                      repo: { type: "string" },
                      ref: { type: "string" },
                      scannedAt: { type: "string", format: "date-time" },
                      files: { type: "integer" },
                      action: { type: "string", enum: ["fix", "plan", "chain-only", "none"] },
                      score: { type: "integer", minimum: 0, maximum: 100, description: "100 minus the penalty of each unexcused finding class; anything to fix caps it at 79." },
                      grade: { type: "string", enum: ["A+", "A", "A-", "B+", "B", "C", "D", "F"], description: "A+ no classical public-key crypto or chain keys only, A classical signatures only, B+ or lower something to fix." },
                      counts: { type: "object", additionalProperties: { type: "integer" } },
                      truncated: { type: "boolean" },
                      hits: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            file: { type: "string" },
                            line: { type: "integer" },
                            rule: { type: "string" },
                            cls: { type: "string", enum: ["kex", "tls", "runtime", "sym", "sig", "chain"] },
                            note: { type: "string" },
                            text: { type: "string" },
                            allowed: { type: "boolean" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            "400": { description: "Missing or invalid repo or ref", headers: rateLimitHeaders, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
            "404": { description: "Repository not found or private", headers: rateLimitHeaders, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
            "413": { description: "Repository too large to scan online", headers: rateLimitHeaders, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
            "429": { description: "Rate limit exceeded", headers: { "Retry-After": { schema: { type: "integer" } }, ...rateLimitHeaders }, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
            "502": { description: "GitHub download failed", headers: rateLimitHeaders, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
            "503": { description: "Scanner busy", headers: rateLimitHeaders, content: { "application/problem+json": { schema: { $ref: "#/components/schemas/ProblemDetails" } } } },
          },
        },
      },
      "/api/v1/check": {
        get: {
          operationId: "checkDomainPostQuantumV1",
          summary: "Check a public website for post-quantum TLS readiness",
          description:
            "Performs a live TLS 1.3 handshake probe (offering X25519MLKEM768) and X.509 certificate chain inspection for one public domain, or returns the 5-minute cached result. Read-only, single-resource check with no request body or authentication.",
          tags: ["Checks"],
          security: [],
          parameters: [
            {
              in: "query",
              name: "domain",
              required: true,
              description: "Public domain name or HTTPS URL to inspect (private IPs and localhost are rejected).",
              schema: {
                type: "string",
                minLength: 1,
                maxLength: 253,
              },
              example: "vercel.com",
            },
          ],
          responses: {
            "200": {
              description: "Post-quantum TLS readiness report",
              headers: {
                "X-Cache": {
                  description: "HIT when served from 5-minute in-memory cache, MISS on a live probe.",
                  schema: { type: "string", enum: ["HIT", "MISS"] },
                },
                "Cache-Control": { schema: { type: "string" } },
                Link: { schema: { type: "string" } },
                ...rateLimitHeaders,
              },
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SiteScoreReport" },
                },
              },
            },
            "400": {
              description: "Missing, invalid, or blocked target domain",
              headers: rateLimitHeaders,
              content: {
                "application/problem+json": {
                  schema: { $ref: "#/components/schemas/ProblemDetails" },
                },
              },
            },
            "405": {
              description: "Unsupported HTTP method",
              headers: {
                Allow: { schema: { type: "string" } },
              },
              content: {
                "application/problem+json": {
                  schema: { $ref: "#/components/schemas/ProblemDetails" },
                },
              },
            },
            "429": {
              description: "Public rate limit exceeded",
              headers: {
                "Retry-After": { schema: { type: "integer" } },
                ...rateLimitHeaders,
              },
              content: {
                "application/problem+json": {
                  schema: { $ref: "#/components/schemas/ProblemDetails" },
                },
              },
            },
            "502": {
              description: "Upstream TLS probe failed or timed out",
              headers: rateLimitHeaders,
              content: {
                "application/problem+json": {
                  schema: { $ref: "#/components/schemas/ProblemDetails" },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        ProblemDetails: {
          type: "object",
          required: ["type", "title", "status", "code", "detail", "resolution"],
          properties: {
            type: { type: "string", format: "uri" },
            title: { type: "string" },
            status: { type: "integer" },
            code: { type: "string" },
            detail: { type: "string" },
            resolution: { type: "string" },
          },
        },
        PillarEvaluation: {
          type: "object",
          required: ["score", "maxScore", "status", "label", "headline", "summary", "checks"],
          properties: {
            score: { type: "integer" },
            maxScore: { type: "integer" },
            status: { type: "string", enum: ["post-quantum", "interim", "classical", "weak"] },
            label: { type: "string" },
            headline: { type: "string" },
            summary: { type: "string" },
            checks: {
              type: "array",
              items: {
                type: "object",
                required: ["label", "value", "status"],
                properties: {
                  label: { type: "string" },
                  value: { type: "string" },
                  mono: { type: "boolean" },
                  status: { type: "string", enum: ["pass", "info", "warn", "fail"] },
                },
              },
            },
          },
        },
        SiteScoreReport: {
          type: "object",
          required: [
            "domain",
            "resolvedIp",
            "scannedAt",
            "durationMs",
            "noActionNeeded",
            "overallScore",
            "grade",
            "verdict",
            "summary",
            "traffic",
            "certificates",
            "chain",
            "recommendations",
            "raw",
          ],
          properties: {
            domain: { type: "string" },
            resolvedIp: { type: "string" },
            scannedAt: { type: "string", format: "date-time" },
            durationMs: { type: "integer" },
            provider: {
              anyOf: [
                {
                  type: "object",
                  required: ["id", "name"],
                  properties: {
                    id: { type: "string" },
                    name: { type: "string" },
                  },
                },
                { type: "null" },
              ],
            },
            noActionNeeded: { type: "boolean" },
            overallScore: { type: "integer", minimum: 0, maximum: 100 },
            grade: { type: "string", enum: ["A+", "A", "A-", "B+", "B", "C", "D", "F"] },
            verdict: { type: "string" },
            summary: { type: "string" },
            traffic: { $ref: "#/components/schemas/PillarEvaluation" },
            certificates: { $ref: "#/components/schemas/PillarEvaluation" },
            chromeP256CaDeprecation: {
              anyOf: [
                {
                  type: "object",
                  required: [
                    "affected",
                    "cutoffDate",
                    "daysUntilCutoff",
                    "cutoffPassed",
                    "caSubject",
                    "caRole",
                    "caFingerprints",
                  ],
                  properties: {
                    affected: { type: "boolean" },
                    cutoffDate: { type: "string" },
                    daysUntilCutoff: { type: "integer" },
                    cutoffPassed: { type: "boolean" },
                    caSubject: { type: "string" },
                    caRole: { type: "string", enum: ["intermediate", "root"] },
                    caFingerprints: { type: "array", items: { type: "string" } },
                  },
                },
                { type: "null" },
              ],
            },
            chain: { type: "array", items: { type: "object" } },
            recommendations: {
              type: "array",
              items: {
                type: "object",
                required: ["priority", "title", "detail"],
                properties: {
                  priority: { type: "string", enum: ["now", "next", "good"] },
                  title: { type: "string" },
                  detail: { type: "string" },
                },
              },
            },
            raw: { type: "object" },
          },
        },
      },
    },
  };
}
