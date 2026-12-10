import { parseArgs } from "node:util";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { MCP_INSTRUCTIONS, registerPostQuantumTools, type ScanResult } from "@/lib/mcp-tools";
import { scoreProbeResult, type SiteScoreReport } from "@/lib/scoring";
import {
  formatReportMarkdown,
  MCP_SERVER_NAME,
  NPM_PACKAGE,
  REPO_URL,
  SITE_URL,
} from "@/lib/site-content";
import { friendlyProbeError, normalizeDomain, probeWebsite } from "@/lib/tls-probe";
import { ACTION_TEXT, CLASS_LABELS, formatCodeScanMarkdown, summarize, type CodeClass, type FileHit } from "@/lib/code-scan";
import { scanDirectory } from "@/lib/code-scan-fs";
import { parseRepo, scanGitHubRepo } from "@/lib/github-scan";
import { existsSync, statSync } from "node:fs";

/** Injected by cli/build.mjs from cli/package.json. */
declare const __CLI_VERSION__: string;

const EXIT_OK = 0;
const EXIT_GATE_FAILED = 1;
const EXIT_USAGE = 2;
const EXIT_PROBE_FAILED = 3;

const CONCURRENCY = 4;
const DEFAULT_TIMEOUT_MS = 30_000;
const MCP_CACHE_TTL_MS = 5 * 60_000;

type Grade = SiteScoreReport["grade"];
const GRADE_ORDER: Grade[] = ["F", "D", "C", "B", "B+", "A-", "A", "A+"];

class UsageError extends Error {}

class ScanError extends Error {
  resolution: string;
  constructor(message: string, resolution: string) {
    super(message);
    this.name = "ScanError";
    this.resolution = resolution;
  }
}

const HELP = `${NPM_PACKAGE} ${__CLI_VERSION__}
Check whether a website is ready for post-quantum TLS (ML-KEM / X25519MLKEM768) and
audit its certificate chain. Probes run locally from your machine.

Usage
  ${NPM_PACKAGE} <domain> [more domains...] [options]
  ${NPM_PACKAGE} code [paths or github:owner/repo...] [--json|--markdown] [--strict]
                              Scan source code for quantum-vulnerable crypto (default: .)
  ${NPM_PACKAGE} mcp          Start the stdio MCP server
  pq-ready <domain>           Short alias for the command above

Options
  --json                 Print full reports as JSON (one object, or an array for many domains)
  --markdown             Print reports as Markdown
  --min-grade <grade>    Exit 1 if any domain grades below it (A+, A, A-, B+, B, C, D, F)
  --min-score <n>        Exit 1 if any domain scores below n (0-100)
  --timeout <ms>         Per-domain time limit in milliseconds (default ${DEFAULT_TIMEOUT_MS})
  --no-color             Disable colored output (NO_COLOR is also respected)
  --strict               code: also exit 1 when only classical signatures are found
  -h, --help             Show this help
  -v, --version          Show the version

Exit codes
  0  success (and every gate passed, if you set one)
  1  a domain graded below --min-grade or scored below --min-score,
     or code found crypto that needs fixing (--strict: any classical crypto)
  2  usage error
  3  every domain failed to probe

Examples
  npx ${NPM_PACKAGE} example.com
  npx ${NPM_PACKAGE} --min-grade A- api.example.com www.example.com
  npx ${NPM_PACKAGE} --json example.com | jq '.overallScore'
  npx ${NPM_PACKAGE} code .
  npx ${NPM_PACKAGE} code github:nirholas/post-quantum-ready
  claude mcp add ${NPM_PACKAGE} -- npx -y ${NPM_PACKAGE} mcp

Site     ${SITE_URL}
Source   ${REPO_URL}
`;

interface ColorFns {
  bold: (s: string) => string;
  dim: (s: string) => string;
  red: (s: string) => string;
  green: (s: string) => string;
  yellow: (s: string) => string;
  cyan: (s: string) => string;
}

