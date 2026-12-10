"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ACTION_TEXT, CLASS_LABELS, type CodeAction, type CodeClass, type FileHit } from "@/lib/code-scan";

interface RepoReport {
  repo: string;
  ref: string;
  scannedAt: string;
  files: number;
  action: CodeAction;
  counts: Record<string, number>;
  score: number;
  grade: string;
  hits: FileHit[];
  truncated: boolean;
}

interface Problem {
  title: string;
  detail: string;
  resolution?: string;
}

const CLASS_ORDER: CodeClass[] = ["kex", "tls", "runtime", "sym", "sig", "chain"];
const ACTION_STYLE: Record<CodeAction, string> = {
  fix: "border-[#f5c2c0] bg-[#fef3f2] text-[#b42318]",
  plan: "border-[#f7dfa5] bg-[#fffaeb] text-[#93370d]",
  "chain-only": "border-[#d6dae1] bg-[#f6f7f9] text-[#344054]",
  none: "border-[#a6e3c6] bg-[#ecfdf3] text-[#0a7f53]",
};

export function CodeScanner() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<RepoReport | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const run = async (raw: string) => {
    const [repo, ref] = raw.trim().split("#");
    if (!repo) return;
    setLoading(true);
    setProblem(null);
    setReport(null);
    const params = new URLSearchParams({ repo });
    if (ref) params.set("ref", ref);
    try {
      const res = await fetch(`/api/v1/scan-repo?${params}`, { headers: { Accept: "application/json" } });
      const body = await res.json();
      if (!res.ok) {
        setProblem({ title: body.title ?? "Scan failed", detail: body.detail ?? `HTTP ${res.status}`, resolution: body.resolution });
      } else {
        setReport(body as RepoReport);
        const url = new URL(window.location.href);
        url.searchParams.set("repo", ref ? `${repo}#${ref}` : repo);
        window.history.replaceState(null, "", url);
      }
    } catch {
      setProblem({ title: "Network error", detail: "The scan request did not complete.", resolution: "Check your connection and try again." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("repo");
    if (initial) {
      setInput(initial);
      void run(initial);
    }
  }, []);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(input);
  };

  const live = report?.hits.filter((h) => !h.allowed) ?? [];

  return (
    <div>
      <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row" role="search" aria-label="Scan a GitHub repository">
        <label htmlFor="repo-input" className="sr-only">
          GitHub repository
        </label>
        <input
          id="repo-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="owner/repo or github.com URL (add #branch for a ref)"
          autoComplete="off"
          spellCheck={false}
          className="h-11 flex-1 rounded-md border border-[#d4d4d4] bg-white px-3 font-mono text-[14px] text-[#171717] outline-none transition placeholder:text-[#a3a3a3] hover:border-[#a3a3a3] focus:border-[#171717] focus:ring-2 focus:ring-[#171717]/10"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="h-11 rounded-md bg-[#171717] px-5 text-[14px] font-medium text-white transition hover:bg-[#333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717] focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Scanning..." : "Scan code"}
        </button>
      </form>
      <p className="mt-2 text-[12px] text-[#737373]">
        Public repositories only, nothing is stored. For private code run{" "}
        <code className="font-mono text-[#171717]">npx post-quantum-ready code .</code> locally.
      </p>

      {loading && (
        <div className="mt-6 space-y-3" aria-busy="true" aria-label="Scanning repository">
          <div className="h-16 animate-pulse rounded-md bg-[#f2f2f2]" />
          <div className="h-5 w-2/3 animate-pulse rounded bg-[#f2f2f2]" />
          <div className="h-5 w-1/2 animate-pulse rounded bg-[#f2f2f2]" />
        </div>
      )}

      {problem && (
        <div role="alert" data-testid="scan-error" className="mt-6 rounded-md border border-[#f5c2c0] bg-[#fef3f2] p-4 text-[14px]">
          <p className="font-medium text-[#b42318]">{problem.title}</p>
          <p className="mt-1 text-[#7a271a]">{problem.detail}</p>
          {problem.resolution && <p className="mt-1 text-[#7a271a]">{problem.resolution}</p>}
        </div>
      )}

      {report && (
        <section className="mt-6" aria-label={`Results for ${report.repo}`}>
          <div className={`rounded-md border p-4 ${ACTION_STYLE[report.action]}`}>
            <div className="flex items-start justify-between gap-4">
              <p className="text-[15px] font-semibold">
                {report.repo}
                <span className="font-normal opacity-70">@{report.ref}</span>
              </p>
              <p className="shrink-0 text-right" data-testid="code-grade" aria-label={`Grade ${report.grade}, ${report.score} out of 100`}>
                <span className="text-[22px] font-semibold leading-none">{report.grade}</span>
                <span className="ml-1.5 text-[12px] opacity-80">{report.score}/100</span>
              </p>
            </div>
            <p className="mt-1 text-[14px]">{ACTION_TEXT[report.action]}</p>
            <p className="mt-2 text-[12px] opacity-80">
              {report.files} source and config files scanned{report.truncated ? " (file limit reached, partial scan)" : ""}
              {report.counts.allowed ? `, ${report.counts.allowed} marked pq-allow` : ""}.
            </p>
          </div>

          {live.length === 0 && (
            <p className="mt-4 text-[14px] text-[#525252]">
              No quantum-vulnerable cryptography in this repository&apos;s own code. Check the site it serves on the{" "}
              <a href="/" className="font-medium text-[#171717] underline underline-offset-2 hover:text-[#0a7f53]">
                TLS scanner
              </a>
              .
            </p>
          )}

          {CLASS_ORDER.map((cls) => {
            const hits = live.filter((h) => h.cls === cls);
            if (!hits.length) return null;
            return (
              <details key={cls} open={hits.length <= 25} className="group mt-4 rounded-md border border-[#eaeaea]">
                <summary className="cursor-pointer select-none px-4 py-3 text-[14px] font-medium text-[#171717] transition hover:bg-[#fafafa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#171717]">
                  {CLASS_LABELS[cls]} <span className="font-normal text-[#737373]">({hits.length})</span>
                </summary>
                <ul className="divide-y divide-[#f0f0f0] border-t border-[#eaeaea]">
                  {hits.map((h, i) => (
                    <li key={`${h.file}:${h.line}:${h.rule}:${i}`} className="px-4 py-2.5">
                      <a
                        href={`https://github.com/${report.repo}/blob/${report.ref}/${h.file}#L${h.line}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[12px] text-[#0a7f53] hover:underline focus-visible:underline focus-visible:outline-none"
                      >
                        {h.file}:{h.line}
                      </a>
                      <p className="mt-0.5 text-[13px] text-[#404040]">{h.note}</p>
                      <pre className="mt-1 overflow-x-auto rounded bg-[#fafafa] px-2 py-1 font-mono text-[12px] text-[#525252]">{h.text}</pre>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}

          <div className="mt-6 rounded-md border border-[#eaeaea] bg-[#fafafa] p-4 text-[13px] text-[#525252]">
            <p className="font-medium text-[#171717]">Gate it in CI</p>
            <pre className="mt-2 overflow-x-auto font-mono text-[12px] text-[#171717]">npx post-quantum-ready code .   # exits 1 when fixes are needed</pre>
            <p className="mt-2">
              Mark a deliberate exception with <code className="font-mono">pq-allow: reason</code> on the line, or{" "}
              <code className="font-mono">pq-allow-file: reason</code> in the first five lines of a file.
            </p>
          </div>
        </section>
      )}

      {!report && !problem && !loading && (
        <p className="mt-6 text-[14px] text-[#525252]">
          Try{" "}
          {["nirholas/post-quantum-ready", "expressjs/express", "psf/requests"].map((r, i) => (
            <span key={r}>
              {i > 0 && ", "}
              <button
                type="button"
                onClick={() => {
                  setInput(r);
                  void run(r);
                }}
                className="font-mono text-[13px] text-[#171717] underline underline-offset-2 transition hover:text-[#0a7f53] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#171717]"
              >
                {r}
              </button>
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}
