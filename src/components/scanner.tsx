"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Loader2 } from "lucide-react";
import { SharePanel } from "@/components/share-panel";
import type { PillarStatus, SiteScoreReport } from "@/lib/scoring";
import { MCP_URL, UPSTREAM_REPO_URL } from "@/lib/site-content";
import { ProviderMark } from "@/components/provider-logo";

type McpAgentId = "npx" | "claude-code" | "codex" | "cursor" | "url";

const MCP_AGENTS: { id: McpAgentId; label: string; snippet: string; multiline?: boolean }[] = [
  {
    id: "claude-code",
    label: "Claude Code",
    snippet: `claude mcp add --transport http post-quantum-ready ${MCP_URL}`,
  },
  {
    id: "npx",
    label: "Local (npx)",
    snippet: "npx -y post-quantum-ready mcp",
  },
  {
    id: "codex",
    label: "Codex",
    snippet: `codex mcp add post-quantum-ready --url ${MCP_URL}`,
  },
  {
    id: "cursor",
    label: "Cursor / JSON",
    multiline: true,
    snippet: JSON.stringify(
      {
        mcpServers: {
          "post-quantum-ready": {
            type: "http",
            url: MCP_URL,
          },
        },
      },
      null,
      2
    ),
  },
  {
    id: "url",
    label: "Endpoint URL",
    snippet: MCP_URL,
  },
];

function SourceLink({ href, children }: { href: string; children: string }) {
  const lastSpace = children.lastIndexOf(" ");
  const leading = lastSpace >= 0 ? children.slice(0, lastSpace + 1) : "";
  const trailing = lastSpace >= 0 ? children.slice(lastSpace + 1) : children;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group font-medium text-[#666666] underline decoration-[#dcdcdc] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
    >
      {leading}
      <span className="whitespace-nowrap">
        {trailing}
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          fill="none"
          className="ml-0.5 inline-block h-[10px] w-[10px] -translate-y-[1px] text-[#a3a3a3] transition group-hover:text-[#171717]"
        >
          <path
            d="M3.5 8.5L8.5 3.5M4.25 3.5H8.5V7.75"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </a>
  );
}

const PRESET_DOMAINS = [
  "three.ws",
  "github.com",
  "amazon.com",
  "apple.com",
  "cloudflare.com",
  "chase.com",
  "citi.com",
  "google.com",
];

const AUTHORITY_LINKS: { phrase: string; url: string }[] = [
  {
    phrase: "X25519MLKEM768",
    url: "https://en.wikipedia.org/wiki/Transport_Layer_Security#Post-quantum_key_exchange",
  },
  {
    phrase: "SecP256r1MLKEM768",
    url: "https://en.wikipedia.org/wiki/Transport_Layer_Security#Post-quantum_key_exchange",
  },
  {
    phrase: "SecP384r1MLKEM1024",
    url: "https://en.wikipedia.org/wiki/Transport_Layer_Security#Post-quantum_key_exchange",
  },
  {
    phrase: "Chrome stops trusting P-256 CA keys",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome stopped trusting P-256 CA keys",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome stops trusting P-256 CAs",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome stopped trusting P-256 CAs",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome stops trusting",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome stopped trusting",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Chrome's March 15, 2027 distrust deadline",
    url: "https://blog.google/security/keeping-https-connections-safe-in-chrome/",
  },
  {
    phrase: "Apple blocks P-256 CA keys",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple blocked P-256 CA keys",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple blocks P-256 CAs",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple blocked P-256 CAs",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple blocks",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple blocked",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple's P-256 CA block",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "Apple Root Program Policy v2.1",
    url: "https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62",
  },
  {
    phrase: "The NSA advisory",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "the NSA advisory",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "NSA interim PKI guidance",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "NSA interim guidance",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "NSA guidance",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "independent analysis",
    url: "https://words.filippo.io/nsa-advisory/",
  },
  {
    phrase: "Merkle Tree Certificates",
    url: "https://blog.google/security/cultivating-a-robust-and-efficient-quantum-safe-https/",
  },
  {
    phrase: "RFC 10024",
    url: "https://www.rfc-editor.org/info/rfc10024/",
  },
  {
    phrase: "RFC 8996",
    url: "https://www.rfc-editor.org/info/rfc8996/",
  },
  {
    phrase: "CA/Browser Forum",
    url: "https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/",
  },
  {
    phrase: "CNSA 1.0",
    url: "https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF",
  },
  {
    phrase: "final NIST standard",
    url: "https://csrc.nist.gov/pubs/fips/203/final",
  },
  {
    phrase: "steps below",
    url: "#next-steps",
  },
];

