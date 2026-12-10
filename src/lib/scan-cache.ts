import type { SiteScoreReport } from "@/lib/scoring";

export const CACHE_TTL_SECONDS = 300; // 5 minutes per instance to avoid hammering target origins
const CACHE_MAX_ENTRIES = 2000;

interface CacheEntry {
  report: SiteScoreReport;
  expiresAtMs: number;
}

// Insertion-ordered Map used as an LRU: a hit is re-inserted at the tail and the head is evicted
// once the cap is reached. Each Cloud Run instance keeps its own copy; the Cloudflare edge in front
// adds a shared cache on top for GET endpoints.
const entries = new Map<string, CacheEntry>();

export async function getCachedReport(domain: string): Promise<SiteScoreReport | null> {
  const entry = entries.get(domain);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    entries.delete(domain);
    return null;
  }
  entries.delete(domain);
  entries.set(domain, entry);
  return entry.report;
}

export async function setCachedReport(domain: string, report: SiteScoreReport): Promise<void> {
  entries.delete(domain);
  entries.set(domain, { report, expiresAtMs: Date.now() + CACHE_TTL_SECONDS * 1000 });
  while (entries.size > CACHE_MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

export function cachedDomains(limit = 50): string[] {
  const now = Date.now();
  const out: string[] = [];
  for (const [domain, entry] of [...entries].reverse()) {
    if (entry.expiresAtMs > now) out.push(domain);
    if (out.length >= limit) break;
  }
  return out;
}
