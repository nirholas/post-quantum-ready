import Link from "next/link";
import type { ReactNode } from "react";
import { REPO_URL } from "@/lib/site-content";

interface DocShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function DocShell({ title, subtitle, children }: DocShellProps) {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pt-8 pb-12 sm:px-6 sm:pt-14">
      <nav aria-label="Primary" className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eaeaea] pb-4 text-[13px]">
        <Link
          href="/"
          className="font-semibold tracking-[-0.02em] text-[#171717] transition hover:text-[#444444]"
        >
          Post-Quantum Ready
        </Link>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#666666]">
          <Link href="/docs" className="transition hover:text-[#171717]">
            Docs &amp; MCP
          </Link>
          <Link href="/code" className="transition hover:text-[#171717]">
            Code scanner
          </Link>
          <Link href="/methodology" className="transition hover:text-[#171717]">
            Methodology
          </Link>
          <Link href="/research" className="transition hover:text-[#171717]">
            Deadlines
          </Link>
          <Link href="/about" className="transition hover:text-[#171717]">
            About
          </Link>
          <Link href="/contact" className="transition hover:text-[#171717]">
            Contact
          </Link>
          <Link href="/privacy" className="transition hover:text-[#171717]">
            Privacy
          </Link>
        </div>
      </nav>

      <main className="flex-1 pt-8 sm:pt-10">
        <header>
          <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.03em] text-[#171717] sm:text-[34px]">
            {title}
          </h1>
          <p className="mt-3 text-[15px] leading-[1.6] text-[#666666]">{subtitle}</p>
        </header>

        <div className="mt-8 space-y-8 text-[14px] leading-[1.7] text-[#333333]">{children}</div>
      </main>

      <footer className="mt-12 border-t border-[#eaeaea] pt-6 text-[13px] text-[#666666]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/" className="transition hover:text-[#171717]">
              Scanner
            </Link>
            <Link href="/docs" className="transition hover:text-[#171717]">
              Docs &amp; MCP
            </Link>
            <Link href="/code" className="transition hover:text-[#171717]">
            Code scanner
          </Link>
          <Link href="/methodology" className="transition hover:text-[#171717]">
              Methodology
            </Link>
            <Link href="/research" className="transition hover:text-[#171717]">
              Deadlines
            </Link>
            <Link href="/about" className="transition hover:text-[#171717]">
              About
            </Link>
            <Link href="/contact" className="transition hover:text-[#171717]">
              Contact
            </Link>
            <Link href="/privacy" className="transition hover:text-[#171717]">
              Privacy
            </Link>
          </div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[#333333] underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717]"
          >
            MIT on GitHub
          </a>
        </div>
      </footer>
    </div>
  );
}