const AUTHORITY_REGEX = new RegExp(
  `(${AUTHORITY_LINKS.map((item) => item.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
  "g"
);

const AUTHORITY_URL_MAP = new Map(AUTHORITY_LINKS.map((item) => [item.phrase, item.url]));

function LinkedCopy({ text }: { text: string }) {
  const parts = text.split(AUTHORITY_REGEX);
  return (
    <>
      {parts.map((part, idx) => {
        const url = AUTHORITY_URL_MAP.get(part);
        if (!url) return <Fragment key={idx}>{part}</Fragment>;
        const isHash = url.startsWith("#");
        return (
          <a
            key={idx}
            href={url}
            target={isHash ? undefined : "_blank"}
            rel={isHash ? undefined : "noreferrer"}
            className="underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
          >
            {part}
          </a>
        );
      })}
    </>
  );
}

function gradeColor(grade: SiteScoreReport["grade"]) {
  if (grade.startsWith("A")) return "text-[#0a7f53]";
  if (grade === "C") return "text-[#b45309]";
  if (grade === "D" || grade === "F") return "text-[#cb2431]";
  return "text-[#171717]";
}

function barColor(status: PillarStatus) {
  if (status === "post-quantum") return "bg-[#0a7f53]";
  if (status === "weak") return "bg-[#cb2431]";
  if (status === "interim") return "bg-[#171717]";
  return "bg-[#b45309]";
}

function statusTextColor(status: PillarStatus) {
  if (status === "post-quantum") return "text-[#0a7f53]";
  if (status === "weak") return "text-[#cb2431]";
  if (status === "interim") return "text-[#666666]";
  return "text-[#b45309]";
}

function dotColor(status: "pass" | "info" | "warn" | "fail") {
  switch (status) {
    case "pass":
      return "bg-[#0a7f53]";
    case "info":
      return "bg-[#a3a3a3]";
    case "warn":
      return "bg-[#b45309]";
    case "fail":
      return "bg-[#cb2431]";
  }
}

const CLIENT_REPORT_CACHE = new Map<string, SiteScoreReport>();

function parseDomainFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const pathname = window.location.pathname;
  if (pathname && pathname !== "/") {
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 1) {
      try {
        const decoded = decodeURIComponent(segments[0]).trim().toLowerCase();
        if (decoded && decoded.includes(".")) return decoded;
      } catch {
        return null;
      }
    }
    return null;
  }
  const q = new URLSearchParams(window.location.search).get("domain")?.trim();
  return q ? q.toLowerCase().replace(/^https?:\/\//, "").split("/")[0] : null;
}

export function Scanner({
  initialDomain,
  initialReport = null,
}: {
  initialDomain?: string;
  initialReport?: SiteScoreReport | null;
}) {
  if (initialReport) {
    CLIENT_REPORT_CACHE.set(initialReport.domain.toLowerCase(), initialReport);
  }
  const [loading, setLoading] = useState(Boolean(initialDomain && !initialReport));
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SiteScoreReport | null>(initialReport);
  const [copied, setCopied] = useState(false);
  const [mcpAgent, setMcpAgent] = useState<McpAgentId>("claude-code");
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [showWatermark, setShowWatermark] = useState(false);
  const [showMaxTooltip, setShowMaxTooltip] = useState(false);
  const [activeChangelogId, setActiveChangelogId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const watermarkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metaHeldRef = useRef(false);
  const lastMetaTsRef = useRef(0);
  const motionTrailRef = useRef<{ x: number; y: number; t: number }[]>([]);

  const flashWatermark = useCallback((durationMs = 4500) => {
    setShowWatermark(true);
    if (watermarkTimerRef.current) {
      clearTimeout(watermarkTimerRef.current);
    }
    watermarkTimerRef.current = setTimeout(() => {
      if (!metaHeldRef.current) {
        setShowWatermark(false);
      }
    }, durationMs);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Meta" || e.metaKey || e.key === "PrintScreen") {
        if (e.key === "Meta") metaHeldRef.current = true;
        lastMetaTsRef.current = performance.now();
        flashWatermark(5500);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Meta") {
        metaHeldRef.current = false;
        flashWatermark(2500);
      }
    };
    const onBlur = () => {
      // macOS Cmd+Shift+4/5 blurs the browser right after Meta is pressed
      if (metaHeldRef.current || performance.now() - lastMetaTsRef.current < 1500) {
        metaHeldRef.current = false;
        flashWatermark(6000);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      const trail = motionTrailRef.current;
      trail.push({ x: e.clientX, y: e.clientY, t: now });
      // Keep ~1.4s of recent pointer motion
      while (trail.length > 0 && now - trail[0].t > 1400) {
        trail.shift();
      }
      if (trail.length < 8) return;

      const start = trail[0];
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);

      // Require a wide, deliberate straight diagonal sweep matching a full-card screenshot box
      if (adx >= 320 && ady >= 180) {
        const slope = ady / adx;
        if (slope >= 0.3 && slope <= 2.2) {
          let pathLen = 0;
          for (let i = 1; i < trail.length; i++) {
            pathLen += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y);
          }
          const netDist = Math.hypot(dx, dy);
          if (pathLen > 0 && netDist / pathLen >= 0.85) {
            flashWatermark(4500);
            motionTrailRef.current = [];
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointermove", onPointerMove);
      if (watermarkTimerRef.current) clearTimeout(watermarkTimerRef.current);
    };
  }, [flashWatermark]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncHash = () => {
      const raw = window.location.hash.replace(/^#/, "");
      setActiveChangelogId(raw.startsWith("changelog-") ? raw : null);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const resetToHome = useCallback((pushHistory: boolean) => {
    abortRef.current?.abort();
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    setReport(null);
    setError(null);
    setLoading(false);
    setCopied(false);
    setShowMaxTooltip(false);
    if (typeof window !== "undefined") {
      if (pushHistory && (window.location.pathname !== "/" || window.location.hash)) {
        window.history.pushState(null, "", "/");
        setActiveChangelogId(null);
      }
      document.title = "Post-Quantum Ready";
      if (pushHistory && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }
  }, []);

  const runCheck = useCallback(
    async (targetDomain: string, historyMode: "push" | "replace" | "none" = "push") => {
      const trimmed = targetDomain.trim();
      if (!trimmed) return;

      const clean = trimmed
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0];

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (inputRef.current) {
        inputRef.current.value = clean || trimmed;
      }

      if (historyMode !== "none" && typeof window !== "undefined" && clean) {
        const nextPath = `/${encodeURIComponent(clean)}`;
        if (historyMode === "push" && window.location.pathname !== nextPath) {
          window.history.pushState(null, "", nextPath);
        } else if (
          historyMode === "replace" &&
          (window.location.pathname !== nextPath || window.location.search)
        ) {
          window.history.replaceState(null, "", nextPath);
        }
        document.title = `${clean} - Post-Quantum Ready`;
      }

      // Instant restore when navigating back/forward to a previously scanned domain
      if (historyMode === "none" && clean) {
        const memCached = CLIENT_REPORT_CACHE.get(clean);
        if (memCached) {
          setReport(memCached);
          setError(null);
          setLoading(false);
          setShowMaxTooltip(false);
          if (typeof document !== "undefined") {
            document.title = `${memCached.domain} - Post-Quantum Ready`;
          }
          return;
        }
      }

      setLoading(true);
      setError(null);
      setShowMaxTooltip(false);

      try {
        const res = await fetch("/api/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domain: trimmed }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to scan this domain.");
        }
        const nextReport = data as SiteScoreReport;
        CLIENT_REPORT_CACHE.set(nextReport.domain.toLowerCase(), nextReport);
        if (clean) {
          CLIENT_REPORT_CACHE.set(clean, nextReport);
        }
        setReport(nextReport);
        if (typeof document !== "undefined") {
          document.title = `${nextReport.domain} - Post-Quantum Ready`;
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setReport(null);
        setError(err instanceof Error ? err.message : "Failed to inspect domain.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const el = inputRef.current;
    // Desktop-only autofocus fallback (handles SPA/bfcache restores where the pre-hydration script did not run)
    const active = document.activeElement;
    if (
      el &&
      typeof window !== "undefined" &&
      !window.location.hash &&
      window.matchMedia?.("(hover: hover) and (pointer: fine)").matches &&
      (!active || active === document.body || active === document.documentElement)
    ) {
      el.focus({ preventScroll: true });
      if (el.value) {
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }

    // Support both /<domain> (ISR) and legacy /?domain=<domain> links without forcing SSR on /
    const queryDomain =
      !initialDomain && typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("domain")?.trim()
        : undefined;
    const autoDomain = initialDomain || queryDomain;

    // If the user already typed a different domain before hydration, do not clobber it with initialDomain
    const currentValue = el?.value.trim() ?? "";
    if (autoDomain && (!currentValue || currentValue === autoDomain.trim())) {
      if (!initialReport) {
        void runCheck(autoDomain, queryDomain ? "replace" : "none");
      }
    } else if (initialDomain) {
      setLoading(false);
    } else {
      // Returned to / via Next.js router back/forward navigation
      setReport(null);
      setError(null);
      setLoading(false);
      if (el && el.value) {
        el.value = "";
      }
      if (typeof document !== "undefined") {
        document.title = "Post-Quantum Ready";
      }
    }
  }, [initialDomain, initialReport, runCheck]);

  useEffect(() => {
    const onPopState = () => {
      const nextDomain = parseDomainFromLocation();
      if (!nextDomain) {
        resetToHome(false);
      } else {
        void runCheck(nextDomain, "none");
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [resetToHome, runCheck]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawValue = inputRef.current?.value ?? "";
    if (!rawValue.trim()) {
      inputRef.current?.focus();
      return;
    }
    void runCheck(rawValue, "push");
  };

  const handleCopyShare = async () => {
    if (!report || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/${encodeURIComponent(report.domain)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const activeMcpAgent = MCP_AGENTS.find((a) => a.id === mcpAgent) ?? MCP_AGENTS[0];

  const handleCopyMcp = async (value: string) => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleReset = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    resetToHome(true);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pt-6 pb-10 sm:px-6 sm:pt-20 sm:pb-12">
      {/* Centered Hero */}
      <header className="mx-auto w-full text-center">
        <h1 className="whitespace-nowrap text-[clamp(20px,5.3vw,44px)] leading-[1.15] font-semibold tracking-[-0.03em] text-[#171717]">
          <a
            href="/"
            onClick={handleReset}
            className="text-inherit no-underline hover:no-underline focus:outline-none"
          >
            Post-Quantum Ready
          </a>
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-balance text-[14px] leading-[1.55] text-[#666666] sm:mt-4 sm:text-[15px] sm:leading-[1.6]">
          Superintelligence is challenging cryptography. Check if your website traffic is protected
          from state-of-the-art quantum attacks.
        </p>

        {/* Centered Search Input */}
        <form
          action="/"
          method="get"
          onSubmit={handleSubmit}
          className="mx-auto mt-4 flex max-w-xl flex-col gap-2 sm:mt-8 sm:flex-row"
        >
          <input
            ref={inputRef}
            id="domain-input"
            name="domain"
            type="text"
            defaultValue={initialDomain ?? ""}
            placeholder="example.com"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            enterKeyHint="go"
            aria-label="Website domain"
            className="h-11 w-full appearance-none rounded-md border border-[#e5e5e5] bg-white px-3.5 font-mono text-[16px] text-[#171717] outline-none transition placeholder:text-[#a3a3a3] focus:border-[#171717] sm:flex-1 sm:text-[14px]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-md bg-[#171717] px-4 text-[14px] font-medium text-white transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-40 sm:w-32"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking
              </>
            ) : (
              "Check"
            )}
          </button>
        </form>

        {/* Minimal Preset Links */}
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[13px] text-[#666666] sm:mt-4 sm:gap-x-3.5 sm:gap-y-1">
          {PRESET_DOMAINS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void runCheck(d)}
              className="whitespace-nowrap py-1 font-mono text-[12px] text-[#666666] underline-offset-4 transition hover:text-[#171717] hover:underline"
            >
              {d}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Slot (flex-1 keeps footer anchored consistently without jumping) */}
      <div className="w-full flex-1">
        {/* Error */}
        {error && (
          <div className="mt-6 w-full border-t border-[#eaeaea] pt-6 text-center sm:mt-14 sm:pt-10">
            <p className="text-[14px] font-medium text-[#cb2431]">Unable to inspect domain</p>
            <p className="mt-1 text-[14px] text-[#666666]">{error}</p>
          </div>
        )}

        {/* Loading (first scan) */}
        {loading && !report && (
          <div className="mt-6 w-full border-t border-[#eaeaea] pt-8 text-center sm:mt-14 sm:pt-10">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#666666]" />
            <p className="mt-3 text-[14px] text-[#666666]">
              Running live TLS 1.3 handshake and inspecting certificate chain
            </p>
          </div>
        )}

        {/* Homepage Info: MCP Server, What We Check & Changelog */}
        {!report && !loading && !error && (
          <div className="mt-6 space-y-8 border-t border-[#eaeaea] pt-6 sm:mt-14 sm:space-y-10 sm:pt-8">
            <section aria-labelledby="mcp-server-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="mcp-server-heading"
                  className="text-[11px] font-medium tracking-[0.04em] uppercase text-[#8f8f8f]"
                >
                  MCP Server &amp; Agent Access
                </h2>
                <div className="flex items-center gap-3 text-[12px] text-[#666666]">
                  <div className="relative inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[#666666] transition hover:bg-[#f5f5f5] hover:text-[#171717] focus-within:bg-[#f5f5f5] focus-within:text-[#171717]">
                    <span className="font-mono text-[12px]">{activeMcpAgent.label}</span>
                    <ChevronDown aria-hidden="true" className="h-3 w-3 text-[#8f8f8f]" />
                    <select
                      aria-label="Select MCP client"
                      value={mcpAgent}
                      onChange={(e) => {
                        setMcpAgent(e.target.value as McpAgentId);
                        setCopiedMcp(false);
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0"
                    >
                      {MCP_AGENTS.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span aria-hidden="true" className="text-[#e0e0e0]">
                    /
                  </span>
                  <Link
                    href="/docs"
                    className="text-[#666666] underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
                  >
                    Docs &amp; OpenAPI
                  </Link>
                </div>
              </div>
              <p className="mt-2.5 text-[13px] leading-[1.6] text-[#666666]">
                Check any domain from Claude Code, Codex, Cursor, VS Code, Gemini CLI or any MCP
                client, remote over Streamable HTTP or local with npx. Public, read-only, no API key.
                Tools:{" "}
                <code className="font-mono text-[12px] text-[#171717]">check_domain</code>,{" "}
                <code className="font-mono text-[12px] text-[#171717]">get_pq_deadlines</code>,{" "}
                <code className="font-mono text-[12px] text-[#171717]">scan_repository</code>,{" "}
                <code className="font-mono text-[12px] text-[#171717]">scan_source</code>,{" "}
                <code className="font-mono text-[12px] text-[#171717]">get_scoring_methodology</code> and{" "}
                <code className="font-mono text-[12px] text-[#171717]">get_developer_docs</code>.
              </p>

              <div className="mt-3 flex items-start justify-between gap-2 rounded-md border border-[#eaeaea] bg-[#fafafa] px-3 py-2">
                {activeMcpAgent.multiline ? (
                  <pre className="min-w-0 flex-1 overflow-x-auto font-mono text-[12px] leading-[1.55] text-[#171717]">
                    <code>{activeMcpAgent.snippet}</code>
                  </pre>
                ) : (
                  <code className="min-w-0 flex-1 self-center truncate font-mono text-[12px] text-[#171717]">
                    {activeMcpAgent.snippet}
                  </code>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyMcp(activeMcpAgent.snippet)}
                  aria-label={copiedMcp ? "Copied" : "Copy"}
                  title={copiedMcp ? "Copied" : "Copy"}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#666666] transition hover:bg-[#efefef] hover:text-[#171717]"
                >
                  {copiedMcp ? (
                    <Check className="h-3.5 w-3.5 text-[#0a7f53]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </section>

            <section aria-labelledby="what-we-check-heading" className="border-t border-[#eaeaea] pt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="what-we-check-heading"
                  className="text-[11px] font-medium tracking-[0.04em] uppercase text-[#8f8f8f]"
                >
                  What we check
                </h2>
                <Link
                  href="/methodology"
                  className="text-[12px] text-[#666666] underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
                >
                  Full methodology
                </Link>
              </div>
              <div className="mt-3 grid gap-5 sm:grid-cols-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#171717]">
                    Traffic Encryption (60 pts)
                  </h3>
                  <p className="mt-1 text-[12px] leading-[1.6] text-[#666666] sm:text-[13px]">
                    Tests live TLS 1.3 handshakes for hybrid post-quantum key exchange (
                    <code className="font-mono text-[12px] text-[#333333]">X25519MLKEM768</code>),
                    plus TLS 1.0/1.1 fallbacks and static RSA.
                  </p>
                </div>
                <div>
                  <h3 className="text-[13px] font-semibold text-[#171717]">
                    Certificates (40 pts)
                  </h3>
                  <p className="mt-1 text-[12px] leading-[1.6] text-[#666666] sm:text-[13px]">
                    Checks the full X.509 chain for key strength, rotation lifetime, and ECDSA P-256
                    CAs losing Chrome and Apple trust on March 15, 2027.
                  </p>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="why-important-heading"
              className="border-t border-[#eaeaea] pt-6"
            >
              <h2
                id="why-important-heading"
                className="text-[11px] font-medium tracking-[0.04em] uppercase text-[#8f8f8f]"
              >
                Why this is important
              </h2>
              <div className="mt-3 grid gap-5 sm:grid-cols-3">
                <div>
                  <h3 className="text-[13px] font-semibold text-[#171717]">
                    Harvest now, decrypt later
                  </h3>
                  <p className="mt-1 text-[12px] leading-[1.6] text-[#666666] sm:text-[13px]">
                    Traffic <strong className="font-semibold text-[#666666]">recorded today</strong>{" "}
                    can be decrypted later without{" "}
                    <SourceLink href="https://www.rfc-editor.org/info/rfc10024/">ML-KEM</SourceLink>{" "}
                    (per{" "}
                    <SourceLink href="https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF">
                      NSA guidance
                    </SourceLink>
                    ).
                  </p>
                </div>
                <div>
                  <h3 className="text-[13px] font-semibold text-[#171717]">
                    P-256 CA trust cutoff
                  </h3>
                  <p className="mt-1 text-[12px] leading-[1.6] text-[#666666] sm:text-[13px]">
                    Starting <strong className="font-semibold text-[#666666]">March 15, 2027</strong>
                    ,{" "}
                    <SourceLink href="https://blog.google/security/keeping-https-connections-safe-in-chrome/">
                      Chrome
                    </SourceLink>{" "}
                    and{" "}
                    <SourceLink href="https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62">
                      Apple
                    </SourceLink>{" "}
                    distrust P-256 CA keys (Apple halts P-256 CA signing Jan 15).
                  </p>
                </div>
                <div>
                  <h3 className="text-[13px] font-semibold text-[#171717]">
                    Faster cert rotation
                  </h3>
                  <p className="mt-1 text-[12px] leading-[1.6] text-[#666666] sm:text-[13px]">
                    <SourceLink href="https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/">
                      Max cert lifetimes
                    </SourceLink>{" "}
                    drop to <strong className="font-semibold text-[#666666]">100 days</strong> in
                    2027 and <strong className="font-semibold text-[#666666]">47 days</strong> in
                    2029 ahead of{" "}
                    <SourceLink href="https://blog.google/security/cultivating-a-robust-and-efficient-quantum-safe-https/">
                      Merkle Tree Certs
                    </SourceLink>
                    .
                  </p>
                </div>
              </div>
            </section>

            <section
              id="changelog"
              aria-label="Changelog"
              className="scroll-mt-8 border-t border-[#eaeaea] pt-6"
            >
              <h2 className="text-[11px] font-medium tracking-[0.04em] uppercase text-[#8f8f8f]">
                Changelog
              </h2>
              <ul className="mt-2 space-y-0.5 text-[12px] leading-[1.5] text-[#666666] sm:mt-2.5 sm:space-y-1 sm:text-[13px] sm:leading-[1.55]">
                {(
                  [
                    {
                      id: "changelog-2026-12-10",
                      date: "2026-12-10",
                      content: (
                        <>
                          Added{" "}
                          <a
                            href="https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62"
                            target="_blank"
                            rel="noreferrer"
                            className="underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
                          >
                            Apple Root Program Policy v2.1
                          </a>{" "}
                          ECDSA P-256 CA deprecation milestones (sub-CA signing banned immediately,
                          subscriber signing banned Jan 15, 2027, all P-256 CAs blocked Mar 15, 2027
                          alongside Chrome) and policy-violation checks flagging P-256 sub-CAs or
                          subscriber certs issued past those dates.
                        </>
                      ),
                    },
                    {
                      id: "changelog-2026-12-04-mcp",
                      date: "2026-12-04",
                      content: (
                        <>
                          Shipped public Streamable HTTP{" "}
                          <Link
                            href="/docs"
                            className="underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
                          >
                            MCP server (/mcp)
                          </Link>
                          , versioned JSON API (/api/v1/check), OpenAPI spec, and Markdown
                          negotiation.
                        </>
                      ),
                    },
                    {
                      id: "changelog-2026-12-04-chrome-p256",
                      date: "2026-12-04",
                      content: (
                        <>
                          Demoted ECDSA P-256 CAs to 0/40 certificate points ahead of{" "}
                          <a
                            href="https://blog.google/security/keeping-https-connections-safe-in-chrome/"
                            target="_blank"
                            rel="noreferrer"
                            className="underline decoration-[#d4d4d4] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#171717]"
                          >
                            Chrome&apos;s March 15, 2027 distrust
                          </a>{" "}
                          and tightened P-256 leaf scoring.
                        </>
                      ),
                    },
                    {
                      id: "changelog-2026-12-03",
                      date: "2026-12-03",
                      content: (
                        <>
                          Launched live TLS 1.3 ML-KEM handshake probe and X.509 certificate chain
                          inspector.
                        </>
                      ),
                    },
                  ] as const
                ).map((entry) => {
                  const isActive = activeChangelogId === entry.id;
                  return (
                    <li
                      key={entry.id}
                      id={entry.id}
                      className={`group/row -mx-2 flex scroll-mt-12 flex-col gap-0.5 rounded-md px-2 py-1.5 transition-colors sm:flex-row sm:items-baseline sm:gap-3 target:bg-[#fef9c3] target:text-[#171717] target:[&_a]:decoration-[#ca8a04]/50 ${
                        isActive
                          ? "bg-[#fef9c3] text-[#171717] [&_a]:decoration-[#ca8a04]/50"
                          : ""
                      }`}
                    >
                      <a
                        href={`#${entry.id}`}
                        onClick={() => setActiveChangelogId(entry.id)}
                        aria-label={`Link to ${entry.date} changelog entry`}
                        className={`group/anchor shrink-0 font-mono text-[11px] tabular-nums transition sm:text-[12px] group-target/row:text-[#854d0e] ${
                          isActive
                            ? "text-[#854d0e]"
                            : "text-[#8f8f8f] hover:text-[#171717]"
                        }`}
                      >
                        <time dateTime={entry.date}>{entry.date}</time>
                        <span
                          aria-hidden="true"
                          className={`ml-1 transition-opacity group-target/row:opacity-75 ${
                            isActive
                              ? "opacity-75"
                              : "opacity-0 group-hover/anchor:opacity-60 group-focus-visible/anchor:opacity-60"
                          }`}
                        >
                          #
                        </span>
                      </a>
                      <span>{entry.content}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}

        {/* Results */}
        {report && (
          <div
            className={`mt-6 w-full border-t border-[#eaeaea] pt-5 transition-opacity duration-150 sm:mt-14 sm:pt-10 ${
              loading ? "opacity-50" : "opacity-100"
            }`}
          >
          {/* Top Answer & Score (score sits above summary on mobile so it stays above the fold) */}
          <section className="flex flex-col gap-3 sm:grid sm:grid-cols-[1fr_auto] sm:items-start sm:gap-x-8 sm:gap-y-0">
            <div className="min-w-0 sm:col-start-1 sm:row-start-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="font-mono text-[16px] font-medium text-[#171717]">
                  {report.domain}
                </h2>
                {report.provider && <ProviderMark provider={report.provider} />}
                <span className="font-mono text-[12px] text-[#8f8f8f]">
                  {report.resolvedIp} · {report.durationMs}ms
                </span>
              </div>

              <p
                className={`mt-1.5 text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] sm:mt-2 sm:text-[24px] ${
                  report.noActionNeeded ? "text-[#0a7f53]" : "text-[#171717]"
                }`}
              >
                {report.verdict}
              </p>
            </div>

            <div className="flex w-full shrink-0 items-end justify-between gap-4 sm:col-start-2 sm:row-start-1 sm:row-span-2 sm:w-auto sm:flex-col sm:items-end sm:gap-2">
              <div className="text-left sm:text-right">
                <div
                  aria-hidden={!showWatermark}
                  className={`mb-1 h-4 select-none pointer-events-none font-mono text-[12px] tracking-[-0.01em] text-[#666666] transition-opacity duration-150 ${
                    showWatermark ? "block opacity-100" : "hidden sm:block opacity-0"
                  }`}
                >
                  postquantumready.dev
                </div>
                <div className="flex items-baseline gap-2 tabular-nums sm:justify-end">
                  <span
                    className={`text-[40px] leading-none font-semibold tracking-[-0.03em] ${gradeColor(report.grade)}`}
                  >
                    {report.overallScore}
                  </span>
                  <span className="text-[15px] text-[#8f8f8f]">/ 100</span>
                  <span className={`ml-1 text-[20px] font-semibold ${gradeColor(report.grade)}`}>
                    {report.grade}
                  </span>
                </div>
                {report.traffic.score === 60 && report.certificates.score === 36 && (
                  <div className="relative mt-1 inline-block">
                    <button
                      type="button"
                      onClick={() => setShowMaxTooltip((v) => !v)}
                      onBlur={() => setShowMaxTooltip(false)}
                      aria-describedby="max-score-tooltip"
                      className="peer cursor-help text-[11px] text-[#737373] underline decoration-dotted decoration-[#cccccc] underline-offset-2 transition hover:text-[#171717] hover:decoration-[#737373] focus:outline-none"
                    >
                      Highest possible today
                    </button>
                    <div
                      id="max-score-tooltip"
                      role="tooltip"
                      className={`pointer-events-none absolute top-full left-0 z-20 mt-2 w-64 rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-left text-[12px] leading-[1.5] text-[#4d4d4d] shadow-sm transition-opacity duration-150 sm:left-auto sm:right-0 sm:w-72 ${
                        showMaxTooltip
                          ? "opacity-100"
                          : "opacity-0 peer-hover:opacity-100 peer-focus-visible:opacity-100"
                      }`}
                    >
                      The last 4 points are reserved for native post-quantum web certificates (like
                      Merkle Tree Certificates), which browsers and CAs are targeting for 2027,
                      making 96/100 the highest score any public site can hit today.
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 text-[12px] text-[#666666]">
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-1 transition hover:text-[#171717]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#0a7f53]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </>
                  )}
                </button>
                <a
                  href={`/api/check?domain=${encodeURIComponent(report.domain)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono transition hover:text-[#171717]"
                >
                  JSON
                </a>
              </div>
            </div>

            <p className="mt-1 max-w-xl text-[15px] leading-[1.6] text-[#4d4d4d] sm:col-start-1 sm:row-start-2 sm:mt-2.5">
              <LinkedCopy text={report.summary} />
            </p>
          </section>

          <SharePanel report={report} />

          {/* Shared-scale Square Score Bars */}
          <section className="mt-8 grid grid-cols-1 gap-4 border-t border-[#eaeaea] pt-6 sm:grid-cols-2 sm:gap-8">
            <div>
              <div className="mb-2 flex items-baseline justify-between text-[13px]">
                <span className="font-medium text-[#171717]">Traffic encryption</span>
                <span className="tabular-nums text-[#666666]">
                  <strong className="font-medium text-[#171717]">{report.traffic.score}</strong> /{" "}
                  {report.traffic.maxScore}
                </span>
              </div>
              <div className="flex h-2 w-full bg-[#f0f0f0]">
                <div
                  className={`h-full transition-all duration-500 ${barColor(report.traffic.status)}`}
                  style={{
                    width: `${(report.traffic.score / report.traffic.maxScore) * 100}%`,
                  }}
                />
              </div>
              <p className={`mt-2 text-[12px] ${statusTextColor(report.traffic.status)}`}>
                {report.traffic.label}
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between text-[13px]">
                <span className="font-medium text-[#171717]">Certificates</span>
                <span className="tabular-nums text-[#666666]">
                  <strong className="font-medium text-[#171717]">
                    {report.certificates.score}
                  </strong>{" "}
                  / {report.certificates.maxScore}
                </span>
              </div>
              <div className="flex h-2 w-full bg-[#f0f0f0]">
                <div
                  className={`h-full transition-all duration-500 ${barColor(report.certificates.status)}`}
                  style={{
                    width: `${(report.certificates.score / report.certificates.maxScore) * 100}%`,
                  }}
                />
              </div>
              <p className={`mt-2 text-[12px] ${statusTextColor(report.certificates.status)}`}>
                {report.certificates.label}
              </p>
            </div>
          </section>

          {/* Detailed Two-Column Evidence */}
          <section className="mt-10 grid grid-cols-1 gap-10 border-t border-[#eaeaea] pt-8 sm:grid-cols-2">
            {/* Traffic Encryption */}
            <div>
              <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[#171717]">
                Traffic encryption
              </h3>
              <p className="mt-1.5 text-[13px] leading-[1.6] text-[#666666]">
                <LinkedCopy text={report.traffic.summary} />
              </p>

              <dl className="mt-5 divide-y divide-[#f0f0f0] border-t border-[#f0f0f0] text-[13px]">
                {report.traffic.checks.map((c) => (
                  <div key={c.label} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-[#666666]">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor(c.status)}`} />
                      <span>{c.label}</span>
                    </dt>
                    <dd
                      className={`text-right text-[#171717] ${
                        c.mono ? "font-mono text-[12px]" : ""
                      }`}
                    >
                      {c.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Certificates */}
            <div>
              <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[#171717]">
                Certificates
              </h3>
              <p className="mt-1.5 text-[13px] leading-[1.6] text-[#666666]">
                <LinkedCopy text={report.certificates.summary} />
              </p>

              <dl className="mt-5 divide-y divide-[#f0f0f0] border-t border-[#f0f0f0] text-[13px]">
                {report.certificates.checks.map((c) => (
                  <div key={c.label} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt className="flex items-center gap-2 text-[#666666]">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor(c.status)}`} />
                      <span>{c.label}</span>
                    </dt>
                    <dd
                      className={`text-right text-[#171717] ${
                        c.mono ? "font-mono text-[12px]" : ""
                      }`}
                    >
                      {c.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* Certificate Chain Table */}
          {report.chain.length > 0 && (
            <section className="mt-10 border-t border-[#eaeaea] pt-8">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[#171717]">
                  Certificate chain
                </h3>
                <span
                  aria-hidden={!showWatermark}
                  className={`select-none pointer-events-none font-mono text-[12px] tracking-[-0.01em] text-[#666666] transition-opacity duration-150 ${
                    showWatermark ? "opacity-100" : "opacity-0"
                  }`}
                >
                  postquantumready.dev
                </span>
              </div>

              <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#eaeaea] text-[12px] font-medium text-[#666666]">
                      <th scope="col" className="pb-2.5 pr-4 font-medium">
                        Role
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium">
                        Subject
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium">
                        Public key
                      </th>
                      <th scope="col" className="pb-2.5 pr-4 font-medium">
                        Signature
                      </th>
                      <th scope="col" className="pb-2.5 text-right font-medium">
                        Lifetime
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2f2f2]">
                    {report.chain.map((cert, i) => {
                      const isDeprecatedP256Ca = Boolean(
                        cert.fingerprint256 &&
                          report.chromeP256CaDeprecation?.caFingerprints.includes(
                            cert.fingerprint256
                          )
                      );
                      return (
                        <tr key={cert.fingerprint256 || i} className="align-baseline">
                          <td className="py-2.5 pr-4 capitalize text-[#666666]">{cert.role}</td>
                          <td className="py-2.5 pr-4 text-[#171717]">
                            <div className="max-w-[240px] truncate" title={cert.subject}>
                              {cert.subject}
                            </div>
                          </td>
                          <td
                            className={`py-2.5 pr-4 font-mono text-[12px] whitespace-nowrap ${
                              isDeprecatedP256Ca ? "text-[#cb2431]" : "text-[#171717]"
                            }`}
                          >
                            <div>{cert.crypto.publicKeyLabel}</div>
                            {isDeprecatedP256Ca && (
                              <div className="mt-0.5 font-sans text-[11px] text-[#cb2431]">
                                Chrome &amp; Apple cutoff Mar 15, 2027
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[12px] whitespace-nowrap text-[#666666]">
                            {cert.crypto.signatureAlgorithm}
                          </td>
                          <td className="py-2.5 text-right tabular-nums whitespace-nowrap text-[#666666]">
                            {cert.lifetimeDays.toLocaleString()}d
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Next Steps */}
          {report.recommendations.length > 0 && (
            <section id="next-steps" className="mt-10 scroll-mt-8 border-t border-[#eaeaea] pt-8">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[#171717]">
                  {report.noActionNeeded ? "Status" : "Recommended next steps"}
                </h3>
                <span
                  aria-hidden={!showWatermark}
                  className={`select-none pointer-events-none font-mono text-[12px] tracking-[-0.01em] text-[#666666] transition-opacity duration-150 ${
                    showWatermark ? "opacity-100" : "opacity-0"
                  }`}
                >
                  postquantumready.dev
                </span>
              </div>

              <ul className="mt-4 divide-y divide-[#f2f2f2]">
                {report.recommendations.map((rec) => (
                  <li key={rec.title} className="py-3 first:pt-0">
                    <p
                      className={`text-[14px] font-medium ${
                        rec.priority === "good"
                          ? "text-[#0a7f53]"
                          : rec.priority === "now"
                            ? "text-[#cb2431]"
                            : "text-[#171717]"
                      }`}
                    >
                      {rec.title}
                    </p>
                    <p className="mt-1 text-[13px] leading-[1.6] text-[#666666]">
                      <LinkedCopy text={rec.detail} />
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      </div>

      {/* Minimal Footer */}
      <footer className="mt-8 border-t border-[#eaeaea] pt-6 text-center sm:mt-16 sm:pt-8">
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] text-[#666666]"
        >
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
          <a href="/llms.txt" className="transition hover:text-[#171717]">
            llms.txt
          </a>
        </nav>
        <p className="mx-auto mt-3 max-w-xl text-balance text-[13px] leading-[1.6] text-[#666666]">
          Scores combine traffic encryption (60 pts) and X.509 certificate chain readiness (40 pts)
          based on observable network checks (
          <Link
            href="/methodology"
            className="text-[#333333] underline underline-offset-2 transition hover:text-[#171717]"
          >
            scoring table
          </Link>
          ). This check is open source and derived from the best available information.
        </p>
        <p className="mx-auto mt-1.5 text-[13px] leading-[1.6] text-[#666666]">
          MIT licensed and contributions welcome on{" "}
          <a
            href="https://github.com/nirholas/post-quantum-ready"
            target="_blank"
            rel="noreferrer"
            className="text-[#333333] underline underline-offset-2 transition hover:text-[#171717]"
          >
            GitHub
          </a>
          {". Built on "}
          <a
            href={UPSTREAM_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[#333333] underline underline-offset-2 transition hover:text-[#171717]"
          >
            ismywebsitepostquantum
          </a>
          {" by Guillermo Rauch."}
        </p>
      </footer>
    </div>
  );
}
