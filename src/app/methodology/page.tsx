import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { REPO_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Scoring Methodology - Post-Quantum Ready",
  description:
    "Complete 100-point post-quantum TLS scoring rubric covering ML-KEM key exchange, minimum TLS version, X.509 certificate chain strength, Chrome and Apple's March 15, 2027 P-256 CA cutoff, and certificate lifetimes.",
  alternates: {
    canonical: "/methodology",
  },
};

export default function MethodologyPage() {
  return (
    <DocShell
      title="Scoring Methodology"
      subtitle="Every score (0-100) is derived strictly from observable wire-level facts collected during a live TLS handshake on port 443 and full X.509 DER certificate chain inspection."
    >
      <section aria-labelledby="formula-heading">
        <h2 id="formula-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Two independent pillars
        </h2>
        <p className="mt-2 text-[#666666]">
          TLS does two independent jobs: scrambling traffic confidentiality against future quantum
          decryption (key exchange and protocol posture) and proving server identity (certificate
          chain authentication). The total score sums both pillars:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-md border border-[#eaeaea] bg-[#fafafa] p-3.5 font-mono text-[12px] text-[#171717]">
          <code>Total Score (0-100) = Traffic Encryption (0-60) + Certificates (0-40)</code>
        </pre>
        <p className="mt-3 text-[#666666]">
          Post-quantum WebPKI certificates are not yet issued by public browser-trusted CAs. Chrome
          targets Merkle Tree Certificates in a separate root store starting around Q3 2027. Because
          of this, <strong className="font-medium text-[#171717]">A+ (97-100)</strong> is reserved
          for full post-quantum certificate chains, and{" "}
          <strong className="font-medium text-[#171717]">A (88-96)</strong> is the highest grade
          achievable on the public web today.
        </p>
      </section>

      <section aria-labelledby="traffic-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="traffic-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          1. Traffic Encryption (60 points)
        </h2>
        <p className="mt-2 text-[#666666]">
          The scanner sends a raw TLS 1.3 <code className="font-mono text-[13px]">ClientHello</code>{" "}
          carrying a genuine <code className="font-mono text-[13px]">X25519MLKEM768</code> (
          <code className="font-mono text-[13px]">0x11ec</code>) key share alongside{" "}
          <code className="font-mono text-[13px]">X25519</code> fallback, advertising standardized
          NIST ML-KEM hybrids, pure ML-KEM, legacy Kyber draft, and classical curves. In parallel,
          separate raw probes test whether <code className="font-mono text-[13px]">TLSv1.0</code>,{" "}
          <code className="font-mono text-[13px]">TLSv1.1</code>,{" "}
          <code className="font-mono text-[13px]">TLSv1.2</code>, and non-forward-secret static RSA
          key exchange (<code className="font-mono text-[13px]">TLS_RSA_WITH_*</code>) are accepted.
        </p>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">Key Exchange (45 points)</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#444444]">
          <li>
            <strong className="font-medium text-[#171717]">45 pts:</strong> Standardized NIST ML-KEM
            hybrid (<code className="font-mono text-[13px]">X25519MLKEM768</code>,{" "}
            <code className="font-mono text-[13px]">SecP256r1MLKEM768</code>,{" "}
            <code className="font-mono text-[13px]">SecP384r1MLKEM1024</code>) or pure ML-KEM (
            <code className="font-mono text-[13px]">MLKEM512/768/1024</code>)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">30 pts:</strong> Legacy draft{" "}
            <code className="font-mono text-[13px]">X25519Kyber768Draft00</code> (
            <code className="font-mono text-[13px]">0x6399</code>)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">18 pts:</strong> Larger classical interim
            curves (<code className="font-mono text-[13px]">P-384</code>,{" "}
            <code className="font-mono text-[13px]">P-521</code>)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">0 pts:</strong> Classical 256-bit ECC (
            <code className="font-mono text-[13px]">X25519</code>,{" "}
            <code className="font-mono text-[13px]">P-256</code>) or non-PFS key exchange
          </li>
        </ul>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">
          Protocol, Minimum Version, and Forward Secrecy (15 points)
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#444444]">
          <li>
            <strong className="font-medium text-[#171717]">15 pts:</strong>{" "}
            <code className="font-mono text-[13px]">TLSv1.3</code> with{" "}
            <code className="font-mono text-[13px]">TLSv1.2+</code> minimum (deprecated TLS 1.0/1.1
            disabled)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">5 pts:</strong>{" "}
            <code className="font-mono text-[13px]">TLSv1.3</code> with deprecated TLS 1.0 or 1.1
            still accepted (-10 pt penalty)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">8 pts:</strong>{" "}
            <code className="font-mono text-[13px]">TLSv1.2</code> with ECDHE forward secrecy and
            TLS 1.2 minimum (0 pts if TLS 1.0/1.1 enabled)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">0 pts:</strong> Older TLS or non-PFS only
          </li>
        </ul>
      </section>

      <section aria-labelledby="certs-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="certs-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          2. Certificates (40 points)
        </h2>
        <p className="mt-2 text-[#666666]">
          Every presented X.509 DER certificate (leaf, intermediates, and root) is parsed for exact{" "}
          <code className="font-mono text-[13px]">SubjectPublicKeyInfo</code> and{" "}
          <code className="font-mono text-[13px]">signatureAlgorithm</code> OIDs. Authentication
          strength is determined by the weakest non-root link in the chain.
        </p>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">
          Algorithm Strength &amp; Chrome / Apple CA Trust (28 points)
        </h3>
        <p className="mt-2 text-[#666666]">
          Both{" "}
          <a
            href="https://blog.google/security/keeping-https-connections-safe-in-chrome/"
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            Chrome
          </a>{" "}
          (announced December 3, 2026) and{" "}
          <a
            href="https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62"
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            Apple Root Program Policy v2.1 (Section 1.7.1)
          </a>{" "}
          (effective December 10, 2026) end trust in ECDSA P-256 CA keys on{" "}
          <strong className="font-medium text-[#171717]">March 15, 2027</strong>. Under Apple&apos;s
          policy, CA owners also must not sign new Subordinate CA certificates with an ECDSA P-256
          key (including cross-certificates) effective December 10, 2026, must not use an ECDSA
          P-256 key to sign Subscriber certificates or precertificates starting{" "}
          <strong className="font-medium text-[#171717]">January 15, 2027</strong>, and are
          encouraged to immediately stop issuing Subscriber certificates that have or are signed
          with an ECDSA P-256 key. Apple&apos;s March 15, 2027 block applies to all ECDSA P-256 CA
          certificates in the Apple Root Program across every Trust Purpose, regardless of the
          Subscriber certificate&apos;s key type.
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#444444]">
          <li>
            <strong className="font-medium text-[#171717]">28 pts:</strong> Full post-quantum chain
            (<code className="font-mono text-[13px]">ML-DSA</code> /{" "}
            <code className="font-mono text-[13px]">SLH-DSA</code>)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">24 pts:</strong> Strong classical interim
            (<code className="font-mono text-[13px]">P-384</code>,{" "}
            <code className="font-mono text-[13px]">P-521</code>,{" "}
            <code className="font-mono text-[13px]">RSA-3072+</code>)
          </li>
          <li>
            <strong className="font-medium text-[#171717]">18 pts:</strong> Classical{" "}
            <code className="font-mono text-[13px]">RSA-2048</code>
          </li>
          <li>
            <strong className="font-medium text-[#171717]">2 pts:</strong> Non-CNSA ECC or EdDSA
            leaf under a non-P-256 CA (<code className="font-mono text-[13px]">P-256</code> leaf,{" "}
            <code className="font-mono text-[13px]">Ed25519</code>,{" "}
            <code className="font-mono text-[13px]">Ed448</code>). Chrome, Apple, and the NSA
            advisory all encourage migrating server leaf keys off P-256.
          </li>
          <li>
            <strong className="font-medium text-[#171717]">0 pts (0/40 total):</strong> Chains to an
            ECDSA P-256 intermediate or terminating root CA. Chrome stops trusting and Apple blocks
            P-256 CA keys on March 15, 2027 (with Apple banning P-256 CA subscriber signing on
            January 15, 2027); affected chains forfeit the lifetime bonus now and are capped at
            grade F on and after March 15, 2027. Chains with a P-256 subordinate CA signed on or
            after December 10, 2026 or a leaf signed by a P-256 CA on or after January 15, 2027 are
            also flagged as Apple Root Program Policy v2.1 issuance violations (revocation risk
            ahead of March 15).
          </li>
          <li>
            <strong className="font-medium text-[#171717]">0-4 pts:</strong> Weak cryptography (RSA
            &lt; 2048, SHA-1/MD5), expired, or untrusted chain
          </li>
        </ul>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">
          Certificate Lifetime: Rotation Agility Proxy (12 points)
        </h3>
        <p className="mt-2 text-[#666666]">
          Awarded only when the chain is valid, non-weak, and does not chain to a P-256 CA:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[#444444]">
          <li>
            <code className="font-mono text-[13px]">&lt;= 100</code> days (March 2027 CA/B Forum
            limit): 12 pts
          </li>
          <li>
            <code className="font-mono text-[13px]">101-200</code> days (current 2026 CA/B Forum
            limit): 8 pts
          </li>
          <li>
            <code className="font-mono text-[13px]">201-400</code> days: 4 pts
          </li>
          <li>
            <code className="font-mono text-[13px]">&gt; 400</code> days, P-256 CA chain, or invalid
            chain: 0 pts
          </li>
        </ul>

        <h3 className="mt-5 text-[15px] font-semibold text-[#171717]">Shared platform hostnames</h3>
        <p className="mt-2 text-[#666666]">
          A name under a platform&apos;s own domain (for example{" "}
          <code className="font-mono text-[13px]">*.workers.dev</code>,{" "}
          <code className="font-mono text-[13px]">*.vercel.app</code>,{" "}
          <code className="font-mono text-[13px]">*.github.io</code> or{" "}
          <code className="font-mono text-[13px]">*.run.app</code>) is scored exactly like any
          other, because visitors get that certificate either way. The report adds one step that
          says the platform, not the site owner, picks the CA, key type, CAA and DNSSEC there, and
          how to serve the site from a domain you own instead. DNSSEC and CAA advice is left out for
          these names, since only the platform can act on it.
        </p>
      </section>

      <section aria-labelledby="grades-heading" className="border-t border-[#eaeaea] pt-8">
        <h2 id="grades-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          Grades and transparency
        </h2>
        <p className="mt-2 text-[#666666]">
          Grades map cleanly from total score: <code className="font-mono text-[13px]">A+</code>{" "}
          (97-100), <code className="font-mono text-[13px]">A</code> (88-96),{" "}
          <code className="font-mono text-[13px]">A-</code> (82-87),{" "}
          <code className="font-mono text-[13px]">B+</code> (75-81),{" "}
          <code className="font-mono text-[13px]">B</code> (65-74),{" "}
          <code className="font-mono text-[13px]">C</code> (50-64),{" "}
          <code className="font-mono text-[13px]">D</code> (35-49), and{" "}
          <code className="font-mono text-[13px]">F</code> (0-34 or any P-256 CA chain on/after
          March 15, 2027). Full scoring source is MIT-licensed in{" "}
          <a
            href={`${REPO_URL}/blob/main/src/lib/scoring.ts`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            src/lib/scoring.ts
          </a>
          . You can also query this rubric programmatically via the{" "}
          <Link href="/docs" className="underline underline-offset-2">
            MCP server
          </Link>
          .
        </p>
      </section>
    </DocShell>
  );
}
