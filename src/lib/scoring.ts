import type { CaaProbeResult, DnssecProbeResult } from "./dns-probe";
import type {
  CertChainItem,
  Cnsa2ProbeResult,
  FullTlsProbeResult,
  PqPreferenceResult,
  TriState,
} from "./tls-probe";
import type { ProviderInfo } from "@/components/provider-logo";

export type PillarStatus = "post-quantum" | "interim" | "classical" | "weak";

export interface PillarEvaluation {
  score: number;
  maxScore: number;
  status: PillarStatus;
  label: string;
  headline: string;
  summary: string;
  checks: {
    label: string;
    value: string;
    mono?: boolean;
    status: "pass" | "info" | "warn" | "fail";
  }[];
}

export const CHROME_P256_CA_CUTOFF_DATE = "2027-03-15";
export const APPLE_P256_SUBCA_CUTOFF_DATE = "2026-12-10";
export const APPLE_P256_CA_SIGNING_CUTOFF_DATE = "2027-01-15";
const CHROME_P256_CA_CUTOFF_UTC_MS = Date.UTC(2027, 2, 15);
const APPLE_P256_SUBCA_CUTOFF_UTC_MS = Date.UTC(2026, 11, 10);
const APPLE_P256_CA_SIGNING_CUTOFF_UTC_MS = Date.UTC(2027, 0, 15);
const MS_PER_DAY = 86_400_000;

export function getDaysUntilChromeP256Cutoff(now: Date = new Date()): number {
  const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((CHROME_P256_CA_CUTOFF_UTC_MS - todayUtcMs) / MS_PER_DAY);
}

export function formatChromeP256Countdown(daysUntil: number): string {
  if (daysUntil > 1) return `in ${daysUntil} days`;
  if (daysUntil === 1) return "tomorrow";
  if (daysUntil === 0) return "today";
  const daysPast = Math.abs(daysUntil);
  return daysPast === 1 ? "1 day ago" : `${daysPast} days ago`;
}

export interface ChromeP256CaDeprecation {
  affected: boolean;
  cutoffDate: string;
  daysUntilCutoff: number;
  cutoffPassed: boolean;
  caSubject: string;
  caRole: "intermediate" | "root";
  caFingerprints: string[];
}

/**
 * Wire-level and DNS-level findings that are reported next to the score but never change it:
 * the 100-point rubric covers only the key exchange, protocol and certificate chain.
 */
export interface ExtendedReport {
  pqPreference: PqPreferenceResult;
  cnsa2: Cnsa2ProbeResult;
  dnssec: DnssecProbeResult;
  caa: CaaProbeResult;
}

export interface SiteScoreReport {
  domain: string;
  resolvedIp: string;
  scannedAt: string;
  durationMs: number;
  provider: ProviderInfo | null;
  noActionNeeded: boolean;
  overallScore: number;
  grade: "A+" | "A" | "A-" | "B+" | "B" | "C" | "D" | "F";
  verdict: string;
  summary: string;
  traffic: PillarEvaluation;
  certificates: PillarEvaluation;
  chain: CertChainItem[];
  chromeP256CaDeprecation: ChromeP256CaDeprecation | null;
  recommendations: {
    priority: "now" | "next" | "good";
    title: string;
    detail: string;
  }[];
  extended: ExtendedReport;
  raw: {
    tlsVersion: string;
    minTlsVersion: "TLSv1.0" | "TLSv1.1" | "TLSv1.2" | "TLSv1.3" | "inconclusive";
    acceptsRsaKeyExchange: TriState;
    rsaKeyExchangeCipher: string | null;
    cipherSuite: string;
    keyExchangeGroup: string | null;
    keyExchangeHex: string | null;
    helloRetryRequest: boolean;
    forwardSecrecy: boolean;
    authorized: boolean;
    authorizationError: string | null;
    certificatesAvailable: boolean;
    serverHeader: string | null;
    probeMethod: string;
  };
}

type CertTier = "post-quantum" | "interim" | "rsa-2048" | "non-cnsa-ecc" | "weak";

const TIER_RANK: Record<CertTier, number> = {
  weak: 0,
  "non-cnsa-ecc": 1,
  "rsa-2048": 2,
  interim: 3,
  "post-quantum": 4,
};

function classifyCertKey(cert: CertChainItem): CertTier {
  const { publicKeyType, publicKeyBits, curve, isKeyPostQuantum, isSignatureWeak } = cert.crypto;

  if (isSignatureWeak) return "weak";
  if (isKeyPostQuantum) return "post-quantum";

  // CNSA 1.0 / NSA Dec 2026 interim list accepts P-384, P-521, and RSA-3072+.
  // Elliptic curves other than P-384/P-521 (P-256, secp256k1) and EdDSA (Ed25519, Ed448)
  // are excluded from that approved interim set.
  if (publicKeyType === "ECDSA") {
    if (curve === "P-384" || curve === "P-521") return "interim";
    if (curve === "P-256" || curve === "secp256k1") return "non-cnsa-ecc";
  }
  if (publicKeyType === "Ed25519" || publicKeyType === "Ed448") {
    return "non-cnsa-ecc";
  }

  if (publicKeyType === "RSA") {
    if ((publicKeyBits ?? 0) >= 3072) return "interim";
    if ((publicKeyBits ?? 0) >= 2048) return "rsa-2048";
    return "weak";
  }

  return "weak";
}

function isEcP256(cert: CertChainItem): boolean {
  return cert.crypto.publicKeyType === "ECDSA" && cert.crypto.curve === "P-256";
}

function weakestTier(tiers: CertTier[]): CertTier {
  return tiers.reduce((worst, current) => (TIER_RANK[current] < TIER_RANK[worst] ? current : worst));
}

type CheckStatus = PillarEvaluation["checks"][number]["status"];

function describeCaaIssuers(caa: CaaProbeResult): string {
  if (caa.issuanceForbidden) return "Issuance forbidden by policy (issue \";\")";
  const issuers = caa.issuers.length > 0 ? caa.issuers.join(", ") : "no issue record";
  const base = `Restricted to ${issuers}`;
  if (caa.wildcardIssuers === null) return base;
  const wildcard = caa.wildcardIssuers.length > 0 ? caa.wildcardIssuers.join(", ") : "none";
  return `${base} (wildcards: ${wildcard})`;
}