function makeColors(enabled: boolean): ColorFns {
  const wrap = (open: number, close: number) => (s: string) =>
    enabled ? `\u001b[${open}m${s}\u001b[${close}m` : s;
  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    red: wrap(31, 39),
    green: wrap(32, 39),
    yellow: wrap(33, 39),
    cyan: wrap(36, 39),
  };
}

function colorEnabled(noColorFlag: boolean): boolean {
  if (noColorFlag || "NO_COLOR" in process.env) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0") return true;
  return Boolean(process.stdout.isTTY) && process.env.TERM !== "dumb";
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out after ${ms}ms probing ${label}.`)),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function probeDomain(rawDomain: string, timeoutMs: number): Promise<SiteScoreReport> {
  let domain: string;
  try {
    domain = normalizeDomain(rawDomain);
  } catch (err) {
    throw new ScanError(
      err instanceof Error ? err.message : "Invalid domain name.",
      "Provide a valid public domain name such as 'example.com' or 'https://example.com'."
    );
  }
  try {
    return scoreProbeResult(await withTimeout(probeWebsite(domain), timeoutMs, domain));
  } catch (err) {
    const message =
      err instanceof Error && err.message.startsWith("Timed out after")
        ? err.message
        : friendlyProbeError(err);
    throw new ScanError(
      message,
      "Verify that the domain resolves publicly and accepts TLS connections on port 443, then retry."
    );
  }
}

function gradeRank(grade: Grade): number {
  return GRADE_ORDER.indexOf(grade);
}

function parseMinGrade(value: string): Grade {
  const normalized = value.trim().toUpperCase();
  const match = GRADE_ORDER.find((g) => g === normalized);
  if (!match) {
    throw new UsageError(
      `Invalid --min-grade "${value}". Use one of: ${[...GRADE_ORDER].reverse().join(", ")}.`
    );
  }
  return match;
}

function parseMinScore(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw new UsageError(`Invalid --min-score "${value}". Use a number from 0 to 100.`);
  }
  return n;
}

function parseTimeout(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1000 || n > 300_000) {
    throw new UsageError(`Invalid --timeout "${value}". Use milliseconds between 1000 and 300000.`);
  }
  return n;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<Promise<R>[]> {
  let active = 0;
  const waiters: (() => void)[] = [];
  const acquire = async () => {
    if (active >= limit) await new Promise<void>((resolve) => waiters.push(resolve));
    active += 1;
  };
  const release = () => {
    active -= 1;
    waiters.shift()?.();
  };
  return items.map(async (item) => {
    await acquire();
    try {
      return await fn(item);
    } finally {
      release();
    }
  });
}

function gradeColor(c: ColorFns, grade: Grade): (s: string) => string {
  if (grade === "A+" || grade === "A" || grade === "A-") return c.green;
  if (grade === "B+" || grade === "B") return c.yellow;
  return c.red;
}

function statusColor(c: ColorFns, status: "pass" | "info" | "warn" | "fail" | "post-quantum" | "interim" | "classical" | "weak") {
  if (status === "pass" || status === "post-quantum") return c.green;
  if (status === "warn" || status === "interim") return c.yellow;
  if (status === "fail" || status === "weak" || status === "classical") return c.red;
  return c.dim;
}

function formatChain(report: SiteScoreReport): string {
  if (report.chain.length === 0) return "unavailable";
  return report.chain.map((cert) => `${cert.role} ${cert.crypto.publicKeyLabel}`).join(" > ");
}

function formatHumanReport(report: SiteScoreReport, c: ColorFns): string {
  const label = (s: string) => c.dim(s.padEnd(14));
  const gc = gradeColor(c, report.grade);
  const lines: string[] = [];
  lines.push(
    `${c.bold(report.domain)}  ${gc(c.bold(`${report.overallScore}/100  ${report.grade}`))}  ${c.dim(report.verdict)}`
  );

  const group = report.raw.keyExchangeGroup ?? "unknown";
  const hex = report.raw.keyExchangeHex ? ` (${report.raw.keyExchangeHex})` : "";
  lines.push(`  ${label("Key exchange")}${statusColor(c, report.traffic.status)(group)}${c.dim(hex)}`);
  lines.push(
    `  ${label("TLS")}${report.raw.tlsVersion}, minimum accepted ${report.raw.minTlsVersion}`
  );
  const leaf = report.chain[0];
  const certColor = statusColor(c, report.certificates.status);
  lines.push(`  ${label("Certificates")}${certColor(report.certificates.label)}`);
  lines.push(`  ${label("Chain")}${formatChain(report)}`);
  if (leaf) {
    lines.push(
      `  ${label("Leaf")}${leaf.subject}, ${leaf.isExpired ? c.red("expired") : `${leaf.daysRemaining} days remaining`}`
    );
  }
  if (report.provider) {
    lines.push(`  ${label("Provider")}${report.provider.name}`);
  }

  const dep = report.chromeP256CaDeprecation;
  if (dep?.affected) {
    const when = dep.cutoffPassed ? "deadline passed" : `${dep.daysUntilCutoff} days left`;
    lines.push(
      `  ${c.red("! P-256 CA".padEnd(14))}${c.red(
        `chains to an ECDSA P-256 ${dep.caRole} CA (${dep.caSubject}); Chrome and Apple distrust on ${dep.cutoffDate} (${when})`
      )}`
    );
  }

  const top = report.recommendations.slice(0, 3);
  if (top.length > 0) {
    lines.push(`  ${c.bold("Next steps")}`);
    for (const rec of top) {
      const tag = rec.priority === "now" ? c.red("now ") : rec.priority === "next" ? c.yellow("next") : c.green("good");
      lines.push(`    ${tag}  ${rec.title}`);
    }
  }
  lines.push(`  ${c.cyan(`${SITE_URL}/${encodeURIComponent(report.domain)}`)}`);
  return lines.join("\n");
}

function formatFailure(domain: string, message: string, c: ColorFns): string {
  return `${c.bold(domain)}  ${c.red("probe failed")}\n  ${message}`;
}

interface Outcome {
  domain: string;
  report: SiteScoreReport | null;
  error: string | null;
}

async function runScan(argv: {
  domains: string[];
  json: boolean;
  markdown: boolean;
  minGrade: Grade | null;
  minScore: number | null;
  timeoutMs: number;
  color: boolean;
}): Promise<number> {
  const c = makeColors(argv.color);
  const pending = await mapWithConcurrency(argv.domains, CONCURRENCY, async (domain): Promise<Outcome> => {
    try {
      return { domain, report: await probeDomain(domain, argv.timeoutMs), error: null };
    } catch (err) {
      return { domain, report: null, error: err instanceof Error ? err.message : String(err) };
    }
  });

  const streaming = !argv.json && !argv.markdown;
  const outcomes: Outcome[] = [];
  for (const promise of pending) {
    const outcome = await promise;
    outcomes.push(outcome);
    if (streaming) {
      const block = outcome.report
        ? formatHumanReport(outcome.report, c)
        : formatFailure(outcome.domain, outcome.error ?? "Unknown error.", c);
      process.stdout.write(`${block}\n\n`);
    }
  }

  if (argv.json) {
    const items = outcomes.map((o) => o.report ?? { domain: o.domain, error: o.error });
    const payload = items.length === 1 ? items[0] : items;
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else if (argv.markdown) {
    const blocks = outcomes.map((o) =>
      o.report
        ? formatReportMarkdown(o.report, false)
        : `# Post-Quantum TLS Report: ${o.domain}\n\nProbe failed: ${o.error}\n`
    );
    process.stdout.write(`${blocks.join("\n---\n\n")}\n`);
  }

  const failed = outcomes.filter((o) => !o.report);
  if (failed.length === outcomes.length) {
    for (const o of failed) process.stderr.write(`error: ${o.domain}: ${o.error}\n`);
    return EXIT_PROBE_FAILED;
  }

  const gated = argv.minGrade !== null || argv.minScore !== null;
  let gateFailed = false;
  for (const o of outcomes) {
    if (!o.report) {
      if (gated) {
        gateFailed = true;
        process.stderr.write(`gate: ${o.domain} could not be probed (${o.error})\n`);
      }
      continue;
    }
    if (argv.minGrade !== null && gradeRank(o.report.grade) < gradeRank(argv.minGrade)) {
      gateFailed = true;
      process.stderr.write(
        `gate: ${o.domain} graded ${o.report.grade}, below --min-grade ${argv.minGrade}\n`
      );
    }
    if (argv.minScore !== null && o.report.overallScore < argv.minScore) {
      gateFailed = true;
      process.stderr.write(
        `gate: ${o.domain} scored ${o.report.overallScore}, below --min-score ${argv.minScore}\n`
      );
    }
  }
  return gateFailed ? EXIT_GATE_FAILED : EXIT_OK;
}

