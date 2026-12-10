import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { REPO_URL, UPSTREAM_REPO_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "About - Post-Quantum Ready",
  description:
    "Open-source MIT-licensed TLS 1.3 post-quantum readiness probe and X.509 certificate chain inspector built to verify ML-KEM adoption directly on the wire.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  return (
    <DocShell
      title="About Post-Quantum Ready"
      subtitle="An open-source, MIT-licensed network diagnostic for measuring real wire-level post-quantum TLS adoption."
    >
      <section aria-labelledby="why-heading">
        <h2 id="why-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Why wire-level checks matter
        </h2>
        <p className="mt-2 text-[#666666]">
          Encrypted web traffic recorded today can be stored and decrypted later if classical
          256-bit elliptic curve key exchange is broken by future cryptanalytically relevant quantum
          computers. Modern browsers, CDNs, and TLS libraries already support standardized hybrid
          post-quantum key exchange (<code className="font-mono text-[13px]">X25519MLKEM768</code>,
          defined in NIST FIPS 203 and IETF RFC 10024), which protects connections as long as either
          classical X25519 or ML-KEM-768 remains secure.
        </p>
        <p className="mt-3 text-[#666666]">
          At the same time, web PKI is undergoing two major shifts: Chrome and Apple stop trusting
          ECDSA P-256 Certification Authority keys on March 15, 2027 (with Apple banning P-256 CA
          subordinate issuance on December 10, 2026 and subscriber signing on January 15, 2027), and
          the CA/Browser Forum maximum leaf certificate lifetime is dropping from 200 days in 2026
          to 100 days in March 2027 and 47 days in 2029 as browsers prepare for Merkle Tree
          Certificates.
        </p>
      </section>

      <section aria-labelledby="how-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="how-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          How the scanner works
        </h2>
        <p className="mt-2 text-[#666666]">
          Instead of relying on static lists or vendor claims, every check performs live TCP/TLS
          handshakes against port 443 of the requested public domain. The probe generates genuine
          ephemeral ML-KEM-768 and X25519 key shares using{" "}
          <code className="font-mono text-[13px]">@noble/post-quantum</code>, parses the raw{" "}
          <code className="font-mono text-[13px]">ServerHello</code> or{" "}
          <code className="font-mono text-[13px]">HelloRetryRequest</code>, tests deprecated TLS
          1.0/1.1 acceptance and static RSA key exchange in parallel, and decodes the full presented
          X.509 DER certificate chain with a dedicated ASN.1 parser.
        </p>
      </section>

      <section aria-labelledby="oss-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="oss-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Open source and standards-aligned
        </h2>
        <p className="mt-2 text-[#666666]">
          Post-Quantum Ready is maintained by{" "}
          <a
            href="https://github.com/nirholas"
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            nirholas
          </a>
          , extends the MIT-licensed{" "}
          <a
            href={UPSTREAM_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            ismywebsitepostquantum
          </a>{" "}
          by Guillermo Rauch, and is released under the MIT license at{" "}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            github.com/nirholas/post-quantum-ready
          </a>
          . Scoring rules are vendor-neutral and derived from public standards and advisories. Read
          the full{" "}
          <Link href="/methodology" className="text-[#171717] underline underline-offset-2">
            scoring methodology
          </Link>
          , connect via our{" "}
          <Link href="/docs" className="text-[#171717] underline underline-offset-2">
            MCP server and REST API
          </Link>
          , or report a discrepancy on the{" "}
          <Link href="/contact" className="text-[#171717] underline underline-offset-2">
            contact page
          </Link>
          .
        </p>
      </section>
    </DocShell>
  );
}
