import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import {
  CATEGORY_LABELS,
  daysUntil,
  formatEventDate,
  queryEvents,
  RESEARCH,
  RESEARCH_DATA_URL,
  type ResearchEvent,
} from "@/lib/research";
import { SITE_URL } from "@/lib/site-content";

// Countdowns are relative to today, so re-render hourly rather than freezing at build time.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Post-Quantum Deadlines & Research Timeline - Post-Quantum Ready",
  description:
    "Every post-quantum deadline that affects websites in one sourced timeline: Chrome, Edge and Apple ECDSA P-256 CA distrust (2027-03-15), CA/B Forum 200/100/47-day certificate lifetimes, NSA CNSA 2.0, NIST IR 8547 2030/2035 deprecations, EU, UK, Canada and Australia roadmaps, FIPS 203/204/205.",
  alternates: { canonical: "/research" },
  openGraph: {
    title: "Post-quantum deadlines for websites, in one sourced timeline",
    description:
      "Browser and CA cutoffs, certificate lifetime limits, government migration dates and standards, with what to do about each.",
    url: `${SITE_URL}/research`,
  },
};

function urgencyClass(days: number): string {
  if (days <= 60) return "border-[#f5c2c0] bg-[#fff5f5] text-[#a1140c]";
  if (days <= 365) return "border-[#f3dfa2] bg-[#fffbeb] text-[#8a5a00]";
  return "border-[#eaeaea] bg-[#fafafa] text-[#333333]";
}

