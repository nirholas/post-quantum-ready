import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { buildMcpServerCard } from "@/lib/discovery";
import type { SiteScoreReport } from "@/lib/scoring";
import { daysUntil, queryEvents, RESEARCH, RESEARCH_CATEGORIES, researchMarkdown } from "@/lib/research";
import {
  DOCS_MARKDOWN,
  formatReportMarkdown,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  METHODOLOGY_MARKDOWN,
  SITE_URL,
} from "@/lib/site-content";
import { formatCodeScanMarkdown, isScannablePath, scanText, summarize, type FileHit } from "@/lib/code-scan";
import { scanGitHubRepo } from "@/lib/github-scan";

const pillarCheckSchema = z.object({
  label: z.string(),
  value: z.string(),
  status: z.enum(["pass", "info", "warn", "fail"]),
});

const pillarSchema = z.object({
  score: z.number().int(),
  max_score: z.number().int(),
  status: z.enum(["post-quantum", "interim", "classical", "weak"]),
  label: z.string(),
  headline: z.string(),
  summary: z.string(),
  checks: z.array(pillarCheckSchema),
});

const certChainItemSchema = z.object({
  role: z.enum(["leaf", "intermediate", "root"]),
  subject: z.string(),
  issuer: z.string(),
  public_key_label: z.string(),
  public_key_type: z.string(),
  public_key_bits: z.number().int().nullable(),
  curve: z.string().nullable(),
  signature_algorithm: z.string(),
  is_key_post_quantum: z.boolean(),
  is_signature_post_quantum: z.boolean(),
  is_signature_weak: z.boolean(),
  valid_from: z.string(),
  valid_to: z.string(),
  lifetime_days: z.number().int(),
  days_remaining: z.number().int(),
  is_expired: z.boolean(),
});

const checkDomainInputSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .describe(
      "Public domain name or URL to test (for example 'cloudflare.com' or 'https://example.com'). Private IPs and internal hostnames are rejected."
    ),
  response_format: z
    .enum(["markdown", "json"])
    .default("markdown")
    .describe("How to format the text content returned alongside structuredContent."),
});

const checkDomainOutputSchema = z.object({
  domain: z.string(),
  report_url: z.string().url(),
  resolved_ip: z.string(),
  scanned_at: z.string(),
  duration_ms: z.number().int(),
  cached: z.boolean(),
  overall_score: z.number().int().min(0).max(100),
  grade: z.enum(["A+", "A", "A-", "B+", "B", "C", "D", "F"]),
  verdict: z.string(),
  summary: z.string(),
  no_action_needed: z.boolean(),
  provider: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .nullable(),
  traffic: pillarSchema,
  certificates: pillarSchema,
  chrome_p256_ca_deprecation: z
    .object({
      affected: z.boolean(),
      cutoff_date: z.string(),
      days_until_cutoff: z.number().int(),
      cutoff_passed: z.boolean(),
      ca_subject: z.string(),
      ca_role: z.enum(["intermediate", "root"]),
    })
    .nullable(),
  chain: z.array(certChainItemSchema),
  recommendations: z.array(
    z.object({
      priority: z.enum(["now", "next", "good"]),
      title: z.string(),
      detail: z.string(),
    })
  ),
  raw: z.object({
    tls_version: z.string(),
    min_tls_version: z.enum(["TLSv1.0", "TLSv1.1", "TLSv1.2", "TLSv1.3", "inconclusive"]),
    accepts_rsa_key_exchange: z.enum(["accepted", "rejected", "inconclusive"]),
    rsa_key_exchange_cipher: z.string().nullable(),
    cipher_suite: z.string(),
    key_exchange_group: z.string().nullable(),
    key_exchange_hex: z.string().nullable(),
    hello_retry_request: z.boolean(),
    forward_secrecy: z.boolean(),
    authorized: z.boolean(),
    authorization_error: z.string().nullable(),
    certificates_available: z.boolean(),
    probe_method: z.string(),
  }),
  extended: z.object({
    pq_preference: z.object({
      verdict: z.enum(["prefers-pq", "accepts-classical", "inconclusive"]),
      selected_group: z.string().nullable(),
      selected_group_hex: z.string().nullable(),
    }),
    cnsa2: z.object({
      state: z.enum(["supported", "unsupported", "inconclusive"]),
      group: z.string().nullable(),
      group_hex: z.string().nullable(),
      via: z.enum(["server-hello", "hello-retry-request"]).nullable(),
      attempted: z.array(z.string()),
    }),
    dnssec: z.object({
      status: z.enum(["signed", "unsigned", "inconclusive"]),
      zone: z.string().nullable(),
      validated: z.boolean().nullable(),
      algorithms: z.array(z.object({ number: z.number().int(), name: z.string() })),
      post_quantum: z.literal(false),
    }),
    caa: z.object({
      status: z.enum(["present", "none", "inconclusive"]),
      found_at: z.string().nullable(),
      issuers: z.array(z.string()),
      wildcard_issuers: z.array(z.string()).nullable(),
      issuance_forbidden: z.boolean(),
      iodef: z.array(z.string()),
    }),
  }),
});