/** Zero-point checks for the TLS server-side probes (PQ preference, CNSA 2.0). Never "fail". */
function buildExtendedTrafficChecks(
  extended: ExtendedReport,
  serverSupportsPq: boolean
): PillarEvaluation["checks"] {
  const { pqPreference, cnsa2 } = extended;

  let prefValue: string;
  let prefStatus: CheckStatus;
  if (pqPreference.verdict === "prefers-pq") {
    prefValue = "Upgrades X25519-only clients to X25519MLKEM768 (HelloRetryRequest)";
    prefStatus = "pass";
  } else if (pqPreference.verdict === "accepts-classical") {
    if (serverSupportsPq) {
      prefValue = "Supports X25519MLKEM768 but accepts classical X25519 from clients that send no PQ share";
      prefStatus = "warn";
    } else {
      prefValue = "Not applicable (server does not negotiate ML-KEM)";
      prefStatus = "info";
    }
  } else {
    prefValue = "Inconclusive";
    prefStatus = "info";
  }

  let cnsaValue: string;
  let cnsaStatus: CheckStatus;
  if (cnsa2.state === "supported" && cnsa2.group) {
    cnsaValue = `${cnsa2.group.name} (${cnsa2.group.hex}) accepted`;
    cnsaStatus = "pass";
  } else if (cnsa2.state === "unsupported") {
    cnsaValue = "ML-KEM-1024 groups not offered (X25519MLKEM768 uses ML-KEM-768)";
    cnsaStatus = "info";
  } else {
    cnsaValue = "Inconclusive";
    cnsaStatus = "info";
  }

  return [
    { label: "Server PQ preference", value: prefValue, status: prefStatus },
    { label: "CNSA 2.0 (ML-KEM-1024)", value: cnsaValue, status: cnsaStatus },
  ];
}

/** Zero-point DNS hygiene checks shown under certificates (DNSSEC, CAA). Never "fail". */
function buildExtendedDnsChecks(extended: ExtendedReport): PillarEvaluation["checks"] {
  const { dnssec, caa } = extended;

  let dnssecValue: string;
  let dnssecStatus: CheckStatus;
  if (dnssec.status === "signed") {
    const algs = dnssec.algorithms.map((a) => a.name).join(", ") || "unknown algorithm";
    if (dnssec.validated) {
      dnssecValue = `Signed and validated (${algs}, classical)`;
      dnssecStatus = "pass";
    } else {
      dnssecValue = `Signed (${algs}, classical) but the resolver did not validate the chain`;
      dnssecStatus = "warn";
    }
  } else if (dnssec.status === "unsigned") {
    dnssecValue = "Not signed";
    dnssecStatus = "info";
  } else {
    dnssecValue = "Inconclusive";
    dnssecStatus = "info";
  }

  let caaValue: string;
  let caaStatus: CheckStatus;
  if (caa.status === "present") {
    caaValue = describeCaaIssuers(caa);
    caaStatus = "pass";
  } else if (caa.status === "none") {
    caaValue = "No CAA record (any CA may issue)";
    caaStatus = "warn";
  } else {
    caaValue = "Inconclusive";
    caaStatus = "info";
  }

  return [
    { label: "DNSSEC", value: dnssecValue, status: dnssecStatus },
    { label: "CAA", value: caaValue, status: caaStatus },
  ];
}

// Hostnames handed out under a platform's own domain. The platform issues the certificate and runs
// the DNS zone, so the owner of a site served there cannot change the CA, key type, CAA or DNSSEC.
interface SharedPlatform {
  suffix: string;
  platform: string;
  howTo: string;
}

const SHARED_PLATFORMS: SharedPlatform[] = [
  { suffix: "workers.dev", platform: "Cloudflare Workers", howTo: "Add a domain you own to Cloudflare and attach the Worker to it with a route on that zone. A route serves the zone's own edge certificate, whose CA you choose in SSL/TLS > Edge Certificates (Let's Encrypt issues from a P-384 intermediate). A Workers Custom Domain or the workers.dev name uses a certificate Cloudflare picks for you." },
  { suffix: "pages.dev", platform: "Cloudflare Pages", howTo: "Add a domain you own as a custom domain on the Pages project, with the zone on your Cloudflare account so you choose its edge certificate CA." },
  { suffix: "vercel.app", platform: "Vercel", howTo: "Add a domain you own under the project's Domains settings." },
  { suffix: "netlify.app", platform: "Netlify", howTo: "Add a domain you own under the site's Domain management settings." },
  { suffix: "github.io", platform: "GitHub Pages", howTo: "Set a custom domain in the repository's Pages settings, or serve the site through a CDN on a domain you own." },
  { suffix: "run.app", platform: "Google Cloud Run", howTo: "Put a domain you own in front of the service with a global external Application Load Balancer (where you choose the certificate) or a CDN." },
  { suffix: "web.app", platform: "Firebase Hosting", howTo: "Connect a domain you own in the Firebase Hosting console." },
  { suffix: "firebaseapp.com", platform: "Firebase Hosting", howTo: "Connect a domain you own in the Firebase Hosting console." },
  { suffix: "appspot.com", platform: "Google App Engine", howTo: "Map a domain you own to the app, or put a load balancer with your own certificate in front of it." },
  { suffix: "herokuapp.com", platform: "Heroku", howTo: "Add a domain you own to the app and serve it through a CDN or Heroku SSL with a certificate you choose." },
  { suffix: "azurewebsites.net", platform: "Azure App Service", howTo: "Add a custom domain to the app and bind a certificate you choose." },
  { suffix: "azurestaticapps.net", platform: "Azure Static Web Apps", howTo: "Add a custom domain to the static web app." },
  { suffix: "onrender.com", platform: "Render", howTo: "Add a domain you own under the service's Custom Domains settings." },
  { suffix: "fly.dev", platform: "Fly.io", howTo: "Add a domain you own with fly certs add, or serve the app through a CDN on your own domain." },
  { suffix: "up.railway.app", platform: "Railway", howTo: "Add a domain you own under the service's Networking settings." },
  { suffix: "deno.dev", platform: "Deno Deploy", howTo: "Add a domain you own to the project." },
  { suffix: "amplifyapp.com", platform: "AWS Amplify", howTo: "Add a domain you own under the app's Custom domains settings." },
  { suffix: "cloudfront.net", platform: "Amazon CloudFront", howTo: "Add a domain you own as an alternate domain name on the distribution with an ACM certificate (ECDSA P-384 is available)." },
  { suffix: "surge.sh", platform: "Surge", howTo: "Publish the project to a domain you own." },
];

