import { describe, expect, it } from "vitest";
import { cachedDomains, getCachedReport, setCachedReport } from "@/lib/scan-cache";
import type { SiteScoreReport } from "@/lib/scoring";

const fakeReport = (domain: string) => ({ domain }) as unknown as SiteScoreReport;

describe("scan-cache", () => {
  it("returns what was stored and lists most recent first", async () => {
    await setCachedReport("a.example", fakeReport("a.example"));
    await setCachedReport("b.example", fakeReport("b.example"));
    expect((await getCachedReport("a.example"))?.domain).toBe("a.example");
    expect(cachedDomains(2)).toEqual(["a.example", "b.example"]);
    expect(await getCachedReport("missing.example")).toBeNull();
  });
});
