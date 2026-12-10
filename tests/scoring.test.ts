import { describe, expect, it } from "vitest";
import { scoreProbeResult, sharedPlatformHost } from "@/lib/scoring";
import { NAMED_GROUPS } from "@/lib/tls-probe";
import {
  NOW,
  ecdsaP256,
  ecdsaP384,
  makeCert,
  makeProbe,
  rsa2048,
  rsa3072,
  type ProbeFixtureOptions,
} from "./fixtures/probe-results";

const rsaChain = (leafOverrides = {}) => [
  makeCert("leaf", rsa2048, leafOverrides),
  makeCert("intermediate", rsa2048, { lifetimeDays: 3650 }),
  makeCert("root", rsa2048, { lifetimeDays: 9000 }),
];

interface BenchmarkCase {
  name: string;
  opts: ProbeFixtureOptions;
  traffic: number;
  certificates: number;
  score: number;
  grade: string;
}

/**
 * Pins the 100-point rubric. If one of these numbers changes, the scoring rules changed and the
 * methodology page and benchmark table must change with it.
 */
const BENCHMARK: BenchmarkCase[] = [
  {
    name: "X25519MLKEM768, TLS 1.2 minimum, RSA-2048 90-day leaf under an RSA CA",
    opts: { groupId: 0x11ec, chain: rsaChain() },
    traffic: 60,
    certificates: 30,
    score: 90,
    grade: "A",
  },
  {
    name: "same as above with an ECDSA P-256 intermediate",
    opts: {
      groupId: 0x11ec,
      chain: [
        makeCert("leaf", rsa2048),
        makeCert("intermediate", ecdsaP256, { lifetimeDays: 3650 }),
        makeCert("root", rsa2048, { lifetimeDays: 9000 }),
      ],
    },
    traffic: 60,
    certificates: 0,
    score: 60,
    grade: "C",
  },
  {
    name: "classical X25519 with an RSA-2048 chain",
    opts: { groupId: 0x001d, chain: rsaChain() },
    traffic: 15,
    certificates: 30,
    score: 45,
    grade: "D",
  },
  {
    name: "X25519MLKEM768 but TLS 1.0 still accepted",
    opts: { groupId: 0x11ec, minTlsVersion: "TLSv1.0", chain: rsaChain() },
    traffic: 50,
    certificates: 30,
    score: 80,
    grade: "B+",
  },
  {
    name: "X25519MLKEM768 with P-384 leaf and intermediate",
    opts: {
      groupId: 0x11ec,
      chain: [
        makeCert("leaf", ecdsaP384),
        makeCert("intermediate", ecdsaP384, { lifetimeDays: 3650 }),
        makeCert("root", ecdsaP384, { lifetimeDays: 9000 }),
      ],
    },
    traffic: 60,
    certificates: 36,
    score: 96,
    grade: "A",
  },
  {
    name: "X25519MLKEM768 with an RSA-3072 chain and a 400-day leaf",
    opts: {
      groupId: 0x11ec,
      chain: [
        makeCert("leaf", rsa3072, { lifetimeDays: 398 }),
        makeCert("intermediate", rsa3072, { lifetimeDays: 3650 }),
        makeCert("root", rsa3072, { lifetimeDays: 9000 }),
      ],
    },
    traffic: 60,
    certificates: 28,
    score: 88,
    grade: "A",
  },
  {
    name: "secp384r1 classical interim key exchange over RSA-2048",
    opts: { groupId: 0x0018, chain: rsaChain() },
    traffic: 33,
    certificates: 30,
    score: 63,
    grade: "C",
  },
  {
    name: "pre-standard X25519Kyber768Draft00",
    opts: { groupId: 0x6399, chain: rsaChain() },
    traffic: 45,
    certificates: 30,
    score: 75,
    grade: "B+",
  },
  {
    name: "TLS 1.2 ECDHE only (no group reported) with RSA-2048",
    opts: { groupId: null, tlsVersion: "TLSv1.2", chain: rsaChain() },
    traffic: 8,
    certificates: 30,
    score: 38,
    grade: "D",
  },
  {
    name: "untrusted chain",
    opts: { groupId: 0x11ec, authorized: false, chain: rsaChain() },
    traffic: 60,
    certificates: 0,
    score: 60,
    grade: "C",
  },
];

