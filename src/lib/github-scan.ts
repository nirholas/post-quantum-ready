import { gunzipSync } from "node:zlib";
import {
  CODE_FILE,
  isScannablePath,
  LIB_VENDOR_MARKERS,
  looksMinified,
  MAX_FILE_BYTES,
  scanText,
  SKIP_DIRS,
  summarize,
  type CodeAction,
  type FileHit,
} from "@/lib/code-scan";
import type { Grade } from "@/lib/grade";

export const MAX_TARBALL_BYTES = 60 * 1024 * 1024;
const MAX_FILES = 25_000;
const REPO_RE = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;
const REF_RE = /^[A-Za-z0-9._\/-]{1,200}$/;

export interface RepoScanReport {
  repo: string;
  ref: string;
  scannedAt: string;
  files: number;
  action: CodeAction;
  counts: Record<string, number>;
  score: number;
  grade: Grade;
  hits: FileHit[];
  truncated: boolean;
}

export class RepoScanError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public resolution: string
  ) {
    super(message);
    this.name = "RepoScanError";
  }
}

/** Accepts owner/repo, a github.com URL, or github:owner/repo. Returns "owner/repo" or null. */
export function parseRepo(input: string): string | null {
  const s = input
    .trim()
    .replace(/^github:/i, "")
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  const parts = s.split("/");
  const candidate = parts.slice(0, 2).join("/");
  return REPO_RE.test(candidate) && !candidate.endsWith("/..") ? candidate : null;
}

export interface TarEntry {
  path: string;
  data: Buffer;
}

function readString(buf: Buffer, start: number, len: number): string {
  const slice = buf.subarray(start, start + len);
  const nul = slice.indexOf(0);
  return slice.subarray(0, nul === -1 ? slice.length : nul).toString("utf8");
}

/** Minimal POSIX ustar / pax / GNU long-name reader for regular files. */
export function* readTar(tar: Buffer): Generator<TarEntry> {
  let offset = 0;
  let longName: string | null = null;
  let paxPath: string | null = null;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const size = parseInt(readString(header, 124, 12).trim() || "0", 8);
    const type = String.fromCharCode(header[156] || 48);
    const name = readString(header, 0, 100);
    const prefix = readString(header, 345, 155);
    const dataStart = offset + 512;
    const data = tar.subarray(dataStart, dataStart + size);
    offset = dataStart + Math.ceil(size / 512) * 512;
    if (type === "L") {
      longName = readString(data, 0, data.length);
      continue;
    }
    if (type === "x") {
      const m = data.toString("utf8").match(/\d+ path=([^\n]*)\n/);
      paxPath = m ? m[1] : null;
      continue;
    }
    if (type === "g") continue;
    const fullPath = paxPath ?? longName ?? (prefix ? `${prefix}/${name}` : name);
    longName = null;
    paxPath = null;
    if (type === "0" || type === "\0" || type === "7") yield { path: fullPath, data };
  }
}

function skippedByDirectory(rel: string): boolean {
  const dirs = rel.split("/").slice(0, -1);
  for (let i = 0; i < dirs.length; i++) {
    if (!SKIP_DIRS.has(dirs[i])) continue;
    if (dirs[i] === "lib" && !LIB_VENDOR_MARKERS.includes(dirs[i + 1] ?? "")) continue;
    return true;
  }
  return false;
}

/** Scan the entries of a GitHub tarball (first path component is the archive's root folder). */
export function scanTarEntries(entries: Iterable<TarEntry>): { files: number; hits: FileHit[]; truncated: boolean } {
  const hits: FileHit[] = [];
  let files = 0;
  let truncated = false;
  for (const entry of entries) {
    const rel = entry.path.split("/").slice(1).join("/");
    if (!rel || skippedByDirectory(rel) || !isScannablePath(rel)) continue;
    if (entry.data.length > MAX_FILE_BYTES) continue;
    if (files >= MAX_FILES) {
      truncated = true;
      break;
    }
    const text = entry.data.toString("utf8");
    if (CODE_FILE.test(rel) && looksMinified(text)) continue;
    files++;
    for (const h of scanText(rel, text)) hits.push({ file: rel, ...h });
  }
  return { files, hits, truncated };
}

