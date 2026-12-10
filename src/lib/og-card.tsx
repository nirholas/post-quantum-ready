import { ImageResponse } from "next/og";
import {
  formatChromeP256Countdown,
  type PillarStatus,
  type SiteScoreReport,
} from "@/lib/scoring";

export const OG_SIZE = { width: 1200, height: 630 };

type OgFontList = NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"];

let fontsPromise: Promise<OgFontList> | null = null;

async function loadGoogleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  try {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&display=swap`;
    const cssRes = await fetch(cssUrl, {
      headers: {
        // Older UA instructs Google Fonts to return TrueType (.ttf) instead of WOFF2
        "User-Agent":
          "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1",
      },
    });
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"]?(?:truetype|opentype)['"]?\)/);
    if (!match?.[1]) return null;
    const fontRes = await fetch(match[1]);
    if (!fontRes.ok) return null;
    return await fontRes.arrayBuffer();
  } catch {
    return null;
  }
}

async function loadOgFonts(): Promise<OgFontList> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const [geistRegular, geistSemiBold, geistMonoRegular, geistMonoMedium] = await Promise.all([
        loadGoogleFont("Geist", 400),
        loadGoogleFont("Geist", 600),
        loadGoogleFont("Geist Mono", 400),
        loadGoogleFont("Geist Mono", 500),
      ]);

      const fonts: NonNullable<OgFontList> = [];
      if (geistRegular) {
        fonts.push({ name: "Geist", data: geistRegular, weight: 400, style: "normal" });
      }
      if (geistSemiBold) {
        fonts.push({ name: "Geist", data: geistSemiBold, weight: 600, style: "normal" });
      }
      if (geistMonoRegular) {
        fonts.push({ name: "Geist Mono", data: geistMonoRegular, weight: 400, style: "normal" });
      }
      if (geistMonoMedium) {
        fonts.push({ name: "Geist Mono", data: geistMonoMedium, weight: 500, style: "normal" });
      }
      return fonts;
    })();
  }
  return fontsPromise;
}

function gradeHex(grade: SiteScoreReport["grade"]): string {
  if (grade.startsWith("A")) return "#0a7f53";
  if (grade === "C") return "#b45309";
  if (grade === "D" || grade === "F") return "#cb2431";
  return "#171717";
}

function barHex(status: PillarStatus): string {
  if (status === "post-quantum") return "#0a7f53";
  if (status === "weak") return "#cb2431";
  if (status === "interim") return "#171717";
  return "#b45309";
}

interface OgCardData {
  domain: string;
  providerName?: string | null;
  verdict: string;
  subtitle: string;
  score: number;
  grade: SiteScoreReport["grade"];
  trafficScore: number;
  trafficStatus: PillarStatus;
  trafficDetails: string[];
  certScore: number;
  certStatus: PillarStatus;
  certDetails: string[];
}

async function renderCard(
  data: OgCardData,
  headers?: Record<string, string>
): Promise<ImageResponse> {
  const fonts = await loadOgFonts();
  const scoreColor = gradeHex(data.grade);
  const trafficBarColor = barHex(data.trafficStatus);
  const certBarColor = barHex(data.certStatus);
  const trafficPct = Math.max(0, Math.min(100, Math.round((data.trafficScore / 60) * 100)));
  const certPct = Math.max(0, Math.min(100, Math.round((data.certScore / 40) * 100)));
  const verdictSize =
    data.verdict.length > 44 ? "34px" : data.verdict.length > 34 ? "38px" : "46px";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#ffffff",
          color: "#171717",
          padding: "56px 72px",
          fontFamily: "Geist, sans-serif",
        }}
      >
        {/* Top Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: "26px",
            borderBottom: "1px solid #eaeaea",
          }}
        >
          <div
            style={{
              fontSize: "26px",
              fontWeight: 600,
              letterSpacing: "-0.03em",
              color: "#171717",
            }}
          >
            Post-Quantum Ready
          </div>
          <div
            style={{
              fontFamily: "Geist Mono, monospace",
              fontSize: "18px",
              fontWeight: 400,
              letterSpacing: "-0.01em",
              color: "#666666",
            }}
          >
            post-quantum-ready.nirholas.workers.dev
          </div>
        </div>

        {/* Main Score Report */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: "36px",
            }}
          >
            {/* Left: Domain & Verdict */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                maxWidth: "660px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  fontFamily: "Geist Mono, monospace",
                  fontSize: "22px",
                  fontWeight: 500,
                  color: "#666666",
                }}
              >
                <span>{data.domain}</span>
                {data.providerName ? (
                  <span style={{ color: "#a3a3a3", fontWeight: 400 }}>
                    {`· ${data.providerName}`}
                  </span>
                ) : null}
              </div>
              <div
                style={{
                  marginTop: "10px",
                  fontSize: verdictSize,
                  fontWeight: 600,
                  letterSpacing: "-0.035em",
                  lineHeight: 1.1,
                  color: "#171717",
                }}
              >
                {data.verdict}
              </div>
              <div
                style={{
                  marginTop: "14px",
                  fontSize: "20px",
                  fontWeight: 400,
                  lineHeight: 1.48,
                  color: "#666666",
                }}
              >
                {data.subtitle}
              </div>
            </div>

            {/* Right: Score / 100 Grade */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: "10px",
                paddingTop: "14px",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: "92px",
                  fontWeight: 600,
                  letterSpacing: "-0.05em",
                  lineHeight: 0.82,
                  color: scoreColor,
                }}
              >
                {String(data.score)}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: "28px",
                  fontWeight: 400,
                  lineHeight: 1,
                  color: "#888888",
                }}
              >
                / 100
              </div>
              <div
                style={{
                  display: "flex",
                  marginLeft: "8px",
                  fontSize: "42px",
                  fontWeight: 600,
                  letterSpacing: "-0.03em",
                  lineHeight: 0.92,
                  color: scoreColor,
                }}
              >
                {data.grade}
              </div>
            </div>
          </div>

          {/* Shared-scale Square Score Bars */}
          <div
            style={{
              display: "flex",
              gap: "48px",
              marginTop: "48px",
              paddingTop: "32px",
              borderTop: "1px solid #eaeaea",
            }}
          >
            {/* Traffic Encryption */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: "20px",
                    fontWeight: 600,
                    letterSpacing: "-0.015em",
                    color: "#171717",
                  }}
                >
                  Traffic encryption
                </div>
                <div
                  style={{
                    display: "flex",
                    fontFamily: "Geist Mono, monospace",
                    fontSize: "18px",
                    fontWeight: 500,
                    color: "#666666",
                  }}
                >
                  {`${data.trafficScore} / 60`}
                </div>
              </div>
              <div
                style={{
                  marginTop: "14px",
                  width: "100%",
                  height: "10px",
                  backgroundColor: "#f0f0f0",
                  display: "flex",
                }}
              >
                <div
                  style={{
                    width: `${trafficPct}%`,
                    height: "100%",
                    backgroundColor: trafficBarColor,
                  }}
                />
              </div>
              <div
                style={{
                  marginTop: "14px",
                  display: "flex",
                  gap: "12px",
                  fontFamily: "Geist Mono, monospace",
                  fontSize: "15px",
                  color: "#666666",
                }}
              >
                {data.trafficDetails.map((item, i) => (
                  <div key={i} style={{ display: "flex", gap: "12px" }}>
                    {i > 0 ? <span style={{ color: "#a3a3a3" }}>·</span> : null}
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Certificates */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    fontSize: "20px",
                    fontWeight: 600,
                    letterSpacing: "-0.015em",
                    color: "#171717",
                  }}
                >
                  Certificates
                </div>
                <div
                  style={{
                    display: "flex",
                    fontFamily: "Geist Mono, monospace",
                    fontSize: "18px",
                    fontWeight: 500,
                    color: "#666666",
                  }}
                >
                  {`${data.certScore} / 40`}
                </div>
              </div>
              <div
                style={{
                  marginTop: "14px",
                  width: "100%",
                  height: "10px",
                  backgroundColor: "#f0f0f0",
                  display: "flex",
                }}
              >
                <div
                  style={{
                    width: `${certPct}%`,
                    height: "100%",
                    backgroundColor: certBarColor,
                  }}
                />
              </div>
              <div
                style={{
                  marginTop: "14px",
                  display: "flex",
                  gap: "12px",
                  fontFamily: "Geist Mono, monospace",
                  fontSize: "15px",
                  color: "#666666",
                }}
              >
                {data.certDetails.map((item, i) => (
                  <div key={i} style={{ display: "flex", gap: "12px" }}>
                    {i > 0 ? <span style={{ color: "#a3a3a3" }}>·</span> : null}
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: fonts && fonts.length > 0 ? fonts : undefined,
      headers,
    }
  );
}

export async function renderSampleOgImage(): Promise<ImageResponse> {
  return renderCard({
    domain: "secure.com",
    verdict: "Post-quantum protected",
    subtitle:
      "Hybrid ML-KEM key exchange and a full post-quantum certificate chain verified on the wire.",
    score: 100,
    grade: "A+",
    trafficScore: 60,
    trafficStatus: "post-quantum",
    trafficDetails: ["X25519MLKEM768", "TLSv1.3", "Min TLSv1.2"],
    certScore: 40,
    certStatus: "post-quantum",
    certDetails: ["ML-DSA-65", "Full PQ chain", "47d lifetime"],
  });
}

function articleFor(label: string): string {
  return /^(RSA|ECDSA|Ed|ML-|SLH-|X|A|E|I|O|U)/i.test(label) ? "an" : "a";
}

function buildReportSubtitle(report: SiteScoreReport): string {
  const group = report.raw.keyExchangeGroup || report.traffic.label;
  const leaf = report.chain[0];
  const p256Dep = report.chromeP256CaDeprecation;

  if (p256Dep?.affected) {
    const countdown = formatChromeP256Countdown(p256Dep.daysUntilCutoff);
    const trustClause = !p256Dep.cutoffPassed
      ? `chains to a P-256 CA Chrome & Apple stop trusting Mar 15, 2027 (${countdown}).`
      : `chains to a P-256 CA Chrome & Apple stopped trusting Mar 15, 2027.`;
    if (report.traffic.status === "post-quantum") {
      return `${group} active on ${report.raw.tlsVersion}, but ${trustClause}`;
    }
    return `Classical ${group} on ${report.raw.tlsVersion} without ML-KEM, and ${trustClause}`;
  }

  const certDesc = leaf
    ? `${articleFor(leaf.crypto.publicKeyLabel)} ${leaf.crypto.publicKeyLabel} certificate (${leaf.lifetimeDays}d)`
    : `${articleFor(report.certificates.label)} ${report.certificates.label.toLowerCase()} certificate`;

  if (report.traffic.status === "post-quantum") {
    return `${group} hybrid key exchange active on ${report.raw.tlsVersion}, with ${certDesc}.`;
  }
  if (report.raw.tlsVersion === "TLSv1.3") {
    return `Classical ${group} key exchange on TLSv1.3 without ML-KEM, and ${certDesc}.`;
  }
  return `Negotiated ${report.raw.tlsVersion} without ML-KEM key exchange, with ${certDesc}.`;
}

export async function renderReportOgImage(
  report: SiteScoreReport,
  headers?: Record<string, string>
): Promise<ImageResponse> {
  const leaf = report.chain[0];
  const kxName = report.raw.keyExchangeGroup || (report.raw.forwardSecrecy ? "ECDHE" : "No PFS");
  const minLabel =
    report.raw.minTlsVersion === "inconclusive"
      ? "Min TLS ?"
      : `Min ${report.raw.minTlsVersion}`;

  const certDetails: string[] = [];
  if (report.chromeP256CaDeprecation?.affected) {
    const days = report.chromeP256CaDeprecation.daysUntilCutoff;
    certDetails.push("ECDSA P-256 CA");
    certDetails.push(
      days > 0
        ? `Chrome & Apple distrust in ${days}d`
        : days === 0
          ? "Chrome & Apple distrust today"
          : "Untrusted in Chrome & Apple"
    );
  } else if (leaf) {
    certDetails.push(leaf.crypto.publicKeyLabel);
    certDetails.push(report.raw.authorized ? `${leaf.lifetimeDays}d lifetime` : "Untrusted chain");
  } else {
    certDetails.push(report.certificates.label);
  }

  return renderCard(
    {
      domain: report.domain,
      providerName: report.provider?.name ?? null,
      verdict: report.verdict,
      subtitle: buildReportSubtitle(report),
      score: report.overallScore,
      grade: report.grade,
      trafficScore: report.traffic.score,
      trafficStatus: report.traffic.status,
      trafficDetails: [kxName, report.raw.tlsVersion, minLabel],
      certScore: report.certificates.score,
      certStatus: report.certificates.status,
      certDetails,
    },
    headers
  );
}

export async function renderFallbackOgImage(
  domain?: string,
  headers?: Record<string, string>
): Promise<ImageResponse> {
  const fonts = await loadOgFonts();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#ffffff",
          color: "#171717",
          padding: "56px 72px",
          fontFamily: "Geist, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: "26px",
            borderBottom: "1px solid #eaeaea",
          }}
        >
          <div style={{ fontSize: "26px", fontWeight: 600, letterSpacing: "-0.03em" }}>
            Post-Quantum Ready
          </div>
          <div
            style={{
              fontFamily: "Geist Mono, monospace",
              fontSize: "18px",
              color: "#666666",
            }}
          >
            post-quantum-ready.nirholas.workers.dev
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "center",
          }}
        >
          {domain ? (
            <div
              style={{
                fontFamily: "Geist Mono, monospace",
                fontSize: "24px",
                fontWeight: 500,
                color: "#666666",
              }}
            >
              {domain}
            </div>
          ) : null}
          <div
            style={{
              marginTop: domain ? "12px" : "0px",
              fontSize: "52px",
              fontWeight: 600,
              letterSpacing: "-0.035em",
              lineHeight: 1.1,
              color: "#171717",
            }}
          >
            Live TLS 1.3 ML-KEM and X.509 certificate check
          </div>
          <div
            style={{
              marginTop: "18px",
              fontSize: "22px",
              lineHeight: 1.5,
              color: "#666666",
              maxWidth: "820px",
            }}
          >
            Inspect hybrid post-quantum key exchange (X25519MLKEM768) and certificate chain
            readiness on any public domain.
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: fonts && fonts.length > 0 ? fonts : undefined,
      headers,
    }
  );
}