describe("scoring benchmark table", () => {
  it.each(BENCHMARK)("$name", ({ opts, traffic, certificates, score, grade }) => {
    const report = scoreProbeResult(makeProbe(opts), NOW);
    expect(report.traffic.score).toBe(traffic);
    expect(report.certificates.score).toBe(certificates);
    expect(report.overallScore).toBe(score);
    expect(report.grade).toBe(grade);
    expect(report.traffic.maxScore + report.certificates.maxScore).toBe(100);
  });

  it("forces grade F for P-256 CA chains once the March 15, 2027 cutoff has passed", () => {
    const probe = makeProbe(BENCHMARK[1].opts);
    const before = scoreProbeResult(probe, new Date("2027-03-14T12:00:00Z"));
    const after = scoreProbeResult(probe, new Date("2027-03-16T12:00:00Z"));
    expect(before.grade).toBe("C");
    expect(after.grade).toBe("F");
    expect(after.overallScore).toBe(60);
    expect(after.chromeP256CaDeprecation?.cutoffPassed).toBe(true);
  });

  it("derives letter grades at the documented thresholds", () => {
    const grades = new Map<number, string>();
    for (const c of BENCHMARK) grades.set(c.score, c.grade);
    expect(grades.get(96)).toBe("A");
    expect(grades.get(88)).toBe("A");
    expect(grades.get(80)).toBe("B+");
    expect(grades.get(75)).toBe("B+");
    expect(grades.get(63)).toBe("C");
    expect(grades.get(45)).toBe("D");
    expect(grades.get(38)).toBe("D");
  });
});

describe("extended probes never change the score", () => {
  const richExtended: ProbeFixtureOptions = {
    pqPreference: { verdict: "prefers-pq", selectedGroup: NAMED_GROUPS[0x11ec] },
    cnsa2: { state: "supported", group: NAMED_GROUPS[0x11ed], via: "server-hello", attempted: ["SecP384r1MLKEM1024"] },
    dnssec: {
      status: "signed",
      zone: "example.test",
      validated: true,
      algorithms: [{ number: 13, name: "ECDSAP256SHA256" }],
      postQuantum: false,
      resolver: "cloudflare",
    },
    caa: {
      status: "present",
      foundAt: "example.test",
      issuers: ["letsencrypt.org"],
      wildcardIssuers: null,
      issuanceForbidden: false,
      iodef: [],
      records: [],
      resolver: "cloudflare",
    },
  };
  const poorExtended: ProbeFixtureOptions = {
    pqPreference: { verdict: "accepts-classical", selectedGroup: NAMED_GROUPS[0x001d] },
    cnsa2: { state: "unsupported", group: null, via: null, attempted: ["SecP384r1MLKEM1024", "MLKEM1024"] },
    dnssec: { status: "unsigned", zone: "example.test", validated: null, algorithms: [], postQuantum: false, resolver: "cloudflare" },
    caa: { status: "none", foundAt: null, issuers: [], wildcardIssuers: null, issuanceForbidden: false, iodef: [], records: [], resolver: "cloudflare" },
  };

  it.each(BENCHMARK)("$name", ({ opts }) => {
    const base = scoreProbeResult(makeProbe(opts), NOW);
    for (const extra of [richExtended, poorExtended]) {
      const report = scoreProbeResult(makeProbe({ ...opts, ...extra }), NOW);
      expect(report.overallScore).toBe(base.overallScore);
      expect(report.grade).toBe(base.grade);
      expect(report.traffic.score).toBe(base.traffic.score);
      expect(report.certificates.score).toBe(base.certificates.score);
      expect(report.verdict).toBe(base.verdict);
      expect(report.noActionNeeded).toBe(base.noActionNeeded);
    }
  });
});