const emptyInputSchema = z.object({}).strict();

const docOutputSchema = z.object({
  title: z.string(),
  canonical_url: z.string().url(),
  content_type: z.literal("text/markdown"),
  content: z.string(),
});

export interface ScanResult {
  report: SiteScoreReport;
  cached: boolean;
}

export interface PostQuantumToolDeps {
  /** Runs (or serves from cache) one scan. The web app rate-limits and caches; the CLI probes directly. */
  scan: (domain: string) => Promise<ScanResult>;
}

export const MCP_INSTRUCTIONS =
"Use check_domain to run a live post-quantum TLS 1.3 handshake probe (X25519MLKEM768) and X.509 certificate chain audit for any public website. Use get_pq_deadlines for dated browser, CA and government post-quantum deadlines with sources. Use scan_repository to scan a public GitHub repository's source for quantum-vulnerable cryptography, or scan_source for files you pass in. Use get_scoring_methodology to explain the 100-point rubric and Chrome and Apple March 15, 2027 ECDSA P-256 CA distrust rules, and get_developer_docs for API, MCP, and rate-limit documentation. All tools are public and read-only.";

function describeScanError(err: unknown): string {
  if (err && typeof err === "object" && "resolution" in err && err instanceof Error) {
    return `${err.message} ${String((err as { resolution: unknown }).resolution)}`;
  }
  return err instanceof Error ? err.message : "Failed to inspect domain.";
}

function buildStructured(report: SiteScoreReport, cached: boolean) {
  return {
    domain: report.domain,
    report_url: `${SITE_URL}/${encodeURIComponent(report.domain)}`,
    resolved_ip: report.resolvedIp,
    scanned_at: report.scannedAt,
    duration_ms: report.durationMs,
    cached,
    overall_score: report.overallScore,
    grade: report.grade,
    verdict: report.verdict,
    summary: report.summary,
    no_action_needed: report.noActionNeeded,
    provider: report.provider
      ? { id: report.provider.id, name: report.provider.name }
      : null,
    traffic: {
      score: report.traffic.score,
      max_score: report.traffic.maxScore,
      status: report.traffic.status,
      label: report.traffic.label,
      headline: report.traffic.headline,
      summary: report.traffic.summary,
      checks: report.traffic.checks.map((c) => ({
        label: c.label,
        value: c.value,
        status: c.status,
      })),
    },
    certificates: {
      score: report.certificates.score,
      max_score: report.certificates.maxScore,
      status: report.certificates.status,
      label: report.certificates.label,
      headline: report.certificates.headline,
      summary: report.certificates.summary,
      checks: report.certificates.checks.map((c) => ({
        label: c.label,
        value: c.value,
        status: c.status,
      })),
    },
    chrome_p256_ca_deprecation: report.chromeP256CaDeprecation
      ? {
          affected: report.chromeP256CaDeprecation.affected,
          cutoff_date: report.chromeP256CaDeprecation.cutoffDate,
          days_until_cutoff: report.chromeP256CaDeprecation.daysUntilCutoff,
          cutoff_passed: report.chromeP256CaDeprecation.cutoffPassed,
          ca_subject: report.chromeP256CaDeprecation.caSubject,
          ca_role: report.chromeP256CaDeprecation.caRole,
        }
      : null,
    chain: report.chain.map((cert) => ({
      role: cert.role,
      subject: cert.subject,
      issuer: cert.issuer,
      public_key_label: cert.crypto.publicKeyLabel,
      public_key_type: cert.crypto.publicKeyType,
      public_key_bits: cert.crypto.publicKeyBits,
      curve: cert.crypto.curve,
      signature_algorithm: cert.crypto.signatureAlgorithm,
      is_key_post_quantum: cert.crypto.isKeyPostQuantum,
      is_signature_post_quantum: cert.crypto.isSignaturePostQuantum,
      is_signature_weak: cert.crypto.isSignatureWeak,
      valid_from: cert.validFrom,
      valid_to: cert.validTo,
      lifetime_days: cert.lifetimeDays,
      days_remaining: cert.daysRemaining,
      is_expired: cert.isExpired,
    })),
    recommendations: report.recommendations.map((rec) => ({
      priority: rec.priority,
      title: rec.title,
      detail: rec.detail,
    })),
    raw: {
      tls_version: report.raw.tlsVersion,
      min_tls_version: report.raw.minTlsVersion,
      accepts_rsa_key_exchange: report.raw.acceptsRsaKeyExchange,
      rsa_key_exchange_cipher: report.raw.rsaKeyExchangeCipher,
      cipher_suite: report.raw.cipherSuite,
      key_exchange_group: report.raw.keyExchangeGroup,
      key_exchange_hex: report.raw.keyExchangeHex,
      hello_retry_request: report.raw.helloRetryRequest,
      forward_secrecy: report.raw.forwardSecrecy,
      authorized: report.raw.authorized,
      authorization_error: report.raw.authorizationError,
      certificates_available: report.raw.certificatesAvailable,
      probe_method: report.raw.probeMethod,
    },
    extended: {
      pq_preference: {
        verdict: report.extended.pqPreference.verdict,
        selected_group: report.extended.pqPreference.selectedGroup?.name ?? null,
        selected_group_hex: report.extended.pqPreference.selectedGroup?.hex ?? null,
      },
      cnsa2: {
        state: report.extended.cnsa2.state,
        group: report.extended.cnsa2.group?.name ?? null,
        group_hex: report.extended.cnsa2.group?.hex ?? null,
        via: report.extended.cnsa2.via,
        attempted: report.extended.cnsa2.attempted,
      },
      dnssec: {
        status: report.extended.dnssec.status,
        zone: report.extended.dnssec.zone,
        validated: report.extended.dnssec.validated,
        algorithms: report.extended.dnssec.algorithms.map((a) => ({ number: a.number, name: a.name })),
        post_quantum: report.extended.dnssec.postQuantum,
      },
      caa: {
        status: report.extended.caa.status,
        found_at: report.extended.caa.foundAt,
        issuers: report.extended.caa.issuers,
        wildcard_issuers: report.extended.caa.wildcardIssuers,
        issuance_forbidden: report.extended.caa.issuanceForbidden,
        iodef: report.extended.caa.iodef,
      },
    },
  };
}