function log(message: string): void {
  process.stderr.write(`${message}\n`);
}

function runMcp(): Promise<number> {
  const cache = new Map<string, { report: SiteScoreReport; at: number }>();

  const scan = async (rawDomain: string): Promise<ScanResult> => {
    let domain: string;
    try {
      domain = normalizeDomain(rawDomain);
    } catch (err) {
      throw new ScanError(
        err instanceof Error ? err.message : "Invalid domain name.",
        "Provide a valid public domain name such as 'example.com' or 'https://example.com'."
      );
    }
    const hit = cache.get(domain);
    if (hit && Date.now() - hit.at < MCP_CACHE_TTL_MS) {
      return { report: hit.report, cached: true };
    }
    const report = await probeDomain(domain, DEFAULT_TIMEOUT_MS);
    if (report.raw.certificatesAvailable && report.raw.minTlsVersion !== "inconclusive") {
      cache.set(domain, { report, at: Date.now() });
    }
    return { report, cached: false };
  };

  return new Promise<number>((resolve) => {
    const handle = serveStdio(
      () => {
        const server = new McpServer(
          { name: MCP_SERVER_NAME, version: __CLI_VERSION__ },
          { instructions: MCP_INSTRUCTIONS }
        );
        registerPostQuantumTools(server, { scan });
        return server;
      },
      { onerror: (err) => log(`mcp: ${err.message}`) }
    );
    log(`${NPM_PACKAGE} ${__CLI_VERSION__} MCP server ready on stdio`);
    const stop = () => {
      handle.close().then(
        () => resolve(EXIT_OK),
        () => resolve(EXIT_OK)
      );
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    process.stdin.once("end", stop);
  });
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      markdown: { type: "boolean", default: false },
      "min-grade": { type: "string" },
      "min-score": { type: "string" },
      timeout: { type: "string" },
      "no-color": { type: "boolean", default: false },
      strict: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });

  if (values.help) {
    process.stdout.write(HELP);
    return EXIT_OK;
  }
  if (values.version) {
    process.stdout.write(`${__CLI_VERSION__}\n`);
    return EXIT_OK;
  }
  if (positionals.length === 0) {
    throw new UsageError("Missing domain. Try: post-quantum-ready example.com");
  }

  if (positionals[0] === "mcp") {
    if (positionals.length > 1) throw new UsageError("The mcp command takes no arguments.");
    return runMcp();
  }

  if (values.json && values.markdown) {
    throw new UsageError("Choose one of --json or --markdown, not both.");
  }

  if (positionals[0] === "code") {
    return runCode({
      targets: positionals.length > 1 ? [...new Set(positionals.slice(1))] : ["."],
      json: values.json,
      markdown: values.markdown,
      strict: values.strict,
      color: colorEnabled(values["no-color"]),
    });
  }

  return runScan({
    domains: [...new Set(positionals)],
    json: values.json,
    markdown: values.markdown,
    minGrade: values["min-grade"] !== undefined ? parseMinGrade(values["min-grade"]) : null,
    minScore: values["min-score"] !== undefined ? parseMinScore(values["min-score"]) : null,
    timeoutMs: values.timeout !== undefined ? parseTimeout(values.timeout) : DEFAULT_TIMEOUT_MS,
    color: colorEnabled(values["no-color"]),
  });
}

