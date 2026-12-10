import { readFile } from "node:fs/promises";
import path from "node:path";
import { researchMarkdown } from "@/lib/research";
import { ABOUT_MARKDOWN, CODE_MARKDOWN, DOCS_MARKDOWN, HOME_MARKDOWN, METHODOLOGY_MARKDOWN } from "@/lib/site-content";

export const runtime = "nodejs";
export const dynamic = "force-static";

// Every page as one Markdown file, for agents that want the whole site in a single fetch.
export async function GET() {
  const index = await readFile(path.join(process.cwd(), "public", "llms.txt"), "utf8");
  const body = [index, HOME_MARKDOWN, DOCS_MARKDOWN, METHODOLOGY_MARKDOWN, CODE_MARKDOWN, researchMarkdown(), ABOUT_MARKDOWN]
    .map((s) => s.trim())
    .join("\n\n---\n\n");
  return new Response(`${body}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