const CACHE_TTL_MS = 10 * 60 * 1000;
// Each scan can hold a 60 MB download plus up to 240 MB unpacked; two at once fits a 1 GiB instance.
const MAX_CONCURRENT = 2;
const MAX_UNPACKED_BYTES = 240 * 1024 * 1024;
let active = 0;
const cache = new Map<string, { at: number; report: Promise<RepoScanReport> }>();

/**
 * Download a public GitHub repository's tarball and scan it. Results are kept for ten minutes and
 * concurrent requests for the same repo and ref share one download.
 */
export function scanGitHubRepo(rawRepo: string, rawRef?: string | null): Promise<RepoScanReport> {
  const key = `${(parseRepo(rawRepo) ?? rawRepo).toLowerCase()}@${rawRef?.trim() || "HEAD"}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.report;
  if (cache.size > 200) for (const [k, v] of cache) if (now - v.at >= CACHE_TTL_MS) cache.delete(k);
  if (active >= MAX_CONCURRENT) {
    return Promise.reject(
      new RepoScanError(503, "busy", "The scanner is busy with other repositories.", "Retry in a few seconds, or run `npx post-quantum-ready code .` locally.")
    );
  }
  active++;
  const report = downloadAndScan(rawRepo, rawRef).finally(() => active--);
  cache.set(key, { at: now, report });
  report.catch(() => cache.delete(key));
  return report;
}

async function downloadAndScan(rawRepo: string, rawRef?: string | null): Promise<RepoScanReport> {
  const repo = parseRepo(rawRepo);
  if (!repo) {
    throw new RepoScanError(400, "invalid_repo", "Not a GitHub repository.", "Pass owner/name, for example nirholas/post-quantum-ready.");
  }
  const ref = rawRef?.trim() || "HEAD";
  if (!REF_RE.test(ref) || ref.includes("..")) {
    throw new RepoScanError(400, "invalid_ref", "Invalid branch, tag or commit.", "Pass a branch, tag or commit SHA, or leave ref empty for the default branch.");
  }
  const url = `https://codeload.github.com/${repo}/tar.gz/${ref.split("/").map(encodeURIComponent).join("/")}`;
  let res: Response;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(25_000), headers: { "User-Agent": "post-quantum-ready" } });
  } catch {
    throw new RepoScanError(502, "download_failed", "GitHub did not answer in time.", "Retry in a few seconds.");
  }
  if (res.status === 404) {
    throw new RepoScanError(404, "repo_not_found", `${repo}@${ref} was not found or is private.`, "Only public repositories can be scanned here. For private code run `npx post-quantum-ready code .` locally.");
  }
  if (!res.ok || !res.body) {
    throw new RepoScanError(502, "download_failed", `GitHub answered ${res.status}.`, "Retry in a few seconds.");
  }
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > MAX_TARBALL_BYTES) throw tooLarge(repo);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.length;
    if (total > MAX_TARBALL_BYTES) throw tooLarge(repo);
    chunks.push(Buffer.from(chunk));
  }
  let tar: Buffer;
  try {
    tar = gunzipSync(Buffer.concat(chunks), { maxOutputLength: MAX_UNPACKED_BYTES });
  } catch {
    throw tooLarge(repo);
  }
  const { files, hits, truncated } = scanTarEntries(readTar(tar));
  const { action, counts, score, grade } = summarize(hits);
  return { repo, ref, scannedAt: new Date().toISOString(), files, action, counts, score, grade, hits, truncated };
}

function tooLarge(repo: string): RepoScanError {
  return new RepoScanError(413, "repo_too_large", `${repo} is too large to scan online.`, "Clone it and run `npx post-quantum-ready code .` locally, which has no size limit.");
}
