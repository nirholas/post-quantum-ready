import dataset from "@/data/pq-research.json";
import { REPO_URL, SITE_URL } from "@/lib/site-content";

export interface ResearchSource {
  title: string;
  url: string;
  published?: string;
  verified: boolean;
}

export type ResearchCategory =
  | "advisory"
  | "browser"
  | "ca"
  | "deadline"
  | "policy"
  | "research"
  | "standard"
  | "vendor";

export interface ResearchEvent {
  id: string;
  date: string;
  approximate: boolean;
  actor: string;
  category: ResearchCategory;
  jurisdiction: string;
  title: string;
  summary: string;
  action: string;
  sources: ResearchSource[];
}

export interface ResearchStandard {
  id: string;
  name: string;
  body: string;
  published: string;
  summary: string;
  url: string;
}

export interface ResearchFaq {
  q: string;
  a: string;
}

export interface ResearchDataset {
  updated: string;
  events: ResearchEvent[];
  standards: ResearchStandard[];
  faq: ResearchFaq[];
}

export const RESEARCH = dataset as ResearchDataset;
export const RESEARCH_CATEGORIES: ResearchCategory[] = [
  "deadline",
  "browser",
  "ca",
  "standard",
  "advisory",
  "policy",
  "vendor",
  "research",
];
export const RESEARCH_DATA_URL = `${REPO_URL}/blob/main/src/data/pq-research.json`;

export const CATEGORY_LABELS: Record<ResearchCategory, string> = {
  advisory: "Government advisory",
  browser: "Browser",
  ca: "Certificate authority",
  deadline: "Deadline",
  policy: "Policy",
  research: "Research",
  standard: "Standard",
  vendor: "Vendor",
};

const DAY_MS = 86_400_000;

function dayStart(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Dates are YYYY-MM-DD, or a coarser YYYY-MM / YYYY / YYYY-Qn when approximate. */
export function eventTime(event: Pick<ResearchEvent, "date">): number {
  const quarter = /^(\d{4})-Q([1-4])$/.exec(event.date);
  if (quarter) return Date.UTC(Number(quarter[1]), (Number(quarter[2]) - 1) * 3, 1);
  const [y, m = "01", d = "01"] = event.date.split("-");
  return Date.UTC(Number(y), Number(m) - 1, Number(d));
}

export function daysUntil(event: Pick<ResearchEvent, "date">, now: Date = new Date()): number {
  return Math.round((eventTime(event) - dayStart(now)) / DAY_MS);
}

export interface ResearchQuery {
  scope?: "upcoming" | "past" | "all";
  category?: string;
  jurisdiction?: string;
  query?: string;
  limit?: number;
  now?: Date;
}

export function queryEvents(options: ResearchQuery = {}): ResearchEvent[] {
  const { scope = "all", category, jurisdiction, query, limit, now = new Date() } = options;
  const today = dayStart(now);
  const needle = query?.trim().toLowerCase();
  const filtered = RESEARCH.events.filter((event) => {
    const t = eventTime(event);
    if (scope === "upcoming" && t < today) return false;
    if (scope === "past" && t >= today) return false;
    if (category && event.category !== category) return false;
    if (jurisdiction && event.jurisdiction.toLowerCase() !== jurisdiction.toLowerCase()) return false;
    if (needle) {
      const hay = `${event.title} ${event.summary} ${event.action} ${event.actor}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  // Upcoming reads soonest first; history reads newest first.
  filtered.sort((a, b) =>
    scope === "upcoming" ? eventTime(a) - eventTime(b) : eventTime(b) - eventTime(a)
  );
  return typeof limit === "number" ? filtered.slice(0, Math.max(0, limit)) : filtered;
}

export function formatEventDate(event: ResearchEvent): string {
  return event.approximate ? `${event.date} (approx.)` : event.date;
}

export function researchMarkdown(now: Date = new Date()): string {
  const upcoming = queryEvents({ scope: "upcoming", now });
  const past = queryEvents({ scope: "past", now });
  const line = (e: ResearchEvent) => {
    const days = daysUntil(e, now);
    const when = days >= 0 ? ` (in ${days} days)` : "";
    const src = e.sources.map((s) => `[${s.title}](${s.url})${s.verified ? "" : " (unverified)"}`).join(", ");
    return `- **${formatEventDate(e)}${when}** ${e.actor} [${e.jurisdiction}, ${CATEGORY_LABELS[e.category]}]: ${e.title}. ${e.summary} Action: ${e.action} Sources: ${src}`;
  };
  return `# Post-quantum deadlines and research

Every dated post-quantum milestone that affects public websites: browser and CA root program cutoffs, certificate lifetime limits, government migration deadlines, standards, and vendor defaults. Dataset updated ${RESEARCH.updated}.

- Canonical URL: ${SITE_URL}/research
- JSON API: ${SITE_URL}/api/v1/research (filters: scope=upcoming|past|all, category, jurisdiction, q, limit)
- MCP tool: \`get_pq_deadlines\` on ${SITE_URL}/mcp
- Raw dataset (MIT, corrections welcome): ${RESEARCH_DATA_URL}

## Upcoming deadlines

${upcoming.map(line).join("\n")}

## History

${past.map(line).join("\n")}

## Standards

${RESEARCH.standards.map((s) => `- [${s.name}](${s.url}) (${s.body}, ${s.published}): ${s.summary}`).join("\n")}

## FAQ

${RESEARCH.faq.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}
`;
}
