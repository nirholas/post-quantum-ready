import Link from "next/link";
import { DocShell } from "@/components/doc-shell";
import { MCP_URL } from "@/lib/site-content";

export default function NotFound() {
  return (
    <DocShell
      title="Page not found"
      subtitle="The requested page or domain path does not exist on Post-Quantum Ready."
    >
      <section aria-labelledby="recover-heading">
        <h2
          id="recover-heading"
          className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]"
        >
          Helpful entry points
        </h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[#444444]">
          <li>
            <Link href="/" className="text-[#171717] underline underline-offset-2">
              Run a live post-quantum TLS check
            </Link>
          </li>
          <li>
            <Link href="/docs" className="text-[#171717] underline underline-offset-2">
              Developer documentation and Streamable HTTP MCP server
            </Link>{" "}
            (<code className="font-mono text-[13px]">{MCP_URL}</code>)
          </li>
          <li>
            <Link href="/methodology" className="text-[#171717] underline underline-offset-2">
              100-point scoring methodology
            </Link>
          </li>
          <li>
            <a href="/llms.txt" className="text-[#171717] underline underline-offset-2">
              llms.txt machine-readable site guide
            </a>
          </li>
          <li>
            <a href="/sitemap.xml" className="text-[#171717] underline underline-offset-2">
              XML sitemap
            </a>
          </li>
        </ul>
      </section>
    </DocShell>
  );
}