export function toStructuredReport(report: SiteScoreReport, cached: boolean) {
  return buildStructured(report, cached);
}

export function registerPostQuantumTools(server: McpServer, deps: PostQuantumToolDeps): void {
  server.registerTool(
    "check_domain",
    {
      title: "Check website post-quantum TLS readiness",
      description:
        "Run a live wire-level TLS 1.3 handshake offering X25519MLKEM768 and inspect the presented X.509 certificate chain for one public domain. Returns a 0-100 score, A+ to F grade, negotiated key exchange group, minimum TLS version, static RSA fallback check, Chrome and Apple March 15, 2027 ECDSA P-256 CA distrust check, certificate chain details, and prioritized recommendations. Complete results are cached for 5 minutes; private IPs and localhost are rejected.",
      inputSchema: checkDomainInputSchema,
      outputSchema: checkDomainOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ domain, response_format }) => {
      try {
        const { report, cached } = await deps.scan(domain);
        const structured = buildStructured(report, cached);

        const text =
          response_format === "json"
            ? JSON.stringify(structured, null, 2)
            : formatReportMarkdown(report, cached);

        return {
          content: [{ type: "text", text }],
          structuredContent: structured,
        };
      } catch (err) {
        const message = describeScanError(err);
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        };
      }
    }
  );

  server.registerTool(
    "get_scoring_methodology",
    {
      title: "Get post-quantum scoring methodology",
      description:
        "Retrieve the complete 100-point scoring rubric, letter grade thresholds, NIST/IETF/NSA/CA-B Forum references, and Chrome and Apple March 15, 2027 ECDSA P-256 CA distrust rules used by Post-Quantum Ready. Performs no network scan and requires no arguments.",
      inputSchema: emptyInputSchema,
      outputSchema: docOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const structured = {
        title: "Post-Quantum Ready scoring methodology",
        canonical_url: `${SITE_URL}/methodology`,
        content_type: "text/markdown" as const,
        content: METHODOLOGY_MARKDOWN,
      };
      return {
        content: [{ type: "text", text: METHODOLOGY_MARKDOWN }],
        structuredContent: structured,
      };
    }
  );

  server.registerTool(
    "get_developer_docs",
    {
      title: "Get API and MCP developer documentation",
      description:
        "Retrieve integration guidance for the Post-Quantum Ready Streamable HTTP MCP server, versioned REST JSON API, OpenAPI contract, RFC 9457 error model, rate limits, SSRF boundaries, and Markdown content negotiation. Performs no network scan and requires no arguments.",
      inputSchema: emptyInputSchema,
      outputSchema: docOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const structured = {
        title: "Post-Quantum Ready developer documentation",
        canonical_url: `${SITE_URL}/docs`,
        content_type: "text/markdown" as const,
        content: DOCS_MARKDOWN,
      };
      return {
        content: [{ type: "text", text: DOCS_MARKDOWN }],
        structuredContent: structured,
      };
    }
  );

  server.registerTool(
    "get_pq_deadlines",
    {
      title: "Get post-quantum deadlines and research timeline",
      description:
        "Return dated, sourced post-quantum milestones that affect public websites: Chrome, Edge and Apple ECDSA P-256 CA distrust (2027-03-15), Apple's P-256 subscriber signing ban (2027-01-15), CA/Browser Forum certificate lifetime cuts (200, 100, 47 days), NSA CNSA 2.0 dates, NIST IR 8547 2030/2035 deprecations, EU, UK, Canada and Australia roadmaps, FIPS 203/204/205 and vendor ML-KEM defaults. Each event has a date, days_until, actor, jurisdiction, summary, recommended action and source links. Performs no network scan.",
      inputSchema: z.object({
        scope: z
          .enum(["upcoming", "past", "all"])
          .default("upcoming")
          .describe("upcoming lists soonest first; past lists newest first."),
        category: z
          .enum(RESEARCH_CATEGORIES as [string, ...string[]])
          .optional()
          .describe("Filter by category: deadline, browser, ca, standard, advisory, policy, vendor, research."),
        jurisdiction: z
          .string()
          .max(16)
          .optional()
          .describe("Filter by jurisdiction code such as US, EU, UK, DE, CA, AU or global."),
        query: z.string().max(120).optional().describe("Case-insensitive text search over title, summary, action and actor."),
        limit: z.number().int().min(1).max(100).default(20),
        include_faq: z.boolean().default(false).describe("Also return the curated FAQ answers."),
      }),
      outputSchema: z.object({
        updated: z.string(),
        count: z.number().int(),
        events: z.array(
          z.object({
            id: z.string(),
            date: z.string(),
            approximate: z.boolean(),
            days_until: z.number().int(),
            actor: z.string(),
            category: z.string(),
            jurisdiction: z.string(),
            title: z.string(),
            summary: z.string(),
            action: z.string(),
            sources: z.array(z.object({ title: z.string(), url: z.string(), verified: z.boolean() })),
          })
        ),
        faq: z.array(z.object({ q: z.string(), a: z.string() })).optional(),
        canonical_url: z.string().url(),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ scope, category, jurisdiction, query, limit, include_faq }) => {
      const now = new Date();
      const events = queryEvents({ scope, category, jurisdiction, query, limit, now }).map((e) => ({
        id: e.id,
        date: e.date,
        approximate: e.approximate,
        days_until: daysUntil(e, now),
        actor: e.actor,
        category: e.category,
        jurisdiction: e.jurisdiction,
        title: e.title,
        summary: e.summary,
        action: e.action,
        sources: e.sources.map((src) => ({ title: src.title, url: src.url, verified: src.verified })),
      }));
      const structured = {
        updated: RESEARCH.updated,
        count: events.length,
        events,
        ...(include_faq ? { faq: RESEARCH.faq } : {}),
        canonical_url: `${SITE_URL}/research`,
      };
      const text =
        events.length === 0
          ? "No post-quantum milestones match those filters. Try scope 'all' or drop a filter."
          : events
              .map((e) => {
                const when = e.days_until >= 0 ? ` (in ${e.days_until} days)` : "";
                return `- ${e.date}${e.approximate ? " (approx.)" : ""}${when} ${e.actor} [${e.jurisdiction}]: ${e.title}. Action: ${e.action} Source: ${e.sources[0]?.url ?? ""}`;
              })
              .join("\n");
      return { content: [{ type: "text", text }], structuredContent: structured };
    }
  );

  server.registerTool(
    "scan_repository",
    {
      title: "Scan a GitHub repository's code for quantum-vulnerable crypto",
      description:
        "Download a public GitHub repository and scan its source and config for cryptography that quantum computers break: classical key exchange and public-key encryption (ECDH, X25519, NaCl and libsodium boxes, RSA-OAEP, elliptic-curve integrated encryption), TLS settings that block ML-KEM, runtimes whose TLS cannot negotiate ML-KEM (old Node, Go, Debian), weak symmetric crypto, classical signatures and blockchain keys. Returns a verdict (fix, plan, chain-only, none), a 0-100 score and an A+ to F grade (A+ clean or chain keys only, A classical signatures only, B+ or lower something to fix), and file:line findings.",
      inputSchema: z.object({
        repo: z.string().min(3).max(200).describe("owner/name or a github.com URL, e.g. nirholas/post-quantum-ready"),
        ref: z.string().max(200).optional().describe("Branch, tag or commit. Defaults to the default branch."),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async ({ repo, ref }) => {
      try {
        const r = await scanGitHubRepo(repo, ref);
        const text = formatCodeScanMarkdown(`${r.repo}@${r.ref}`, r);
        return { content: [{ type: "text", text }], structuredContent: { ...r, hits: r.hits.slice(0, 500) } };
      } catch (err) {
        return { isError: true, content: [{ type: "text", text: describeScanError(err) }] };
      }
    }
  );

  server.registerTool(
    "scan_source",
    {
      title: "Scan source files for quantum-vulnerable crypto",
      description:
        "Scan source or config files you already have (pass path and content) for quantum-vulnerable cryptography with the same rules as scan_repository. Use for private code: nothing is stored.",
      inputSchema: z.object({
        files: z
          .array(z.object({ path: z.string().min(1).max(500), content: z.string().max(1_000_000) }))
          .min(1)
          .max(200)
          .describe("Files with repo-relative paths, e.g. src/crypto.ts or Dockerfile"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ files }) => {
      const hits: FileHit[] = [];
      let scanned = 0;
      for (const f of files) {
        const path = f.path.replace(/\\/g, "/").replace(/^\.?\//, "");
        if (!isScannablePath(path)) continue;
        scanned++;
        for (const h of scanText(path, f.content)) hits.push({ file: path, ...h });
      }
      const summary = summarize(hits);
      const text = formatCodeScanMarkdown(`${files.length} file(s)`, { files: scanned, hits });
      return { content: [{ type: "text", text }], structuredContent: { files: scanned, ...summary, hits } };
    }
  );

  server.registerResource(
    "post-quantum-ready-research",
    "post-quantum-ready://research",
    {
      title: "Post-quantum deadlines and research timeline",
      description: "Every dated post-quantum milestone affecting public websites, with sources and actions.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/markdown", text: researchMarkdown() }],
    })
  );

  server.registerPrompt(
    "audit_post_quantum_readiness",
    {
      title: "Audit domains for post-quantum readiness",
      description:
        "Scan one or more domains with check_domain, compare them against upcoming deadlines from get_pq_deadlines, and produce a prioritized migration plan.",
      argsSchema: z.object({
        domains: z.string().describe("Comma or space separated list of public domains to audit."),
      }),
    },
    async ({ domains }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Audit these domains for post-quantum readiness: ${domains}.\n\n1. Call check_domain for each domain (response_format "json").\n2. Call get_pq_deadlines with scope "upcoming" to get the dates that matter.\n3. Produce a table: domain, score, grade, key exchange group, certificate chain algorithm, P-256 CA exposure.\n4. List concrete actions per domain ordered by the nearest deadline it is exposed to, citing the deadline date and source.\nDo not invent results; only use tool output.`,
          },
        },
      ],
    })
  );

  server.registerResource(
    "post-quantum-ready-server-card",
    "mcp://server-card.json",
    {
      title: "Post-Quantum Ready MCP server card",
      description: "Remote connection metadata for the Post-Quantum Ready MCP server.",
      mimeType: "application/mcp-server-card+json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/mcp-server-card+json",
          text: JSON.stringify(buildMcpServerCard(), null, 2),
        },
      ],
    })
  );

  server.registerResource(
    "post-quantum-ready-methodology",
    "post-quantum-ready://methodology",
    {
      title: "Post-quantum TLS scoring methodology",
      description:
        "Complete 100-point scoring rubric, grade thresholds, and Chrome and Apple P-256 CA cutoff rules.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: METHODOLOGY_MARKDOWN,
        },
      ],
    })
  );

  server.registerResource(
    "post-quantum-ready-docs",
    "post-quantum-ready://docs",
    {
      title: "Developer documentation",
      description: "Streamable HTTP MCP server, REST API, OpenAPI, and Markdown negotiation docs.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: DOCS_MARKDOWN,
        },
      ],
    })
  );
}
