/**
 * DNS-side readiness probes: DNSSEC and CAA, queried over DNS-over-HTTPS.
 *
 * These never touch the scanned host. They ask public validating resolvers (Cloudflare first,
 * Google as fallback) about the domain's DNS records, so the SSRF guard on the TLS probes is not
 * involved. Every probe fails soft: a resolver outage yields an "inconclusive" result, never an
 * exception.
 */

export type FetchLike = typeof fetch;

export interface DohOptions {
  /** Injected for tests; defaults to the global fetch. */
  fetchImpl?: FetchLike;
  /** Per-request timeout. */
  requestTimeoutMs?: number;
}

export const DOH_ENDPOINTS = [
  { id: "cloudflare", url: "https://cloudflare-dns.com/dns-query" },
  { id: "google", url: "https://dns.google/resolve" },
] as const;

export type DohResolverId = (typeof DOH_ENDPOINTS)[number]["id"];

const DNS_TYPE = { SOA: 6, DNSKEY: 48, CAA: 257 } as const;
const DEFAULT_REQUEST_TIMEOUT_MS = 2500;
const MAX_ZONE_HOPS = 6;

interface DohRecord {
  name: string;
  type: number;
  data: string;
}

export interface DohAnswer {
  resolver: DohResolverId;
  /** DNS RCODE: 0 NOERROR, 3 NXDOMAIN. Other codes are never returned (the resolver is skipped). */
  status: number;
  /** Authenticated Data: the resolver validated the DNSSEC chain for this response. */
  ad: boolean;
  answers: DohRecord[];
  authority: DohRecord[];
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\.$/, "");
}

function parseRecords(raw: unknown): DohRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: DohRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.name !== "string" || typeof rec.type !== "number" || typeof rec.data !== "string") continue;
    out.push({ name: normalizeName(rec.name), type: rec.type, data: rec.data });
  }
  return out;
}

