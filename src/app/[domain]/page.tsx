import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Scanner } from "@/components/scanner";
import { normalizeDomain } from "@/lib/tls-probe";
import { getCachedReport } from "@/lib/scan-cache";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

interface DomainPageProps {
  params: Promise<{ domain: string }>;
}

const STATIC_ASSET_EXT_RE =
  /\.(?:txt|md|ico|xml|png|jpe?g|gif|webp|svg|json|js|mjs|cjs|css|map|webmanifest|html?|php|env|woff2?|ttf|otf)$/i;

function parseCleanDomain(rawParam: string): string | null {
  const decoded = decodeURIComponent(rawParam || "").trim();
  if (!decoded || !decoded.includes(".") || STATIC_ASSET_EXT_RE.test(decoded)) return null;
  try {
    return normalizeDomain(decoded);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: DomainPageProps): Promise<Metadata> {
  const { domain: rawParam } = await params;
  const clean = parseCleanDomain(rawParam);
  if (!clean) return {};

  const cached = await getCachedReport(clean);
  const title = cached
    ? `${clean}: ${cached.overallScore}/100 (${cached.grade}) - Post-Quantum Ready`
    : `${clean} - Post-Quantum Ready`;
  const description = cached
    ? `${cached.verdict}. Traffic ${cached.traffic.score}/60, Certificates ${cached.certificates.score}/40.`
    : `Live post-quantum TLS key exchange (ML-KEM) and certificate readiness score for ${clean}.`;
  const ogImageUrl = `/og/${encodeURIComponent(clean)}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/${encodeURIComponent(clean)}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

const DESKTOP_AUTOFOCUS_SCRIPT = `(function(){try{if(window.matchMedia&&window.matchMedia('(hover: hover) and (pointer: fine)').matches){var el=document.getElementById('domain-input');var active=document.activeElement;if(el&&(!active||active===document.body||active===document.documentElement)){el.focus({preventScroll:true});if(el.value)el.setSelectionRange(el.value.length,el.value.length);}}}catch(e){}})();`;

export default async function DomainPage({ params }: DomainPageProps) {
  const { domain: rawParam } = await params;
  const clean = parseCleanDomain(rawParam);
  if (!clean) {
    notFound();
  }

  const cached = await getCachedReport(clean);

  return (
    <main>
      <Scanner initialDomain={clean} initialReport={cached} />
      <script dangerouslySetInnerHTML={{ __html: DESKTOP_AUTOFOCUS_SCRIPT }} />
    </main>
  );
}
