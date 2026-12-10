import { describe, expect, it } from "vitest";
import { scoreProbeResult } from "@/lib/scoring";
import { probeWebsite } from "@/lib/tls-probe";

/**
 * End-to-end probes against real hosts. Opt in with LIVE=1: these need outbound port 443 and DoH.
 * Observations are printed so a run doubles as a field report.
 */
describe.skipIf(process.env.LIVE !== "1")("live probes", () => {
  for (const domain of ["cloudflare.com", "google.com"]) {
    it(`probes ${domain} end to end`, async () => {
      const probe = await probeWebsite(domain);
      const report = scoreProbeResult(probe);

      console.log(
        JSON.stringify(
          {
            domain,
            keyExchange: probe.keyExchange.keyExchangeGroup?.name ?? null,
            score: report.overallScore,
            grade: report.grade,
            pqPreference: { verdict: probe.pqPreference.verdict, group: probe.pqPreference.selectedGroup?.name ?? null },
            cnsa2: { state: probe.cnsa2.state, group: probe.cnsa2.group?.name ?? null, via: probe.cnsa2.via, attempted: probe.cnsa2.attempted },
            dnssec: {
              status: probe.dnssec.status,
              zone: probe.dnssec.zone,
              validated: probe.dnssec.validated,
              algorithms: probe.dnssec.algorithms.map((a) => a.name),
            },
            caa: { status: probe.caa.status, foundAt: probe.caa.foundAt, issuers: probe.caa.issuers, wildcardIssuers: probe.caa.wildcardIssuers },
            durationMs: probe.durationMs,
          },
          null,
          2
        )
      );

      expect(probe.keyExchange.keyExchangeGroup?.category).toBe("pq-hybrid");
      expect(["prefers-pq", "accepts-classical", "inconclusive"]).toContain(probe.pqPreference.verdict);
      expect(["supported", "unsupported", "inconclusive"]).toContain(probe.cnsa2.state);
      expect(probe.dnssec.status).not.toBe("inconclusive");
      expect(probe.caa.status).not.toBe("inconclusive");
      expect(probe.dnssec.postQuantum).toBe(false);
      expect(report.extended.caa).toBe(probe.caa);
    });
  }
});
