import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runPublicScan, ScanDomainError } from "@/lib/scan-service";
import { normalizeDomain } from "@/lib/tls-probe";
import { SITE_URL } from "@/lib/site-content";
import type { SiteScoreReport } from "@/lib/scoring";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

export const metadata: Metadata = { robots: { index: false, follow: true } };

const GRADE_BG: Record<SiteScoreReport["grade"], string> = {
  "A+": "#0a7f53",
  A: "#14915f",
  "A-": "#3d9a4a",
  "B+": "#7a9a1f",
  B: "#a08a12",
  C: "#c26a12",
  D: "#c2410c",
  F: "#b42318",
};

function clean(raw: string): string | null {
  try {
    return normalizeDomain(decodeURIComponent(raw || "").trim());
  } catch {
    return null;
  }
}

// Compact report card for <iframe> embeds on blogs, docs and status pages.
// Frameable from any origin (see next.config.ts); everything else on the site denies framing.
export default async function EmbedPage({ params }: { params: Promise<{ domain: string }> }) {
  const { domain: raw } = await params;
  const domain = clean(raw);
  if (!domain) notFound();
  const reportUrl = `${SITE_URL}/${encodeURIComponent(domain)}`;

  let report: SiteScoreReport | null = null;
  let error = "";
  try {
    report = (await runPublicScan(domain)).report;
  } catch (err) {
    error = err instanceof ScanDomainError ? err.message : "The scan could not finish.";
  }

  return (
    <a
      href={reportUrl}
      target="_blank"
      rel="noopener"
      className="group block h-screen w-full overflow-hidden rounded-xl border border-[#e5e5e5] bg-white p-4 text-[#171717] no-underline transition hover:border-[#a3a3a3] focus-visible:outline-2 focus-visible:outline-[#0a7f53]"
    >
      {report ? (
        <div className="flex h-full flex-col justify-between gap-3">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-2xl font-semibold text-white"
              style={{ background: GRADE_BG[report.grade] }}
            >
              {report.grade}
            </div>
            <div className="min-w-0">
              <p className="truncate font-mono text-[15px] font-medium">{report.domain}</p>
              <p className="text-[13px] text-[#4d4d4d]">
                Post-quantum score <span className="font-semibold text-[#171717]">{report.overallScore}</span>/100
              </p>
              <p className="truncate text-[12px] text-[#666666]">{report.verdict}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-md bg-[#f5f5f5] px-2.5 py-1.5">
              <span className="text-[#666666]">Traffic </span>
              <span className="font-medium">
                {report.traffic.score}/{report.traffic.maxScore}
              </span>
            </div>
            <div className="rounded-md bg-[#f5f5f5] px-2.5 py-1.5">
              <span className="text-[#666666]">Certificates </span>
              <span className="font-medium">
                {report.certificates.score}/{report.certificates.maxScore}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[#666666] group-hover:text-[#171717]">
            {`Checked ${new Date(report.scannedAt).toISOString().slice(0, 10)} by Post-Quantum Ready. Check yours at postquantumready.dev`}
          </p>
        </div>
      ) : (
        <div className="flex h-full flex-col justify-center gap-1">
          <p className="font-mono text-[15px] font-medium">{domain}</p>
          <p className="text-[13px] text-[#4d4d4d]">{error}</p>
          <p className="text-[12px] text-[#666666] group-hover:text-[#171717]">Open the full report on postquantumready.dev</p>
        </div>
      )}
    </a>
  );
}
