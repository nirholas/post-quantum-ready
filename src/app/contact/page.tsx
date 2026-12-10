import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { REPO_URL, SITE_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Contact & Corrections - Post-Quantum Ready",
  description:
    "How to report TLS probe discrepancies, scoring rubric feedback, CDN detection bugs, or security disclosures for Post-Quantum Ready.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return (
    <DocShell
      title="Contact & Corrections"
      subtitle="Report scoring bugs, certificate parsing edge cases, provider detection updates, or security issues."
    >
      <section aria-labelledby="channels-heading">
        <h2
          id="channels-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Public project channels
        </h2>
        <p className="mt-2 text-[#666666]">
          Post-Quantum Ready is an open-source project developed in the open on GitHub. All
          scoring changes, new post-quantum OIDs, and CDN detection updates are tracked publicly so
          anyone can audit and verify them.
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[#444444]">
          <li>
            Bug reports, false positives, and feature requests:{" "}
            <a
              href={`${REPO_URL}/issues`}
              target="_blank"
              rel="noreferrer"
              className="text-[#171717] underline underline-offset-2"
            >
              github.com/nirholas/post-quantum-ready/issues
            </a>
          </li>
          <li>
            Pull requests and scoring rubric updates:{" "}
            <a
              href={`${REPO_URL}/pulls`}
              target="_blank"
              rel="noreferrer"
              className="text-[#171717] underline underline-offset-2"
            >
              github.com/nirholas/post-quantum-ready/pulls
            </a>
          </li>
          <li>
            Maintainer on GitHub:{" "}
            <a
              href="https://github.com/nirholas"
              target="_blank"
              rel="noreferrer"
              className="text-[#171717] underline underline-offset-2"
            >
              @nirholas
            </a>
          </li>
        </ul>
      </section>

      <section aria-labelledby="discrepancy-heading" className="border-t border-[#eaeaea] pt-8">
        <h2
          id="discrepancy-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Reporting a scan discrepancy
        </h2>
        <p className="mt-2 text-[#666666]">
          If a domain&apos;s report does not match what you observe locally, please include the
          following details when opening an issue:
        </p>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[#444444]">
          <li>
            The exact public domain name and report link (for example{" "}
            <code className="font-mono text-[13px]">{SITE_URL}/example.com</code>).
          </li>
          <li>
            The raw JSON report from{" "}
            <code className="font-mono text-[13px]">/api/v1/check?domain=example.com</code> or the{" "}
            <code className="font-mono text-[13px]">check_domain</code> MCP tool.
          </li>
          <li>
            Local verification output (such as{" "}
            <code className="font-mono text-[13px]">
              openssl s_client -connect example.com:443 -groups X25519MLKEM768
            </code>
            ) and notes on regional Anycast or dual-stack IPv4/IPv6 differences.
          </li>
        </ol>
      </section>

      <section aria-labelledby="security-heading" className="border-t border-[#eaeaea] pt-8">
        <h2
          id="security-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Security disclosures
        </h2>
        <p className="mt-2 text-[#666666]">
          If you discover a vulnerability in the TLS probe, ASN.1 DER parser, SSRF validation, or
          MCP server, please report it privately via{" "}
          <a
            href={`${REPO_URL}/security/advisories/new`}
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            GitHub Security Advisories
          </a>
          . See our{" "}
          <Link href="/privacy" className="text-[#171717] underline underline-offset-2">
            privacy policy
          </Link>{" "}
          and{" "}
          <Link href="/docs" className="text-[#171717] underline underline-offset-2">
            developer documentation
          </Link>{" "}
          for network boundary details.
        </p>
      </section>
    </DocShell>
  );
}