function EventItem({ event, now }: { event: ResearchEvent; now: Date }) {
  const days = daysUntil(event, now);
  return (
    <li id={event.id} className="scroll-mt-6 border-t border-[#eaeaea] py-4 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#666666]">
        <time dateTime={event.date} className="font-mono font-medium text-[#171717]">
          {formatEventDate(event)}
        </time>
        {days >= 0 && (
          <span className={`rounded-full border px-2 py-0.5 font-medium ${urgencyClass(days)}`}>
            {days === 0 ? "today" : `in ${days} days`}
          </span>
        )}
        <span>{event.actor}</span>
        <span aria-hidden="true">/</span>
        <span>{CATEGORY_LABELS[event.category]}</span>
        <span aria-hidden="true">/</span>
        <span>{event.jurisdiction}</span>
      </div>
      <h3 className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-[#171717]">
        <a href={`#${event.id}`} className="hover:underline focus-visible:underline">
          {event.title}
        </a>
      </h3>
      <p className="mt-1 text-[#555555]">{event.summary}</p>
      <p className="mt-1.5 text-[#171717]">
        <span className="font-medium">What to do: </span>
        {event.action}
      </p>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
        {event.sources.map((source) => (
          <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="text-[#666666] underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] focus-visible:text-[#171717]"
          >
            {source.title}
            {source.verified ? "" : " (unverified)"}
          </a>
        ))}
      </p>
    </li>
  );
}

export default function ResearchPage() {
  const now = new Date();
  const upcoming = queryEvents({ scope: "upcoming", now });
  const past = queryEvents({ scope: "past", now });
  const headline = upcoming.slice(0, 3);
  const pastByYear = new Map<string, ResearchEvent[]>();
  for (const event of past) {
    const year = event.date.slice(0, 4);
    pastByYear.set(year, [...(pastByYear.get(year) ?? []), event]);
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Dataset",
        "@id": `${SITE_URL}/research#dataset`,
        name: "Post-quantum deadlines and research timeline for public websites",
        description:
          "Dated, sourced milestones for post-quantum TLS and WebPKI migration: browser and CA root program cutoffs, certificate lifetime limits, government deadlines, standards and vendor defaults.",
        url: `${SITE_URL}/research`,
        dateModified: RESEARCH.updated,
        license: "https://opensource.org/licenses/MIT",
        isAccessibleForFree: true,
        keywords: ["post-quantum cryptography", "ML-KEM", "CNSA 2.0", "ECDSA P-256 CA distrust", "certificate lifetime"],
        distribution: [
          {
            "@type": "DataDownload",
            encodingFormat: "application/json",
            contentUrl: `${SITE_URL}/api/v1/research`,
          },
        ],
        creator: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/research#faq`,
        mainEntity: RESEARCH.faq.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <DocShell
      title="Post-quantum deadlines and research"
      subtitle={`Every dated milestone that changes what a public website must do: browser and CA cutoffs, certificate lifetimes, government deadlines and standards, each with a source and an action. ${upcoming.length} upcoming, ${past.length} on record, updated ${RESEARCH.updated}.`}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section aria-labelledby="next-heading">
        <h2 id="next-heading" className="sr-only">
          Next deadlines
        </h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {headline.map((event) => {
            const days = daysUntil(event, now);
            return (
              <li key={event.id}>
                <a
                  href={`#${event.id}`}
                  className={`block h-full rounded-lg border p-4 transition hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171717] active:scale-[0.99] ${urgencyClass(days)}`}
                >
                  <span className="block font-mono text-[28px] leading-none font-semibold tracking-[-0.03em]">
                    {days}
                    <span className="ml-1 text-[13px] font-medium">days</span>
                  </span>
                  <span className="mt-2 block text-[12px] font-medium">{formatEventDate(event)}</span>
                  <span className="mt-1 block text-[13px] leading-[1.4] text-[#171717]">{event.title}</span>
                </a>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 text-[#666666]">
          Check where a site stands against these dates with the{" "}
          <Link href="/" className="text-[#171717] underline underline-offset-2">
            live scanner
          </Link>
          . Agents can read this timeline from the <code className="font-mono text-[13px]">get_pq_deadlines</code>{" "}
          MCP tool or{" "}
          <a href="/api/v1/research?scope=upcoming" className="text-[#171717] underline underline-offset-2">
            /api/v1/research
          </a>
          ; the raw dataset is{" "}
          <a href={RESEARCH_DATA_URL} target="_blank" rel="noreferrer" className="text-[#171717] underline underline-offset-2">
            on GitHub
          </a>{" "}
          and corrections are welcome.
        </p>
      </section>

      <section aria-labelledby="upcoming-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="upcoming-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Upcoming
        </h2>
        <ol className="mt-2">
          {upcoming.map((event) => (
            <EventItem key={event.id} event={event} now={now} />
          ))}
        </ol>
      </section>

      <section aria-labelledby="history-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="history-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          History
        </h2>
        {[...pastByYear].map(([year, events]) => (
          <div key={year} className="mt-4">
            <h3 className="font-mono text-[13px] font-semibold text-[#666666]">{year}</h3>
            <ol>
              {events.map((event) => (
                <EventItem key={event.id} event={event} now={now} />
              ))}
            </ol>
          </div>
        ))}
      </section>

      <section aria-labelledby="standards-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="standards-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Standards
        </h2>
        <ul className="mt-2 divide-y divide-[#eaeaea]">
          {RESEARCH.standards.map((s) => (
            <li key={s.id} id={s.id} className="py-3">
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-[#171717] underline decoration-[#d4d4d4] underline-offset-2 hover:decoration-[#171717] focus-visible:decoration-[#171717]"
              >
                {s.name}
              </a>
              <span className="ml-2 text-[12px] text-[#666666]">
                {s.body}, {s.published}
              </span>
              <p className="mt-1 text-[#555555]">{s.summary}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="faq-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          FAQ
        </h2>
        <div className="mt-2 divide-y divide-[#eaeaea]">
          {RESEARCH.faq.map((f) => (
            <details key={f.q} className="group py-3">
              <summary className="cursor-pointer list-none font-medium text-[#171717] marker:hidden hover:text-[#444444] focus-visible:underline">
                <span className="mr-2 inline-block text-[#999999] transition group-open:rotate-90">&rsaquo;</span>
                {f.q}
              </summary>
              <p className="mt-2 pl-5 text-[#555555]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </DocShell>
  );
}
