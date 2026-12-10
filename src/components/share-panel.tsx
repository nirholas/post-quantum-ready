"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import type { SiteScoreReport } from "@/lib/scoring";

type SnippetId = "markdown" | "html" | "iframe";

const SNIPPET_LABELS: Record<SnippetId, string> = {
  markdown: "README badge",
  html: "HTML badge",
  iframe: "Embed card",
};

const btn =
  "inline-flex items-center gap-1.5 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-[12px] text-[#4d4d4d] transition hover:border-[#a3a3a3] hover:text-[#171717] active:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a7f53] disabled:opacity-50";

// Everything a visitor needs to spread a result: one-click posts, the social card as a PNG,
// and copy-ready badge and iframe snippets for READMEs, docs and blogs.
export function SharePanel({ report }: { report: SiteScoreReport }) {
  const [snippet, setSnippet] = useState<SnippetId>("markdown");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const origin = typeof window === "undefined" ? "https://postquantumready.dev" : window.location.origin;
  const d = encodeURIComponent(report.domain);
  const reportUrl = `${origin}/${d}`;
  const imageUrl = `${origin}/og/${d}`;
  const badgeUrl = `${origin}/api/v1/badge?domain=${d}`;
  const text = `${report.domain} scored ${report.grade} (${report.overallScore}/100) on post-quantum readiness. Is your site ready for quantum computers?`;
  const enc = encodeURIComponent;

  const targets = [
    { name: "X", href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(reportUrl)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(reportUrl)}` },
    { name: "Bluesky", href: `https://bsky.app/intent/compose?text=${enc(`${text} ${reportUrl}`)}` },
    { name: "Reddit", href: `https://www.reddit.com/submit?url=${enc(reportUrl)}&title=${enc(text)}` },
    { name: "Hacker News", href: `https://news.ycombinator.com/submitlink?u=${enc(reportUrl)}&t=${enc(text)}` },
  ];

  const snippets: Record<SnippetId, string> = {
    markdown: `[![post-quantum](${badgeUrl})](${reportUrl})`,
    html: `<a href="${reportUrl}"><img src="${badgeUrl}" alt="post-quantum readiness: ${report.grade}" height="20"></a>`,
    iframe: `<iframe src="${origin}/embed/${d}" width="380" height="170" style="border:0" loading="lazy" title="Post-quantum readiness of ${report.domain}"></iframe>`,
  };

  const fetchImage = async (): Promise<File> => {
    const res = await fetch(imageUrl);
    if (!res.ok) throw new Error(`Image request failed (${res.status})`);
    const blob = await res.blob();
    return new File([blob], `${report.domain}-post-quantum.png`, { type: blob.type || "image/png" });
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? `${err.message}. Try again, or right-click the card preview to save it.` : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    run(async () => {
      const file = await fetchImage();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    });

  const nativeShare = () =>
    run(async () => {
      const file = await fetchImage();
      const data: ShareData = { title: "Post-Quantum Ready", text, url: reportUrl };
      if (navigator.canShare?.({ files: [file] })) data.files = [file];
      await navigator.share(data);
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippets[snippet]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access was blocked. Select the snippet and copy it manually.");
    }
  };

  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <section aria-label="Share this result" className="mt-6 rounded-xl border border-[#e5e5e5] p-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        <a href={imageUrl} target="_blank" rel="noreferrer" className="block shrink-0 sm:w-56">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={`Social card: ${report.domain} graded ${report.grade}`}
            width={1200}
            height={630}
            loading="lazy"
            className="aspect-[1200/630] w-full rounded-md border border-[#e5e5e5] bg-[#f5f5f5] object-cover"
          />
        </a>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[#171717]">Share this result</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {targets.map((t) => (
              <a key={t.name} href={t.href} target="_blank" rel="noopener noreferrer" className={btn}>
                {t.name}
              </a>
            ))}
            {canNativeShare && (
              <button type="button" onClick={nativeShare} disabled={busy} className={btn}>
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
            )}
            <button type="button" onClick={download} disabled={busy} className={btn}>
              <Download className="h-3.5 w-3.5" /> Download image
            </button>
          </div>

          <div className="mt-4 flex gap-1" role="tablist" aria-label="Embed snippets">
            {(Object.keys(SNIPPET_LABELS) as SnippetId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={snippet === id}
                onClick={() => {
                  setSnippet(id);
                  setCopied(false);
                }}
                className={`rounded-md px-2 py-1 text-[12px] transition focus-visible:outline-2 focus-visible:outline-[#0a7f53] ${
                  snippet === id ? "bg-[#171717] text-white" : "text-[#666666] hover:bg-[#f5f5f5] hover:text-[#171717]"
                }`}
              >
                {SNIPPET_LABELS[id]}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-start gap-2 rounded-md bg-[#fafafa] p-2">
            <code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-[1.6] text-[#4d4d4d]">
              {snippets[snippet]}
            </code>
            <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy snippet"} className={btn}>
              {copied ? <Check className="h-3.5 w-3.5 text-[#0a7f53]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          {snippet === "markdown" && (
            <p className="mt-1.5 text-[11px] text-[#666666]">Paste into your GitHub README. The grade refreshes hourly.</p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-[12px] text-[#b42318]">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