/** The shared platform a hostname belongs to, or null for a domain the site owner controls. */
export function sharedPlatformHost(domain: string): SharedPlatform | null {
  const host = domain.trim().toLowerCase().replace(/\.$/, "");
  return SHARED_PLATFORMS.find((p) => host.endsWith(`.${p.suffix}`)) ?? null;
}

function buildSharedPlatformRecommendation(
  domain: string,
  platform: SharedPlatform,
  certIsStrong: boolean
): SiteScoreReport["recommendations"][number] {
  return {
    priority: certIsStrong ? "good" : "next",
    title: `Serve from your own domain: ${platform.suffix} is a shared ${platform.platform} hostname`,
    detail: `${domain} is a ${platform.platform} address. ${platform.platform} issues its certificate and runs the ${platform.suffix} DNS zone, so the CA, key type, CAA and DNSSEC on this name are the platform's choices, not yours, and the certificate findings above describe them. ${platform.howTo} On your own domain you choose a P-384 or RSA-3072 chain, publish CAA and sign the zone, and you can redirect this address to it. Point links, listings and canonical URLs at your domain.`,
  };
}

function buildExtendedRecommendations(
  extended: ExtendedReport,
  serverSupportsPq: boolean,
  ownsDnsZone: boolean
): SiteScoreReport["recommendations"] {
  const recs: SiteScoreReport["recommendations"] = [];
  const { pqPreference, cnsa2, dnssec, caa } = extended;

  if (serverSupportsPq && pqPreference.verdict === "accepts-classical") {
    recs.push({
      priority: "next",
      title: "Prefer X25519MLKEM768 on the server so classical-only clients are upgraded",
      detail:
        "This server supports X25519MLKEM768 but completed a handshake when a client listed it first yet sent only an X25519 key share, instead of sending a HelloRetryRequest. Clients that do not send a post-quantum share up front (many SDKs and older OpenSSL configurations) stay classical unless the server asks for it. Set the server's group preference to put X25519MLKEM768 first (for example the ssl_ecdh_curve directive in nginx or Groups in OpenSSL).",
    });
  }

  if (cnsa2.state === "unsupported") {
    recs.push({
      priority: "good",
      title: "Offer ML-KEM-1024 if you serve CNSA 2.0 customers",
      detail:
        "NSA's CNSA 2.0 advisory requires ML-KEM-1024 and sets a transition window from 2027 (new National Security System acquisitions must be compliant) to 2033 (exclusive use for web servers and cloud services). X25519MLKEM768 uses ML-KEM-768, which is below that level. If you sell to US national security systems or want the same margin, enable SecP384r1MLKEM1024 where your TLS stack supports it.",
    });
  }

  if (!ownsDnsZone) return recs;

  if (dnssec.status === "unsigned") {
    recs.push({
      priority: "good",
      title: "Sign your DNS zone with DNSSEC",
      detail:
        "DNSSEC authenticates DNS answers, which protects the lookup that precedes every TLS connection and certificate validation (including CAA checks). All DNSSEC algorithms in use today (RSA, ECDSA, EdDSA) are classical, and no standardized post-quantum DNSSEC algorithm exists yet, so treat this as DNS hygiene rather than a post-quantum fix.",
    });
  } else if (dnssec.status === "signed" && dnssec.validated === false) {
    recs.push({
      priority: "good",
      title: "Check the DS record for your signed DNS zone",
      detail: `${dnssec.zone ?? "The zone"} publishes DNSKEY records but the validating resolver did not mark the answer authenticated. Confirm the DS record at your registrar matches the zone's key-signing key.`,
    });
  }

  if (caa.status === "none") {
    recs.push({
      priority: "good",
      title: "Publish a CAA record to restrict which CAs can issue for your domain",
      detail:
        "No CAA record was found for this name or any parent, so any publicly trusted CA may issue certificates for it. A CAA record (RFC 8659) limits issuance to the CAs you use, which also makes a planned CA change for P-384 or post-quantum certificates an explicit, reviewable step.",
    });
  }

  return recs;
}