async function queryResolver(
  endpoint: (typeof DOH_ENDPOINTS)[number],
  name: string,
  type: number,
  opts: DohOptions
): Promise<DohAnswer | null> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const url = `${endpoint.url}?name=${encodeURIComponent(name)}&type=${type}&do=1`;
  try {
    const res = await fetchImpl(url, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(opts.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Record<string, unknown>;
    const status = body.Status;
    if (typeof status !== "number" || (status !== 0 && status !== 3)) return null;
    return {
      resolver: endpoint.id,
      status,
      ad: body.AD === true,
      answers: parseRecords(body.Answer),
      authority: parseRecords(body.Authority),
    };
  } catch {
    return null;
  }
}

/**
 * Asks Cloudflare, then Google, for one RRset. Returns null only when no resolver produced a usable
 * answer (network failure, timeout, SERVFAIL, malformed JSON).
 */
export async function dohQuery(name: string, type: number, opts: DohOptions = {}): Promise<DohAnswer | null> {
  for (const endpoint of DOH_ENDPOINTS) {
    const answer = await queryResolver(endpoint, normalizeName(name), type, opts);
    if (answer) return answer;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Name helpers
// ---------------------------------------------------------------------------------------------

/**
 * Names to examine when climbing the DNS tree from a hostname, most specific first, stopping before
 * the bare TLD ("www.example.co.uk" yields www.example.co.uk, example.co.uk, co.uk).
 */
export function ancestorNames(hostname: string): string[] {
  const labels = normalizeName(hostname).split(".").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < labels.length - 1; i++) {
    out.push(labels.slice(i).join("."));
  }
  return out;
}

function isSameOrParent(parent: string, child: string): boolean {
  return child === parent || child.endsWith(`.${parent}`);
}

// ---------------------------------------------------------------------------------------------
// DNSSEC
// ---------------------------------------------------------------------------------------------

export const DNSSEC_ALGORITHMS: Record<number, string> = {
  5: "RSASHA1",
  7: "RSASHA1-NSEC3-SHA1",
  8: "RSASHA256",
  10: "RSASHA512",
  13: "ECDSAP256SHA256",
  14: "ECDSAP384SHA384",
  15: "ED25519",
  16: "ED448",
};

export interface DnssecAlgorithm {
  number: number;
  name: string;
}

export function dnssecAlgorithmName(num: number): string {
  return DNSSEC_ALGORITHMS[num] ?? `ALG${num}`;
}

/**
 * Extracts the algorithm number from DNSKEY record data. Handles presentation format
 * ("257 3 13 base64...") and RFC 3597 generic format ("\# 68 0101030d...").
 */
export function parseDnskeyAlgorithm(data: string): number | null {
  const text = data.trim();
  const generic = /^\\#\s+(\d+)\s*([0-9a-fA-F\s]*)$/.exec(text);
  if (generic) {
    const hex = generic[2].replace(/\s+/g, "");
    if (hex.length < 8 || hex.length % 2 !== 0) return null;
    return Number.parseInt(hex.slice(6, 8), 16);
  }
  const m = /^(\d+)\s+(\d+)\s+(\d+)\s+\S/.exec(text);
  if (!m) return null;
  const alg = Number(m[3]);
  return Number.isInteger(alg) && alg >= 0 && alg <= 255 ? alg : null;
}

export interface DnssecProbeResult {
  /** "signed": a DNSKEY RRset exists at the zone apex. "unsigned": the zone has none. */
  status: "signed" | "unsigned" | "inconclusive";
  /** Zone apex that was examined (the zone containing the scanned hostname). */
  zone: string | null;
  /** The resolver set the AD bit, meaning it validated the chain of trust. Null when unsigned or unknown. */
  validated: boolean | null;
  algorithms: DnssecAlgorithm[];
  /** No DNSSEC algorithm in IANA's registry is post-quantum yet; always false today. */
  postQuantum: false;
  resolver: DohResolverId | null;
}

export const INCONCLUSIVE_DNSSEC: DnssecProbeResult = {
  status: "inconclusive",
  zone: null,
  validated: null,
  algorithms: [],
  postQuantum: false,
  resolver: null,
};

/**
 * Finds the zone that contains `hostname` and reports whether it is DNSSEC-signed. A DNSKEY query
 * for a name that is not a zone apex answers NODATA with the owning zone's SOA in the authority
 * section, which gives the apex without a public-suffix list. When a resolver omits the SOA, the
 * walk climbs one label at a time (never querying the bare TLD).
 */
export async function probeDnssec(hostname: string, opts: DohOptions = {}): Promise<DnssecProbeResult> {
  let name = normalizeName(hostname);
  const visited = new Set<string>();

  for (let hop = 0; hop < MAX_ZONE_HOPS; hop++) {
    if (visited.has(name)) break;
    visited.add(name);

    const answer = await dohQuery(name, DNS_TYPE.DNSKEY, opts);
    if (!answer) return INCONCLUSIVE_DNSSEC;

    const dnskeys = answer.answers.filter((r) => r.type === DNS_TYPE.DNSKEY);
    if (dnskeys.length > 0) {
      const nums = new Set<number>();
      for (const rec of dnskeys) {
        const alg = parseDnskeyAlgorithm(rec.data);
        if (alg !== null) nums.add(alg);
      }
      return {
        status: "signed",
        zone: name,
        validated: answer.ad,
        algorithms: [...nums].sort((a, b) => a - b).map((n) => ({ number: n, name: dnssecAlgorithmName(n) })),
        postQuantum: false,
        resolver: answer.resolver,
      };
    }

    const soa = answer.authority.find((r) => r.type === DNS_TYPE.SOA && isSameOrParent(r.name, name));
    if (soa) {
      if (soa.name === name) {
        return { ...INCONCLUSIVE_DNSSEC, status: "unsigned", zone: name, resolver: answer.resolver };
      }
      name = soa.name;
      continue;
    }

    const labels = name.split(".");
    if (labels.length <= 2) {
      return { ...INCONCLUSIVE_DNSSEC, status: "unsigned", zone: name, resolver: answer.resolver };
    }
    name = labels.slice(1).join(".");
  }
  return INCONCLUSIVE_DNSSEC;
}

// ---------------------------------------------------------------------------------------------
// CAA
// ---------------------------------------------------------------------------------------------

export interface CaaRecord {
  flags: number;
  tag: string;
  value: string;
}

function unescapePresentation(value: string): string {
  return value.replace(/\\(\d{3}|.)/g, (_m, esc: string) =>
    esc.length === 3 ? String.fromCharCode(Number(esc)) : esc
  );
}

/**
 * Decodes CAA record data from a DoH JSON response. Resolvers return either presentation format
 * (`0 issue "letsencrypt.org"`) or RFC 3597 generic format (`\# 22 000569737375656c...`).
 */
export function parseCaaData(data: string): CaaRecord | null {
  const text = data.trim();
  const generic = /^\\#\s+(\d+)\s*([0-9a-fA-F\s]*)$/.exec(text);
  if (generic) {
    const declared = Number(generic[1]);
    const hex = generic[2].replace(/\s+/g, "");
    if (hex.length % 2 !== 0 || hex.length / 2 !== declared || declared < 2) return null;
    const bytes = Buffer.from(hex, "hex");
    const tagLen = bytes[1];
    if (tagLen === 0 || 2 + tagLen > bytes.length) return null;
    return {
      flags: bytes[0],
      tag: bytes.subarray(2, 2 + tagLen).toString("ascii").toLowerCase(),
      value: bytes.subarray(2 + tagLen).toString("utf8"),
    };
  }
  const m = /^(\d+)\s+([A-Za-z0-9]+)\s+(.*)$/s.exec(text);
  if (!m) return null;
  const flags = Number(m[1]);
  if (!Number.isInteger(flags) || flags < 0 || flags > 255) return null;
  let value = m[3].trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    value = unescapePresentation(value.slice(1, -1));
  }
  return { flags, tag: m[2].toLowerCase(), value };
}

/** The issuer domain of an issue/issuewild value ("letsencrypt.org; accounturi=..." -> "letsencrypt.org"). */
export function caaIssuerDomain(value: string): string {
  return (value.split(";")[0] ?? "").trim().toLowerCase();
}

export interface CaaProbeResult {
  /**
   * "present": a CAA RRset governs the name. "none": no CAA anywhere up the tree, so any CA may
   * issue. "inconclusive": a resolver failure prevented a definitive answer.
   */
  status: "present" | "none" | "inconclusive";
  /** The name whose CAA RRset applies (RFC 8659 tree climbing). */
  foundAt: string | null;
  /** CAs allowed by `issue` records (domains). */
  issuers: string[];
  /** CAs allowed by `issuewild` records. Null when no issuewild record exists (issue applies to wildcards). */
  wildcardIssuers: string[] | null;
  /** An `issue ";"` record forbids all issuance. */
  issuanceForbidden: boolean;
  iodef: string[];
  records: CaaRecord[];
  resolver: DohResolverId | null;
}

export const INCONCLUSIVE_CAA: CaaProbeResult = {
  status: "inconclusive",
  foundAt: null,
  issuers: [],
  wildcardIssuers: null,
  issuanceForbidden: false,
  iodef: [],
  records: [],
  resolver: null,
};

function summarizeCaa(records: CaaRecord[], foundAt: string, resolver: DohResolverId): CaaProbeResult {
  const issueValues = records.filter((r) => r.tag === "issue").map((r) => caaIssuerDomain(r.value));
  const wildValues = records.filter((r) => r.tag === "issuewild").map((r) => caaIssuerDomain(r.value));
  const hasIssue = records.some((r) => r.tag === "issue");
  const hasWild = records.some((r) => r.tag === "issuewild");
  const unique = (values: string[]) => [...new Set(values.filter((v) => v.length > 0))];
  const issuers = unique(issueValues);
  const wildcardIssuers = hasWild ? unique(wildValues) : null;
  return {
    status: "present",
    foundAt,
    issuers,
    wildcardIssuers,
    issuanceForbidden: hasIssue && issuers.length === 0 && (!hasWild || (wildcardIssuers?.length ?? 0) === 0),
    iodef: records.filter((r) => r.tag === "iodef").map((r) => r.value),
    records,
    resolver,
  };
}

/**
 * RFC 8659 CAA lookup: the relevant RRset is the one at the closest ancestor (including the name
 * itself) that has any CAA record. All ancestors are queried in parallel and evaluated in order.
 */
export async function probeCaa(hostname: string, opts: DohOptions = {}): Promise<CaaProbeResult> {
  const names = ancestorNames(hostname);
  const answers = await Promise.all(names.map((n) => dohQuery(n, DNS_TYPE.CAA, opts)));

  for (let i = 0; i < names.length; i++) {
    const answer = answers[i];
    if (!answer) return INCONCLUSIVE_CAA;
    const records: CaaRecord[] = [];
    for (const rec of answer.answers) {
      if (rec.type !== DNS_TYPE.CAA) continue;
      const parsed = parseCaaData(rec.data);
      if (parsed) records.push(parsed);
    }
    if (records.length > 0) return summarizeCaa(records, names[i], answer.resolver);
  }
  return {
    ...INCONCLUSIVE_CAA,
    status: "none",
    resolver: answers.find((a) => a !== null)?.resolver ?? null,
  };
}