describe("extended checks", () => {
  const find = (checks: { label: string; value: string; status: string }[], label: string) => {
    const check = checks.find((c) => c.label === label);
    if (!check) throw new Error(`missing check ${label}`);
    return check;
  };

  it("passes PQ preference and CNSA 2.0 when the server upgrades clients and offers ML-KEM-1024", () => {
    const report = scoreProbeResult(
      makeProbe({
        pqPreference: { verdict: "prefers-pq", selectedGroup: NAMED_GROUPS[0x11ec] },
        cnsa2: { state: "supported", group: NAMED_GROUPS[0x11ed], via: "server-hello", attempted: ["SecP384r1MLKEM1024"] },
      }),
      NOW
    );
    expect(find(report.traffic.checks, "Server PQ preference").status).toBe("pass");
    const cnsa = find(report.traffic.checks, "CNSA 2.0 (ML-KEM-1024)");
    expect(cnsa.status).toBe("pass");
    expect(cnsa.value).toContain("SecP384r1MLKEM1024");
    expect(report.recommendations.some((r) => r.title.includes("ML-KEM-1024"))).toBe(false);
    expect(report.recommendations.some((r) => r.title.startsWith("Prefer X25519MLKEM768"))).toBe(false);
  });

  it("warns and recommends 'next' when PQ is supported but not preferred", () => {
    const report = scoreProbeResult(
      makeProbe({ pqPreference: { verdict: "accepts-classical", selectedGroup: NAMED_GROUPS[0x001d] } }),
      NOW
    );
    expect(find(report.traffic.checks, "Server PQ preference").status).toBe("warn");
    const rec = report.recommendations.find((r) => r.title.startsWith("Prefer X25519MLKEM768"));
    expect(rec?.priority).toBe("next");
  });

  it("does not warn about preference when the server has no ML-KEM at all", () => {
    const report = scoreProbeResult(
      makeProbe({
        groupId: 0x001d,
        pqPreference: { verdict: "accepts-classical", selectedGroup: NAMED_GROUPS[0x001d] },
      }),
      NOW
    );
    expect(find(report.traffic.checks, "Server PQ preference").status).toBe("info");
    expect(report.recommendations.some((r) => r.title.startsWith("Prefer X25519MLKEM768"))).toBe(false);
  });

  it("recommends ML-KEM-1024 with 'good' priority and cites the 2027 to 2033 CNSA 2.0 window", () => {
    const report = scoreProbeResult(
      makeProbe({ cnsa2: { state: "unsupported", group: null, via: null, attempted: ["SecP384r1MLKEM1024", "MLKEM1024"] } }),
      NOW
    );
    expect(find(report.traffic.checks, "CNSA 2.0 (ML-KEM-1024)").status).toBe("info");
    const rec = report.recommendations.find((r) => r.title.includes("ML-KEM-1024"));
    expect(rec?.priority).toBe("good");
    expect(rec?.detail).toContain("2027");
    expect(rec?.detail).toContain("2033");
  });

  it("makes no recommendation for inconclusive probes", () => {
    const report = scoreProbeResult(makeProbe(), NOW);
    expect(find(report.traffic.checks, "Server PQ preference").value).toBe("Inconclusive");
    expect(find(report.traffic.checks, "CNSA 2.0 (ML-KEM-1024)").value).toBe("Inconclusive");
    expect(find(report.certificates.checks, "DNSSEC").value).toBe("Inconclusive");
    expect(find(report.certificates.checks, "CAA").value).toBe("Inconclusive");
    const titles = report.recommendations.map((r) => r.title).join("\n");
    expect(titles).not.toMatch(/DNSSEC|CAA|CNSA|Prefer X25519MLKEM768/);
  });

  it("reports DNSSEC state and algorithms, and notes they are classical", () => {
    const signed = scoreProbeResult(
      makeProbe({
        dnssec: { status: "signed", zone: "example.test", validated: true, algorithms: [{ number: 13, name: "ECDSAP256SHA256" }], postQuantum: false, resolver: "cloudflare" },
      }),
      NOW
    );
    const check = find(signed.certificates.checks, "DNSSEC");
    expect(check.status).toBe("pass");
    expect(check.value).toContain("ECDSAP256SHA256");
    expect(check.value).toContain("classical");

    const unvalidated = scoreProbeResult(
      makeProbe({
        dnssec: { status: "signed", zone: "example.test", validated: false, algorithms: [{ number: 8, name: "RSASHA256" }], postQuantum: false, resolver: "google" },
      }),
      NOW
    );
    expect(find(unvalidated.certificates.checks, "DNSSEC").status).toBe("warn");
    expect(unvalidated.recommendations.some((r) => r.title.includes("DS record"))).toBe(true);

    const unsigned = scoreProbeResult(
      makeProbe({
        dnssec: { status: "unsigned", zone: "example.test", validated: null, algorithms: [], postQuantum: false, resolver: "cloudflare" },
      }),
      NOW
    );
    expect(find(unsigned.certificates.checks, "DNSSEC").status).toBe("info");
    const rec = unsigned.recommendations.find((r) => r.title.includes("DNSSEC"));
    expect(rec?.priority).toBe("good");
    expect(rec?.detail).toContain("no standardized post-quantum DNSSEC algorithm");
  });

  it("reports CAA issuers, wildcard policy, and the absence of a policy", () => {
    const base = { foundAt: "example.test", iodef: [], records: [], resolver: "cloudflare" as const };
    const restricted = scoreProbeResult(
      makeProbe({
        caa: { ...base, status: "present", issuers: ["letsencrypt.org", "pki.goog"], wildcardIssuers: ["letsencrypt.org"], issuanceForbidden: false },
      }),
      NOW
    );
    const check = find(restricted.certificates.checks, "CAA");
    expect(check.status).toBe("pass");
    expect(check.value).toBe("Restricted to letsencrypt.org, pki.goog (wildcards: letsencrypt.org)");

    const forbidden = scoreProbeResult(
      makeProbe({ caa: { ...base, status: "present", issuers: [], wildcardIssuers: null, issuanceForbidden: true } }),
      NOW
    );
    expect(find(forbidden.certificates.checks, "CAA").value).toContain("forbidden");

    const none = scoreProbeResult(
      makeProbe({ caa: { ...base, status: "none", foundAt: null, issuers: [], wildcardIssuers: null, issuanceForbidden: false } }),
      NOW
    );
    expect(find(none.certificates.checks, "CAA").status).toBe("warn");
    expect(none.recommendations.find((r) => r.title.includes("CAA"))?.priority).toBe("good");
  });

  it("never emits a 'fail' status for the new checks, whatever the probes found", () => {
    const labels = ["Server PQ preference", "CNSA 2.0 (ML-KEM-1024)", "DNSSEC", "CAA"];
    const verdicts = ["prefers-pq", "accepts-classical", "inconclusive"] as const;
    const states = ["supported", "unsupported", "inconclusive"] as const;
    const dnssecStates = ["signed", "unsigned", "inconclusive"] as const;
    const caaStates = ["present", "none", "inconclusive"] as const;
    for (const verdict of verdicts)
      for (const state of states)
        for (const dstatus of dnssecStates)
          for (const cstatus of caaStates) {
            const report = scoreProbeResult(
              makeProbe({
                pqPreference: { verdict, selectedGroup: null },
                cnsa2: { state, group: state === "supported" ? NAMED_GROUPS[0x11ed] : null, via: null, attempted: [] },
                dnssec: { status: dstatus, zone: "example.test", validated: dstatus === "signed" ? true : null, algorithms: [], postQuantum: false, resolver: null },
                caa: { status: cstatus, foundAt: null, issuers: [], wildcardIssuers: null, issuanceForbidden: false, iodef: [], records: [], resolver: null },
              }),
              NOW
            );
            const all = [...report.traffic.checks, ...report.certificates.checks].filter((c) => labels.includes(c.label));
            expect(all).toHaveLength(4);
            for (const c of all) expect(c.status).not.toBe("fail");
          }
  });

  it("exposes the raw results on report.extended", () => {
    const probe = makeProbe({ pqPreference: { verdict: "prefers-pq", selectedGroup: NAMED_GROUPS[0x11ec] } });
    const report = scoreProbeResult(probe, NOW);
    expect(report.extended.pqPreference).toBe(probe.pqPreference);
    expect(report.extended.cnsa2).toBe(probe.cnsa2);
    expect(report.extended.dnssec).toBe(probe.dnssec);
    expect(report.extended.caa).toBe(probe.caa);
  });
});