export function scoreProbeResult(
  probe: FullTlsProbeResult,
  now: Date = new Date()
): SiteScoreReport {
  const kx = probe.keyExchange;
  const certs = probe.certificates;
  const leaf = certs.chain[0];
  const intermediates = certs.chain.filter((c) => c.role === "intermediate");
  const terminatingRoot = certs.chain.find((c) => c.role === "root") ?? null;
  const caCertsInPath = [...intermediates, ...(terminatingRoot ? [terminatingRoot] : [])];
  const p256CaCerts = caCertsInPath.filter(isEcP256);
  const p256Ca = p256CaCerts[0] ?? null;
  const leafIssuer = certs.chain[1] ?? null;
  const leafValidFromMs = leaf ? Date.parse(leaf.validFrom) : Number.NaN;
  const appleP256LeafSigningViolation = Boolean(
    certs.available &&
      leaf &&
      leafIssuer &&
      isEcP256(leafIssuer) &&
      !Number.isNaN(leafValidFromMs) &&
      leafValidFromMs >= APPLE_P256_CA_SIGNING_CUTOFF_UTC_MS
  );
  const appleP256SubCaViolationCert = certs.available
    ? (caCertsInPath.find((c) => {
        if (!isEcP256(c)) return false;
        if (c.role === "root" && c.subject === c.issuer) return false;
        const ms = Date.parse(c.validFrom);
        return !Number.isNaN(ms) && ms >= APPLE_P256_SUBCA_CUTOFF_UTC_MS;
      }) ?? null)
    : null;
  const applePolicyViolationNote =
    appleP256LeafSigningViolation && leaf
      ? ` Additionally, this leaf certificate was issued on ${leaf.validFrom.slice(0, 10)} using an ECDSA P-256 CA key, violating Apple Root Program Policy v2.1 (effective January 15, 2027) and risking revocation before March 15.`
      : appleP256SubCaViolationCert
        ? ` Additionally, the ECDSA P-256 subordinate CA (${appleP256SubCaViolationCert.subject}) was signed on ${appleP256SubCaViolationCert.validFrom.slice(0, 10)}, violating Apple Root Program Policy v2.1 (effective December 10, 2026) and risking revocation before March 15.`
        : "";
  const daysUntilChromeP256Cutoff = getDaysUntilChromeP256Cutoff(now);
  const chromeP256CutoffPassed = daysUntilChromeP256Cutoff <= 0;
  const chromeP256Countdown = formatChromeP256Countdown(daysUntilChromeP256Cutoff);

  // --- PILLAR 1: TRAFFIC ENCRYPTION (60 pts) ---
  let kxScore = 0;
  let trafficStatus: PillarStatus = "weak";
  let trafficLabel = "Legacy";
  let trafficHeadline = "Classical key exchange";
  let trafficSummary = "";

  const group = kx.keyExchangeGroup;
  if (group?.category === "pq-hybrid" || group?.category === "pq-pure") {
    kxScore = 45;
    trafficStatus = "post-quantum";
    trafficLabel = "Post-quantum active";
    trafficHeadline =
      group.category === "pq-pure"
        ? `${group.name} post-quantum key exchange`
        : `${group.name} hybrid key exchange`;
    trafficSummary = `Browsers that support ${group.name} (current Chrome, Edge, Firefox, and Safari) get post-quantum key exchange here, which protects recorded traffic from known future decryption. Older clients still use classical key exchange.`;
  } else if (group?.category === "pq-legacy-draft") {
    kxScore = 30;
    trafficStatus = "interim";
    trafficLabel = "Legacy PQ draft";
    trafficHeadline = `${group.name} (pre-standard draft)`;
    trafficSummary =
      "Negotiates the pre-standard Kyber draft rather than standardized ML-KEM (X25519MLKEM768). Update your TLS stack to the final NIST standard.";
  } else if (group?.category === "classical-interim") {
    kxScore = 18;
    trafficStatus = "interim";
    trafficLabel = "Classical interim";
    trafficHeadline = `Classical ${group.name} key exchange`;
    trafficSummary = `Uses classical ${group.name} key exchange with no ML-KEM, so traffic recorded today could be decrypted later. Enabling X25519MLKEM768 is the highest-impact fix, and it is usually a setting at your CDN, load balancer, or TLS library.`;
  } else if (group?.category === "classical-256-ecc") {
    kxScore = 0;
    trafficStatus = "classical";
    trafficLabel = "Classical 256-bit ECC";
    trafficHeadline = `Classical ${group.name} key exchange`;
    trafficSummary = `Uses classical ${group.name} key exchange with no ML-KEM, so traffic recorded today could be decrypted later. Enabling X25519MLKEM768 is the highest-impact fix, and it is usually a setting at your CDN, load balancer, or TLS library.`;
  } else if (kx.forwardSecrecy) {
    kxScore = 0;
    trafficStatus = "classical";
    trafficLabel = "Classical key exchange";
    trafficHeadline = "Classical ephemeral key exchange";
    trafficSummary =
      "Provides classical forward secrecy, with no post-quantum key exchange negotiated.";
  } else {
    kxScore = 0;
    trafficStatus = "weak";
    trafficLabel = "No forward secrecy";
    trafficHeadline = "Legacy key exchange";
    trafficSummary =
      "Connection lacks forward secrecy and post-quantum key exchange. Upgrade to TLS 1.3 with ML-KEM hybrid key exchange.";
  }

  const extended: ExtendedReport = {
    pqPreference: probe.pqPreference,
    cnsa2: probe.cnsa2,
    dnssec: probe.dnssec,
    caa: probe.caa,
  };
  const serverSupportsPq = group?.category === "pq-hybrid" || group?.category === "pq-pure";

  const legacyTlsEnabled = probe.minTlsVersion === "TLSv1.0" || probe.minTlsVersion === "TLSv1.1";

  let protoScore = 0;
  if (kx.tlsVersion === "TLSv1.3") {
    protoScore = legacyTlsEnabled ? 5 : 15;
  } else if (kx.tlsVersion === "TLSv1.2" && kx.forwardSecrecy) {
    protoScore = legacyTlsEnabled ? 0 : 8;
  } else {
    protoScore = 0;
  }

  const trafficScore = kxScore + protoScore;
  const trafficChecks: PillarEvaluation["checks"] = [
    {
      label: "Key exchange",
      value: group ? `${group.name} (${group.hex})` : "Classical",
      mono: true,
      status:
        group?.category === "pq-hybrid" || group?.category === "pq-pure"
          ? "pass"
          : group?.category === "pq-legacy-draft" || group?.category === "classical-interim"
            ? "warn"
            : "fail",
    },
    {
      label: "Protocol",
      value: kx.tlsVersion,
      mono: true,
      status: kx.tlsVersion === "TLSv1.3" ? "pass" : kx.tlsVersion === "TLSv1.2" ? "warn" : "fail",
    },
    {
      label: "Min TLS version",
      value:
        probe.minTlsVersion === "inconclusive"
          ? "Inconclusive (probe timed out)"
          : legacyTlsEnabled
            ? `${probe.minTlsVersion} (deprecated)`
            : probe.minTlsVersion,
      mono: probe.minTlsVersion !== "inconclusive",
      status:
        probe.minTlsVersion === "inconclusive" ? "info" : legacyTlsEnabled ? "fail" : "pass",
    },
    {
      label: "Symmetric cipher",
      value: `${kx.symmetricAlgorithm} (${kx.symmetricBits}-bit)`,
      mono: true,
      status: kx.symmetricBits >= 256 ? "pass" : kx.symmetricBits >= 128 ? "info" : "fail",
    },
    {
      label: "Forward secrecy",
      value: kx.forwardSecrecy ? "Enabled" : "Not enabled",
      status: kx.forwardSecrecy ? "pass" : "fail",
    },
    {
      label: "TLS 1.2 RSA key exchange",
      value:
        probe.acceptsRsaKeyExchange === "accepted"
          ? "Accepted (non-PFS)"
          : probe.acceptsRsaKeyExchange === "rejected"
            ? "Disabled"
            : "Inconclusive",
      status:
        probe.acceptsRsaKeyExchange === "accepted"
          ? "warn"
          : probe.acceptsRsaKeyExchange === "rejected"
            ? "pass"
            : "info",
    },
    ...buildExtendedTrafficChecks(extended, serverSupportsPq),
  ];

  // --- PILLAR 2: CERTIFICATES / AUTHENTICATION (40 pts) ---
  let certKeyScore = 0;
  let certHygieneScore = 0;
  let certStatus: PillarStatus = "weak";
  let certLabel = "Unavailable";
  let certHeadline = "Certificate inspection unavailable";
  let certSummary = "";
  let weakLinkIntermediate: CertChainItem | null = null;
  let effectiveChainTier: CertTier = "weak";

  if (!certs.available) {
    certStatus = "weak";
    certLabel = "Inspection failed";
    certHeadline = "Could not inspect certificate chain";
    certSummary =
      certs.error ||
      "The standard TLS certificate handshake did not complete (for example, on a server restricted to legacy TLS 1.0/1.1 or non-standard groups).";
  } else if (leaf) {
    // Authentication is only as strong as the weakest non-root certificate in the chain.
    const nonRootCerts = [leaf, ...intermediates];
    const tiers = nonRootCerts.map(classifyCertKey);
    const leafTier = tiers[0];
    const chainTier = weakestTier(tiers);
    effectiveChainTier = chainTier;

    if (intermediates.length > 0 && TIER_RANK[chainTier] < TIER_RANK[leafTier]) {
      weakLinkIntermediate =
        intermediates.find((c) => classifyCertKey(c) === chainTier) ?? null;
    }

    const allPQ =
      chainTier === "post-quantum" &&
      nonRootCerts.every((c) => c.crypto.isKeyPostQuantum && c.crypto.isSignaturePostQuantum);

    const anyWeak = chainTier === "weak" || leaf.isExpired || !certs.authorized;
    const hasP256Ca = p256Ca !== null;

    if (anyWeak) {
      certKeyScore = certs.authorized && !leaf.isExpired ? 4 : 0;
      certHygieneScore = 0;
      certStatus = "weak";
      certLabel = !certs.authorized
        ? "Untrusted chain"
        : leaf.isExpired
          ? "Expired"
          : "Weak cryptography";
      certHeadline = `${leaf.crypto.publicKeyLabel} (${certLabel})`;
      certSummary = !certs.authorized
        ? `Certificate chain failed validation (${certs.authorizationError || "untrusted"}).`
        : leaf.isExpired
          ? "The server certificate is expired."
          : "Certificate chain uses weak or deprecated cryptographic parameters (such as RSA < 2048 or SHA-1).";
    } else if (hasP256Ca) {
      certKeyScore = 0;
      certHygieneScore = 0;
      certStatus = "weak";
      certLabel = !chromeP256CutoffPassed
        ? `Chrome & Apple distrust P-256 CA ${chromeP256Countdown}`
        : daysUntilChromeP256Cutoff === 0
          ? "Chrome & Apple distrust P-256 CA today"
          : "Untrusted in Chrome & Apple (P-256 CA)";
      certHeadline = `${leaf.crypto.publicKeyLabel} leaf under P-256 ${p256Ca.role} CA`;
      certSummary = (!chromeP256CutoffPassed
        ? `This certificate chains to an ECDSA P-256 ${p256Ca.role} CA (${p256Ca.subject}). Chrome stops trusting and Apple blocks P-256 CA keys on March 15, 2027 (${chromeP256Countdown}), after Apple bans P-256 CA subscriber signing on January 15, 2027. Replace it with a certificate from a CNSA 1.0 compliant CA (P-384 or RSA-3072+).`
        : `This certificate chains to an ECDSA P-256 ${p256Ca.role} CA (${p256Ca.subject}). Chrome stopped trusting and Apple blocked P-256 CA keys on March 15, 2027 (${daysUntilChromeP256Cutoff === 0 ? "today" : chromeP256Countdown}), causing browsers to reject connections. Replace it immediately with a certificate from a CNSA 1.0 compliant CA (P-384 or RSA-3072+).`) +
        applePolicyViolationNote;
    } else if (allPQ) {
      certKeyScore = 28;
      certHygieneScore = 12;
      certStatus = "post-quantum";
      certLabel = "Post-quantum certified";
      certHeadline = `${leaf.crypto.publicKeyLabel} certificate chain`;
      certSummary =
        "The full presented certificate chain uses standardized post-quantum signatures (ML-DSA or SLH-DSA).";
    } else {
      if (chainTier === "interim") {
        certKeyScore = 24;
        certStatus = "interim";
        certLabel =
          leafTier === "post-quantum"
            ? "PQ leaf / interim intermediate"
            : "Strong classical interim";
        certHeadline =
          leafTier === "post-quantum"
            ? `${leaf.crypto.publicKeyLabel} leaf under ${weakLinkIntermediate?.crypto.publicKeyLabel ?? "classical"} CA`
            : `${leaf.crypto.publicKeyLabel} certificate chain`;
        certSummary =
          "Uses P-384, P-521, or RSA-3072+ across the leaf and intermediate chain, aligning with NSA interim guidance while public WebPKI transitions to Merkle Tree Certificates.";
      } else if (chainTier === "rsa-2048") {
        certKeyScore = 18;
        certStatus = "interim";
        certLabel =
          leafTier === "post-quantum" ? "PQ leaf / RSA-2048 CA" : "Classical RSA-2048";
        certHeadline = weakLinkIntermediate
          ? `${leaf.crypto.publicKeyLabel} leaf under RSA-2048 intermediate`
          : "RSA-2048 leaf certificate";
        certSummary =
          "RSA-2048 is the most common certificate type today. NSA guidance prefers RSA-3072 or P-384, and allows 2048-bit only for legacy roots.";
      } else {
        // non-cnsa-ecc without a P-256 CA: e.g. P-256 leaf under a non-P-256 CA, or Ed25519/Ed448/secp256k1
        certKeyScore = 2;
        certStatus = "classical";
        certLabel = weakLinkIntermediate
          ? `Weakest link: ${weakLinkIntermediate.crypto.publicKeyLabel} intermediate`
          : `Classical ${leaf.crypto.publicKeyLabel}`;
        certHeadline = weakLinkIntermediate
          ? `${leaf.crypto.publicKeyLabel} leaf under ${weakLinkIntermediate.crypto.publicKeyLabel} intermediate`
          : `${leaf.crypto.publicKeyLabel} leaf certificate`;
        certSummary = weakLinkIntermediate
          ? `Although the leaf uses ${leaf.crypto.publicKeyLabel}, its intermediate (${weakLinkIntermediate.subject}) uses ${weakLinkIntermediate.crypto.publicKeyLabel}. Authentication is only as strong as the weakest key in the chain.`
          : isEcP256(leaf)
            ? "This server certificate uses an ECDSA P-256 leaf key under a non-P-256 CA. While Chrome's March 15, 2027 distrust deadline and Apple's P-256 CA block specifically target P-256 CAs, Chrome, Apple, and the NSA advisory all encourage migrating server leaf keys off P-256 to P-384 or RSA-3072+."
            : "The NSA advisory asks organizations to replace elliptic curves other than P-384 and P-521 (and EdDSA), and independent analysis suggests 256-bit curves are the main concern. If your CA supports it, issue P-384 or RSA-3072 certificates.";
      }

      // CA/Browser Forum maximum lifetime is 200 days in 2026 (100d in March 2027, 47d in 2029).
      // Lifetime is used as a proxy for automated rotation readiness.
      if (leaf.lifetimeDays <= 100) {
        certHygieneScore = 12;
      } else if (leaf.lifetimeDays <= 200) {
        certHygieneScore = 8;
      } else if (leaf.lifetimeDays <= 400) {
        certHygieneScore = 4;
      } else {
        certHygieneScore = 0;
      }
    }
  }

  const chromeP256CaDeprecation: ChromeP256CaDeprecation | null =
    certs.available && leaf && p256Ca
      ? {
          affected: true,
          cutoffDate: CHROME_P256_CA_CUTOFF_DATE,
          daysUntilCutoff: daysUntilChromeP256Cutoff,
          cutoffPassed: chromeP256CutoffPassed,
          caSubject: p256Ca.subject,
          caRole: p256Ca.role === "root" ? "root" : "intermediate",
          caFingerprints: p256CaCerts.map((c) => c.fingerprint256).filter(Boolean),
        }
      : null;

  const certScore = certKeyScore + certHygieneScore;
  const certKeyChecks: PillarEvaluation["checks"] = !certs.available
    ? [
        {
          label: "Certificate probe",
          value: "Could not complete handshake",
          status: "fail",
        },
      ]
    : leaf
      ? [
          {
            label: "Leaf public key",
            value: leaf.crypto.publicKeyLabel,
            mono: true,
            status:
              leaf.crypto.isKeyPostQuantum || classifyCertKey(leaf) === "interim"
                ? "pass"
                : classifyCertKey(leaf) === "weak"
                  ? "fail"
                  : "warn",
          },
          ...(chromeP256CaDeprecation
            ? [
                {
                  label:
                    chromeP256CaDeprecation.caRole === "root"
                      ? "P-256 root CA"
                      : "P-256 intermediate",
                  value: "ECDSA P-256",
                  mono: true,
                  status: "fail" as const,
                },
                {
                  label: "Chrome & Apple CA trust",
                  value: !chromeP256CutoffPassed
                    ? `Ends Mar 15, 2027 (${chromeP256Countdown})`
                    : daysUntilChromeP256Cutoff === 0
                      ? "Ends today (Mar 15, 2027)"
                      : `Ended Mar 15, 2027 (${chromeP256Countdown})`,
                  status: "fail" as const,
                },
                ...(appleP256LeafSigningViolation
                  ? [
                      {
                        label: "Apple P-256 signing policy",
                        value: `Violated (leaf issued ${leaf.validFrom.slice(0, 10)}, after Jan 15, 2027)`,
                        status: "fail" as const,
                      },
                    ]
                  : []),
                ...(appleP256SubCaViolationCert
                  ? [
                      {
                        label: "Apple P-256 sub-CA policy",
                        value: `Violated (CA issued ${appleP256SubCaViolationCert.validFrom.slice(0, 10)}, after Dec 10, 2026)`,
                        status: "fail" as const,
                      },
                    ]
                  : []),
              ]
            : weakLinkIntermediate
              ? [
                  {
                    label: "Weakest intermediate",
                    value: `${weakLinkIntermediate.crypto.publicKeyLabel}`,
                    mono: true,
                    status: "warn" as const,
                  },
                ]
              : []),
          {
            label: "Leaf signature",
            value: leaf.crypto.signatureAlgorithm,
            mono: true,
            status: leaf.crypto.isSignaturePostQuantum
              ? "pass"
              : leaf.crypto.isSignatureWeak
                ? "fail"
                : "info",
          },
          {
            label: "Validity (rotation proxy)",
            value: `${leaf.lifetimeDays} days (${leaf.daysRemaining}d remaining)`,
            status: leaf.isExpired
              ? "fail"
              : leaf.lifetimeDays <= 100
                ? "pass"
                : leaf.lifetimeDays <= 200
                  ? "info"
                  : "warn",
          },
          {
            label: "Chain trust",
            value: certs.authorized
              ? `Valid (${certs.chain.length} certificates)`
              : `Untrusted (${certs.authorizationError || "error"})`,
            status: certs.authorized ? "pass" : "fail",
          },
        ]
      : [
          {
            label: "Certificate",
            value: "None presented",
            status: "fail",
          },
        ];

  const certChecks: PillarEvaluation["checks"] = [...certKeyChecks, ...buildExtendedDnsChecks(extended)];

  // --- OVERALL SCORE & GRADE ---
  const overallScore = Math.max(0, Math.min(100, trafficScore + certScore));

  let grade: SiteScoreReport["grade"];
  if (overallScore >= 97) grade = "A+";
  else if (overallScore >= 88) grade = "A";
  else if (overallScore >= 82) grade = "A-";
  else if (overallScore >= 75) grade = "B+";
  else if (overallScore >= 65) grade = "B";
  else if (overallScore >= 50) grade = "C";
  else if (overallScore >= 35) grade = "D";
  else grade = "F";

  // Once Chrome and Apple's March 15, 2027 cutoff passes, P-256 CA chains trigger full-page browser warnings.
  if (chromeP256CaDeprecation && chromeP256CutoffPassed) {
    grade = "F";
  }

  let verdict: string;
  let summary: string;
  let noActionNeeded = false;

  if (trafficStatus === "post-quantum" && certStatus === "post-quantum") {
    verdict = "Fully post-quantum";
    summary =
      "Both traffic encryption and certificate authentication use standardized post-quantum cryptography.";
    noActionNeeded = true;
  } else if (trafficStatus === "post-quantum" && chromeP256CaDeprecation) {
    verdict = !chromeP256CutoffPassed
      ? "Post-quantum traffic, P-256 CA losing Chrome & Apple trust"
      : "Post-quantum traffic, P-256 CA untrusted in Chrome & Apple";
    summary = !chromeP256CutoffPassed
      ? `Traffic encryption is post-quantum, but this certificate chains to an ECDSA P-256 CA (${chromeP256CaDeprecation.caSubject}). Chrome stops trusting and Apple blocks P-256 CAs on March 15, 2027 (${chromeP256Countdown}) and visitors will see a full-page warning. See the steps below to replace it.`
      : `Traffic encryption is post-quantum, but this certificate chains to an ECDSA P-256 CA (${chromeP256CaDeprecation.caSubject}). Chrome stopped trusting and Apple blocked P-256 CAs on March 15, 2027 (${daysUntilChromeP256Cutoff === 0 ? "today" : chromeP256Countdown}) and visitors see a full-page warning. See the steps below to replace it.`;
  } else if (trafficStatus === "post-quantum") {
    verdict = "Post-quantum traffic, classical certificates";
    summary =
      "Browsers that support post-quantum key exchange are protected here, which is the most important step you can take on the open web today. Public WebPKI post-quantum certificates are not available yet. Browsers are targeting Merkle Tree Certificates around 2027. Until then, the steps below can strengthen your current certificate setup.";
  } else if (trafficStatus === "interim" && group?.category === "pq-legacy-draft") {
    verdict = "Legacy post-quantum draft";
    summary =
      "This site negotiates the pre-standard Kyber draft instead of standardized ML-KEM (X25519MLKEM768). Update your TLS termination stack to match current browsers.";
  } else if (kx.tlsVersion === "TLSv1.3") {
    verdict = "Classical TLS only (not yet post-quantum)";
    summary =
      "Connections use valid TLS 1.3, but still rely on classical key exchange without ML-KEM. Enabling X25519MLKEM768 at your CDN, load balancer, or TLS library is the primary action to take.";
  } else {
    verdict = "Legacy TLS stack";
    summary =
      "This site does not negotiate TLS 1.3 or post-quantum key exchange. Upgrading the TLS termination layer should be prioritized.";
  }

  if (trafficStatus !== "post-quantum" && chromeP256CaDeprecation) {
    summary += !chromeP256CutoffPassed
      ? ` In addition, this certificate chains to an ECDSA P-256 CA (${chromeP256CaDeprecation.caSubject}), which Chrome stops trusting and Apple blocks on March 15, 2027 (${chromeP256Countdown}).`
      : ` In addition, this certificate chains to an ECDSA P-256 CA (${chromeP256CaDeprecation.caSubject}), which Chrome stopped trusting and Apple blocked on March 15, 2027 (${daysUntilChromeP256Cutoff === 0 ? "today" : chromeP256Countdown}).`;
  }

  // --- TAILORED RECOMMENDATIONS ---
  const recommendations: SiteScoreReport["recommendations"] = [];

  // Order matters: TLS 1.3 is a prerequisite for X25519MLKEM768
  if (kx.tlsVersion !== "TLSv1.3") {
    recommendations.push({
      priority: "now",
      title: "Upgrade to TLS 1.3",
      detail: `Negotiated ${kx.tlsVersion}. Post-quantum hybrid key exchange (X25519MLKEM768) requires TLS 1.3.`,
    });
  }

  if (trafficStatus !== "post-quantum") {
    recommendations.push({
      priority: "now",
      title: "Enable X25519MLKEM768 hybrid key exchange",
      detail:
        "Turn on standardized ML-KEM hybrid TLS 1.3 key exchange (RFC 10024) at your CDN, reverse proxy, or load balancer so browsers that support it get post-quantum key exchange. OpenSSL 3.5+ and Go 1.24+ enable it by default.",
    });
  } else {
    recommendations.push({
      priority: "good",
      title: "Traffic encryption is post-quantum ready",
      detail: `Current browsers send ${group?.name} by default, so their connections here are post-quantum.`,
    });
  }

  if (probe.acceptsRsaKeyExchange === "accepted") {
    recommendations.push({
      priority: "next",
      title: "Disable non-forward-secret RSA key exchange on TLS 1.2",
      detail: `This server still accepts static RSA key exchange (${probe.rsaKeyExchangeCipher || "TLS_RSA_WITH_*"}). Older TLS 1.2 clients that negotiate it lack forward secrecy, leaving recorded traffic decryptable if the server key is ever compromised.`,
    });
  }

  if (certs.available && leaf) {
    if (!certs.authorized) {
      recommendations.push({
        priority: "now",
        title: "Fix certificate chain trust",
        detail: `The certificate chain failed validation (${certs.authorizationError || "untrusted"}). Serve a complete, valid certificate chain from a trusted CA.`,
      });
    } else if (leaf.isExpired) {
      recommendations.push({
        priority: "now",
        title: "Renew expired certificate",
        detail: "The server leaf certificate is expired and will be rejected by browsers.",
      });
    } else if (effectiveChainTier === "weak") {
      recommendations.push({
        priority: "now",
        title: "Replace weak certificate cryptography",
        detail:
          "A certificate in the chain uses weak parameters (such as RSA < 2048 or SHA-1). Reissue with P-384 or RSA-3072+.",
      });
    } else if (chromeP256CaDeprecation) {
      const leafAlsoP256 = isEcP256(leaf);
      recommendations.push({
        priority: "now",
        title: !chromeP256CutoffPassed
          ? `Replace P-256 CA certificate before March 15, 2027 (${chromeP256Countdown})`
          : "Replace distrusted P-256 CA certificate immediately",
        detail:
          (!chromeP256CutoffPassed
            ? `Your certificate chains to ECDSA P-256 ${chromeP256CaDeprecation.caRole} CA "${chromeP256CaDeprecation.caSubject}". Chrome stops trusting and Apple blocks P-256 CA keys on March 15, 2027 (${chromeP256Countdown}), and Apple prohibits CAs from using P-256 keys to sign subscriber certificates starting January 15, 2027. Work with your CA or hosting provider to reissue under a CNSA 1.0 compliant CA (P-384 or RSA-3072+)${leafAlsoP256 ? ", and migrate your server leaf key off P-256 as well" : ""}.`
            : `Your certificate chains to ECDSA P-256 ${chromeP256CaDeprecation.caRole} CA "${chromeP256CaDeprecation.caSubject}". Chrome stopped trusting and Apple blocked P-256 CA keys on March 15, 2027 (${daysUntilChromeP256Cutoff === 0 ? "today" : chromeP256Countdown}), triggering browser trust errors for visitors. Reissue immediately under a CNSA 1.0 compliant CA (P-384 or RSA-3072+)${leafAlsoP256 ? ", and migrate your server leaf key off P-256 as well" : ""}.`) +
          applePolicyViolationNote,
      });
    } else if (effectiveChainTier === "non-cnsa-ecc") {
      recommendations.push({
        priority: "next",
        title: "Move server certificate key off P-256 to P-384 or RSA-3072",
        detail: weakLinkIntermediate
          ? `Your leaf is ${leaf.crypto.publicKeyLabel}, but intermediate "${weakLinkIntermediate.subject}" uses ${weakLinkIntermediate.crypto.publicKeyLabel}. Choose a CA chain whose intermediate is also P-384 or RSA-3072+, and keep issuance automated for Merkle Tree Certificates (Chrome targets 2027).`
          : "While Chrome's March 15, 2027 distrust deadline and Apple's P-256 CA block specifically target P-256 CAs, Chrome, Apple, and the NSA advisory all encourage migrating server leaf keys off P-256 to P-384 or RSA-3072+. Keep issuance automated for Merkle Tree Certificates (Chrome targets 2027).",
      });
    } else if (effectiveChainTier === "rsa-2048") {
      recommendations.push({
        priority: "next",
        title: "Consider RSA-3072 or P-384 certificates",
        detail:
          "Keep issuance automated so you can switch to Merkle Tree Certificates when browsers support them (Chrome targets 2027).",
      });
    } else if (effectiveChainTier === "interim") {
      recommendations.push({
        priority: "good",
        title: "Strong interim certificate posture",
        detail:
          "Your leaf and intermediate chain align with NSA interim PKI guidance while browsers prepare Merkle Tree Certificates (targeting 2027).",
      });
    }

    if (certs.authorized && !leaf.isExpired && leaf.lifetimeDays > 200) {
      recommendations.push({
        priority: "next",
        title: "Shorten certificate lifetime to 100 days or less",
        detail: `Current certificate validity is ${leaf.lifetimeDays} days. The CA/Browser Forum maximum is 200 days today and drops to 100 days in March 2027. Automated short-lived certs make algorithm transitions fast.`,
      });
    }
  }

  if (legacyTlsEnabled) {
    recommendations.push({
      priority: "now",
      title: `Disable deprecated ${probe.minTlsVersion} (enforce TLS 1.2 minimum)`,
      detail:
        "TLS 1.0 and 1.1 are deprecated (RFC 8996), and NSA guidance requires TLS 1.3, or TLS 1.2 configured to CNSA 1.0. Old clients that use them get weak, non-post-quantum encryption.",
    });
  }

  const platform = sharedPlatformHost(probe.domain);
  if (platform) {
    recommendations.push(
      buildSharedPlatformRecommendation(
        probe.domain,
        platform,
        certStatus === "interim" || certStatus === "post-quantum"
      )
    );
  }

  recommendations.push(...buildExtendedRecommendations(extended, serverSupportsPq, platform === null));

  const priorityOrder = { now: 0, next: 1, good: 2 } as const;
  recommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return {
    domain: probe.domain,
    resolvedIp: probe.resolvedIp,
    scannedAt: probe.scannedAt,
    durationMs: probe.durationMs,
    provider: probe.hosting.provider,
    noActionNeeded,
    overallScore,
    grade,
    verdict,
    summary,
    traffic: {
      score: trafficScore,
      maxScore: 60,
      status: trafficStatus,
      label: trafficLabel,
      headline: trafficHeadline,
      summary: trafficSummary,
      checks: trafficChecks,
    },
    certificates: {
      score: certScore,
      maxScore: 40,
      status: certStatus,
      label: certLabel,
      headline: certHeadline,
      summary: certSummary,
      checks: certChecks,
    },
    chain: certs.chain,
    chromeP256CaDeprecation,
    recommendations,
    extended,
    raw: {
      tlsVersion: kx.tlsVersion,
      minTlsVersion: probe.minTlsVersion,
      acceptsRsaKeyExchange: probe.acceptsRsaKeyExchange,
      rsaKeyExchangeCipher: probe.rsaKeyExchangeCipher,
      cipherSuite: kx.cipherSuite,
      keyExchangeGroup: group?.name ?? null,
      keyExchangeHex: group?.hex ?? null,
      helloRetryRequest: kx.helloRetryRequest,
      forwardSecrecy: kx.forwardSecrecy,
      authorized: certs.authorized,
      authorizationError: certs.authorizationError,
      certificatesAvailable: certs.available,
      serverHeader: probe.hosting.serverHeader,
      probeMethod: kx.probeMethod,
    },
  };
}
