import { describe, expect, it } from "vitest";
import type { McpServer } from "@modelcontextprotocol/server";
import type { ZodType } from "zod";
import { registerPostQuantumTools, toStructuredReport } from "@/lib/mcp-tools";
import { scoreProbeResult } from "@/lib/scoring";
import { NAMED_GROUPS } from "@/lib/tls-probe";
import { NOW, makeProbe } from "./fixtures/probe-results";

/** Captures the check_domain output schema that the real registration passes to the MCP server. */
function captureCheckDomainOutputSchema(): ZodType {
  let schema: ZodType | undefined;
  const server = new Proxy(
    {},
    {
      get: (_target, prop) =>
        prop === "registerTool"
          ? (name: string, config: { outputSchema?: ZodType }) => {
              if (name === "check_domain" && config.outputSchema) schema = config.outputSchema;
            }
          : () => undefined,
    }
  ) as McpServer;
  registerPostQuantumTools(server, {
    scan: async () => {
      throw new Error("not used");
    },
  });
  if (!schema) throw new Error("check_domain was not registered with an output schema");
  return schema;
}

describe("check_domain structuredContent", () => {
  const schema = captureCheckDomainOutputSchema();

  it("validates a report whose extended probes are all inconclusive", () => {
    const structured = toStructuredReport(scoreProbeResult(makeProbe(), NOW), false);
    const parsed = schema.parse(structured) as { extended: Record<string, unknown> };
    expect(parsed.extended).toMatchObject({
      pq_preference: { verdict: "inconclusive", selected_group: null, selected_group_hex: null },
      cnsa2: { state: "inconclusive", group: null, via: null, attempted: [] },
      dnssec: { status: "inconclusive", zone: null, validated: null, algorithms: [], post_quantum: false },
      caa: { status: "inconclusive", found_at: null, issuers: [], wildcard_issuers: null },
    });
  });

  it("validates and carries fully populated extended results", () => {
    const report = scoreProbeResult(
      makeProbe({
        pqPreference: { verdict: "prefers-pq", selectedGroup: NAMED_GROUPS[0x11ec] },
        cnsa2: { state: "supported", group: NAMED_GROUPS[0x11ed], via: "hello-retry-request", attempted: ["SecP384r1MLKEM1024"] },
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
          wildcardIssuers: [],
          issuanceForbidden: false,
          iodef: ["mailto:sec@example.test"],
          records: [],
          resolver: "google",
        },
      }),
      NOW
    );
    const structured = toStructuredReport(report, true);
    const parsed = schema.parse(structured) as { extended: unknown };
    expect(parsed.extended).toEqual({
      pq_preference: { verdict: "prefers-pq", selected_group: "X25519MLKEM768", selected_group_hex: "0x11ec" },
      cnsa2: { state: "supported", group: "SecP384r1MLKEM1024", group_hex: "0x11ed", via: "hello-retry-request", attempted: ["SecP384r1MLKEM1024"] },
      dnssec: { status: "signed", zone: "example.test", validated: true, algorithms: [{ number: 13, name: "ECDSAP256SHA256" }], post_quantum: false },
      caa: { status: "present", found_at: "example.test", issuers: ["letsencrypt.org"], wildcard_issuers: [], issuance_forbidden: false, iodef: ["mailto:sec@example.test"] },
    });
  });

  it("rejects an unknown verdict so schema drift is caught", () => {
    const structured = toStructuredReport(scoreProbeResult(makeProbe(), NOW), false) as unknown as {
      extended: { pq_preference: { verdict: string } };
    };
    structured.extended.pq_preference.verdict = "maybe";
    expect(() => schema.parse(structured)).toThrow();
  });
});