describe("shared platform hostnames", () => {
  const noCaa = { status: "none" as const, foundAt: null, issuers: [], wildcardIssuers: null, issuanceForbidden: false, iodef: [], records: [], resolver: "cloudflare" as const };
  const unsigned = { status: "unsigned" as const, zone: "workers.dev", validated: null, algorithms: [], postQuantum: false as const, resolver: "cloudflare" as const };
  // The chain Cloudflare presents on *.workers.dev in December 2026: P-256 leaf under Let's Encrypt YE1 (P-384).
  const opts: ProbeFixtureOptions = {
    groupId: 0x11ec,
    chain: [
      makeCert("leaf", ecdsaP256),
      makeCert("intermediate", ecdsaP384, { lifetimeDays: 1096 }),
      makeCert("root", ecdsaP384, { lifetimeDays: 9000 }),
    ],
    caa: noCaa,
    dnssec: unsigned,
  };
  const on = (domain: string) => scoreProbeResult({ ...makeProbe(opts), domain }, NOW);

  it("recognises subdomains of shared platform suffixes, never the suffix alone or a look-alike", () => {
    expect(sharedPlatformHost("post-quantum-ready.nirholas.workers.dev")?.platform).toBe("Cloudflare Workers");
    expect(sharedPlatformHost("My-App.Vercel.App.")?.platform).toBe("Vercel");
    expect(sharedPlatformHost("nirholas.github.io")?.platform).toBe("GitHub Pages");
    expect(sharedPlatformHost("svc-123.us-central1.run.app")?.platform).toBe("Google Cloud Run");
    expect(sharedPlatformHost("workers.dev")).toBeNull();
    expect(sharedPlatformHost("notworkers.dev")).toBeNull();
    expect(sharedPlatformHost("postquantumready.dev")).toBeNull();
  });

  it("tells the owner the platform controls the certificate, and how to move to their own domain", () => {
    const report = on("post-quantum-ready.nirholas.workers.dev");
    const rec = report.recommendations.find((r) => r.title.includes("shared"));
    expect(rec?.priority).toBe("next");
    expect(rec?.title).toContain("workers.dev");
    expect(rec?.detail).toContain("Cloudflare Workers");
    expect(rec?.detail).toContain("route");
  });

  it("drops DNSSEC and CAA advice the owner cannot act on, and never changes the score", () => {
    const shared = on("post-quantum-ready.nirholas.workers.dev");
    const own = on("example.test");
    expect(shared.overallScore).toBe(own.overallScore);
    expect(shared.grade).toBe(own.grade);
    expect(shared.recommendations.some((r) => r.title.includes("CAA") || r.title.includes("DNSSEC"))).toBe(false);
    expect(own.recommendations.some((r) => r.title.includes("CAA"))).toBe(true);
    expect(own.recommendations.some((r) => r.title.includes("shared"))).toBe(false);
  });
});