const CODE_CLASS_ORDER: CodeClass[] = ["kex", "tls", "runtime", "sym", "sig", "chain"];

async function runCode(argv: { targets: string[]; json: boolean; markdown: boolean; strict: boolean; color: boolean }): Promise<number> {
  const c = makeColors(argv.color);
  const results: { target: string; files: number; hits: FileHit[]; truncated: boolean }[] = [];
  for (const target of argv.targets) {
    const remote = target.startsWith("github:") || (/^https?:\/\/(www\.)?github\.com\//i.test(target));
    if (remote || (!existsSync(target) && parseRepo(target))) {
      const [repo, ref] = target.replace(/^github:/, "").split("#");
      if (!remote) log(`${target} is not a local path; scanning github.com/${target}`);
      const r = await scanGitHubRepo(repo, ref);
      results.push({ target: `github:${r.repo}@${r.ref}`, files: r.files, hits: r.hits, truncated: r.truncated });
      continue;
    }
    if (!existsSync(target) || !statSync(target).isDirectory()) throw new UsageError(`${target} is not a directory or a GitHub repository.`);
    const r = scanDirectory(target);
    results.push({ target, files: r.files, hits: r.hits, truncated: false });
  }

  const all = results.flatMap((r) => r.hits);
  const { action, counts, score, grade } = summarize(all);
  if (argv.json) {
    const out = results.map((r) => ({ target: r.target, files: r.files, truncated: r.truncated, ...summarize(r.hits), hits: r.hits }));
    process.stdout.write(`${JSON.stringify(out.length === 1 ? out[0] : out, null, 2)}\n`);
  } else if (argv.markdown) {
    process.stdout.write(`${results.map((r) => formatCodeScanMarkdown(r.target, r, 50)).join("\n\n")}\n`);
  } else {
    for (const r of results) {
      const live = r.hits.filter((h) => !h.allowed);
      process.stdout.write(`\n${c.bold(r.target)}  ${c.dim(`${r.files} files scanned${r.truncated ? ", partial" : ""}`)}\n`);
      for (const cls of CODE_CLASS_ORDER) {
        const hits = live.filter((h) => h.cls === cls);
        if (!hits.length) continue;
        const color = cls === "sig" || cls === "chain" ? c.yellow : c.red;
        process.stdout.write(`\n  ${color(CLASS_LABELS[cls])} ${c.dim(`(${hits.length})`)}\n`);
        for (const h of hits) process.stdout.write(`    ${c.cyan(`${h.file}:${h.line}`)}  ${h.note}\n      ${c.dim(h.text)}\n`);
      }
    }
    const verdict = action === "fix" ? c.red : action === "none" ? c.green : c.yellow;
    process.stdout.write(`\n${verdict(c.bold(`Grade ${grade} (${score}/100)  Verdict: ${action}`))}  ${ACTION_TEXT[action]}\n`);
    if (counts.allowed) process.stdout.write(c.dim(`${counts.allowed} finding(s) marked pq-allow were excluded.\n`));
  }
  if (action === "fix" || (argv.strict && action !== "none")) return EXIT_GATE_FAILED;
  return EXIT_OK;
}

function exitAfterFlush(code: number): void {
  process.exitCode = code;
  process.stdout.write("", () => process.exit(code));
}

main(process.argv.slice(2)).then(exitAfterFlush, (err: unknown) => {
  const message = (err instanceof Error ? err.message : String(err)).replace(
    /\. To specify a positional.*$/s,
    "."
  );
  const isParseError =
    err instanceof Error && "code" in err && String(err.code).startsWith("ERR_PARSE_ARGS");
  if (err instanceof UsageError || isParseError) {
    process.stderr.write(`error: ${message}\nRun with --help for usage.\n`);
    exitAfterFlush(EXIT_USAGE);
    return;
  }
  process.stderr.write(`error: ${message}\n`);
  exitAfterFlush(EXIT_PROBE_FAILED);
});
