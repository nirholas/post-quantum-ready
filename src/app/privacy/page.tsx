import type { Metadata } from "next";
import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { REPO_URL } from "@/lib/site-content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Privacy Policy - Post-Quantum Ready",
  description:
    "How Post-Quantum Ready handles domain probes, ephemeral 5-minute caching, abuse protection, and rate limiting with no accounts or advertising trackers.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPage() {
  return (
    <DocShell
      title="Privacy Policy"
      subtitle="Effective 2026-12-04. Minimal, stateless, public-only TLS inspection with no user accounts or third-party ad trackers."
    >
      <section aria-labelledby="scope-heading">
        <h2 id="scope-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          What data is processed
        </h2>
        <p className="mt-2 text-[#666666]">
          Post-Quantum Ready inspects publicly accessible hostnames over TCP port 443. It
          does not require registration, login, API keys, or personal information to run checks via
          the web interface, public JSON API, or MCP server.
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[#444444]">
          <li>
            <strong className="font-medium text-[#171717]">Submitted hostnames:</strong> Normalized
            public domain names are used solely to perform live TLS handshakes and parse public
            X.509 certificates.
          </li>
          <li>
            <strong className="font-medium text-[#171717]">Short-lived regional caching:</strong>{" "}
            Complete scan reports are cached regionally for 5 minutes to prevent repeated requests
            from overloading target servers. Cached entries expire automatically.
          </li>
          <li>
            <strong className="font-medium text-[#171717]">Abuse and rate limiting:</strong>{" "}
            Interactive browser checks on <code className="font-mono text-[13px]">POST /api/check</code>{" "}
            use bot verification to prevent scraping of the browser UI. Public agent endpoints (
            <code className="font-mono text-[13px]">/mcp</code> and{" "}
            <code className="font-mono text-[13px]">/api/v1/check</code>) apply ephemeral in-memory
            per-IP request counters that expire automatically after 60 seconds.
          </li>
        </ul>
      </section>

      <section aria-labelledby="not-collected-heading" className="border-t border-[#eaeaea] pt-8">
        <h2
          id="not-collected-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          What we do not collect
        </h2>
        <p className="mt-2 text-[#666666]">
          We do not run third-party advertising networks, sell user data, require tracking cookies
          to read reports, or persist private credentials. The scanner only evaluates public TLS
          handshakes and certificates that any internet client can observe.
        </p>
      </section>

      <section aria-labelledby="public-only-heading" className="border-t border-[#eaeaea] pt-8">
        <h2
          id="public-only-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Public targets only
        </h2>
        <p className="mt-2 text-[#666666]">
          Submit only public domain names intended to be reachable from the public internet. Do not
          submit secrets, bearer tokens, private endpoints, or personal data. Questions about
          privacy or data handling can be raised publicly at{" "}
          <a
            href={`${REPO_URL}/issues`}
            target="_blank"
            rel="noreferrer"
            className="text-[#171717] underline underline-offset-2"
          >
            GitHub Issues
          </a>{" "}
          or via our{" "}
          <Link href="/contact" className="text-[#171717] underline underline-offset-2">
            contact page
          </Link>
          .
        </p>
      </section>
    </DocShell>
  );
}
