import { describe, expect, it } from "vitest";
import {
  ancestorNames,
  caaIssuerDomain,
  dnssecAlgorithmName,
  dohQuery,
  parseCaaData,
  parseDnskeyAlgorithm,
  probeCaa,
  probeDnssec,
  type FetchLike,
} from "@/lib/dns-probe";

interface FakeBody {
  Status?: number;
  AD?: boolean;
  Answer?: { name: string; type: number; TTL?: number; data: string }[];
  Authority?: { name: string; type: number; TTL?: number; data: string }[];
}

/** In-memory DoH endpoint: routes (resolver host, name, type) to a canned dns-json body. */
function fakeDoh(
  zones: Record<string, FakeBody>,
  opts: { failHosts?: string[]; calls?: string[] } = {}
): FetchLike {
  return (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const key = `${url.searchParams.get("name")}|${url.searchParams.get("type")}`;
    opts.calls?.push(`${url.hostname}|${key}`);
    if (opts.failHosts?.includes(url.hostname)) throw new Error("network down");
    const body = zones[key] ?? { Status: 0, Authority: [] };
    return new Response(JSON.stringify({ Status: 0, ...body }), { status: 200 });
  }) as FetchLike;
}

const dnskey = (name: string, alg: number, flags = 257) => ({
  name,
  type: 48,
  data: `${flags} 3 ${alg} AwEAAbc123=`,
});
const soa = (name: string) => ({
  name,
  type: 6,
  data: `ns.${name} hostmaster.${name} 1 3600 600 86400 300`,
});
const caa = (name: string, data: string) => ({ name, type: 257, data });

describe("ancestorNames", () => {
  it("climbs from the hostname to the second-level name without the bare TLD", () => {
    expect(ancestorNames("www.shop.example.com")).toEqual([
      "www.shop.example.com",
      "shop.example.com",
      "example.com",
    ]);
    expect(ancestorNames("example.com")).toEqual(["example.com"]);
    expect(ancestorNames("Example.COM.")).toEqual(["example.com"]);
  });
});

describe("DNSSEC algorithm mapping", () => {
  it("maps IANA algorithm numbers to mnemonics", () => {
    expect(dnssecAlgorithmName(8)).toBe("RSASHA256");
    expect(dnssecAlgorithmName(10)).toBe("RSASHA512");
    expect(dnssecAlgorithmName(13)).toBe("ECDSAP256SHA256");
    expect(dnssecAlgorithmName(14)).toBe("ECDSAP384SHA384");
    expect(dnssecAlgorithmName(15)).toBe("ED25519");
    expect(dnssecAlgorithmName(16)).toBe("ED448");
    expect(dnssecAlgorithmName(99)).toBe("ALG99");
  });

  it("reads the algorithm from presentation-format DNSKEY data", () => {
    expect(parseDnskeyAlgorithm("257 3 13 mdsswUyr3DPW132mOi8V9xESWE8jTo0d")).toBe(13);
    expect(parseDnskeyAlgorithm("256 3 8 AwEAAa1b")).toBe(8);
  });

  it("reads the algorithm from RFC 3597 generic DNSKEY data", () => {
    expect(parseDnskeyAlgorithm("\\# 8 0101030daabbccdd")).toBe(13);
    expect(parseDnskeyAlgorithm("\\# 8 0100030eaabbccdd")).toBe(14);
  });

  it("rejects malformed DNSKEY data", () => {
    expect(parseDnskeyAlgorithm("not a key")).toBeNull();
    expect(parseDnskeyAlgorithm("\\# 2 0101")).toBeNull();
  });
});

describe("CAA record decoding", () => {
  it("decodes presentation format", () => {
    expect(parseCaaData('0 issue "letsencrypt.org"')).toEqual({ flags: 0, tag: "issue", value: "letsencrypt.org" });
    expect(parseCaaData('0 issuewild ";"')).toEqual({ flags: 0, tag: "issuewild", value: ";" });
    expect(parseCaaData('128 ISSUE "pki.goog; cansignhttpexchanges=yes"')).toEqual({
      flags: 128,
      tag: "issue",
      value: "pki.goog; cansignhttpexchanges=yes",
    });
    expect(parseCaaData('0 iodef "mailto:security@example.com"')?.value).toBe("mailto:security@example.com");
  });

  it("decodes escaped quotes inside a value", () => {
    expect(parseCaaData('0 issue "a\\"b"')?.value).toBe('a"b');
  });

  it("decodes RFC 3597 hex format", () => {
    const value = Buffer.from("letsencrypt.org");
    const body = Buffer.concat([Buffer.from([0, 5]), Buffer.from("issue"), value]);
    const data = `\\# ${body.length} ${body.toString("hex")}`;
    expect(parseCaaData(data)).toEqual({ flags: 0, tag: "issue", value: "letsencrypt.org" });
  });

  it("rejects hex data whose declared length is wrong or whose tag overruns", () => {
    expect(parseCaaData("\\# 10 000569737375")).toBeNull();
    expect(parseCaaData("\\# 3 00ff41")).toBeNull();
  });

  it("rejects garbage", () => {
    expect(parseCaaData("hello")).toBeNull();
    expect(parseCaaData("999 issue \"x\"")).toBeNull();
  });

  it("extracts the issuer domain from an issue value", () => {
    expect(caaIssuerDomain("letsencrypt.org; accounturi=https://acme.example/1")).toBe("letsencrypt.org");
    expect(caaIssuerDomain(" DigiCert.com ")).toBe("digicert.com");
    expect(caaIssuerDomain(";")).toBe("");
  });
});

describe("dohQuery", () => {
  it("falls back to Google when Cloudflare fails", async () => {
    const calls: string[] = [];
    const fetchImpl = fakeDoh({ "example.com|48": { AD: true, Answer: [dnskey("example.com.", 13)] } }, {
      failHosts: ["cloudflare-dns.com"],
      calls,
    });
    const answer = await dohQuery("example.com", 48, { fetchImpl });
    expect(answer?.resolver).toBe("google");
    expect(answer?.ad).toBe(true);
    expect(answer?.answers[0].name).toBe("example.com");
    expect(calls).toEqual(["cloudflare-dns.com|example.com|48", "dns.google|example.com|48"]);
  });

  it("skips a resolver that answers SERVFAIL", async () => {
    let n = 0;
    const fetchImpl = (async () => {
      n++;
      return new Response(JSON.stringify({ Status: n === 1 ? 2 : 0, Answer: [] }), { status: 200 });
    }) as FetchLike;
    const answer = await dohQuery("example.com", 257, { fetchImpl });
    expect(answer?.resolver).toBe("google");
  });

  it("returns null when every resolver fails, never throwing", async () => {
    const fetchImpl = (async () => new Response("nope", { status: 503 })) as FetchLike;
    await expect(dohQuery("example.com", 48, { fetchImpl })).resolves.toBeNull();
    const garbage = (async () => new Response("not json", { status: 200 })) as FetchLike;
    await expect(dohQuery("example.com", 48, { fetchImpl: garbage })).resolves.toBeNull();
  });

  it("requests dns-json with the accept header", async () => {
    let seenAccept = "";
    let seenUrl = "";
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(input);
      seenAccept = new Headers(init?.headers).get("accept") ?? "";
      return new Response(JSON.stringify({ Status: 0 }), { status: 200 });
    }) as FetchLike;
    await dohQuery("example.com", 48, { fetchImpl });
    expect(seenAccept).toBe("application/dns-json");
    expect(seenUrl).toContain("https://cloudflare-dns.com/dns-query?name=example.com&type=48");
  });
});

describe("probeDnssec", () => {
  it("reports a signed zone with validated algorithms", async () => {
    const fetchImpl = fakeDoh({
      "example.com|48": { AD: true, Answer: [dnskey("example.com.", 13), dnskey("example.com.", 13, 256), dnskey("example.com.", 8)] },
    });
    const result = await probeDnssec("example.com", { fetchImpl });
    expect(result).toMatchObject({ status: "signed", zone: "example.com", validated: true, postQuantum: false });
    expect(result.algorithms).toEqual([
      { number: 8, name: "RSASHA256" },
      { number: 13, name: "ECDSAP256SHA256" },
    ]);
  });

  it("flags a signed zone the resolver did not validate", async () => {
    const fetchImpl = fakeDoh({ "example.com|48": { AD: false, Answer: [dnskey("example.com.", 15)] } });
    const result = await probeDnssec("example.com", { fetchImpl });
    expect(result.status).toBe("signed");
    expect(result.validated).toBe(false);
    expect(result.algorithms).toEqual([{ number: 15, name: "ED25519" }]);
  });

  it("jumps from a subdomain to the apex named by the SOA in the authority section", async () => {
    const calls: string[] = [];
    const fetchImpl = fakeDoh(
      {
        "www.shop.example.co.uk|48": { Authority: [soa("example.co.uk.")] },
        "example.co.uk|48": { AD: true, Answer: [dnskey("example.co.uk.", 14)] },
      },
      { calls }
    );
    const result = await probeDnssec("www.shop.example.co.uk", { fetchImpl });
    expect(result).toMatchObject({ status: "signed", zone: "example.co.uk", validated: true });
    expect(calls).toEqual(["cloudflare-dns.com|www.shop.example.co.uk|48", "cloudflare-dns.com|example.co.uk|48"]);
  });

  it("reports unsigned when the owning zone has no DNSKEY, without climbing into a signed parent", async () => {
    const calls: string[] = [];
    const fetchImpl = fakeDoh(
      {
        "www.example.co.uk|48": { Authority: [soa("example.co.uk.")] },
        "example.co.uk|48": { Authority: [soa("example.co.uk.")] },
        "co.uk|48": { AD: true, Answer: [dnskey("co.uk.", 8)] },
      },
      { calls }
    );
    const result = await probeDnssec("www.example.co.uk", { fetchImpl });
    expect(result).toMatchObject({ status: "unsigned", zone: "example.co.uk", validated: null });
    expect(calls.some((c) => c.includes("|co.uk|"))).toBe(false);
  });

  it("climbs one label at a time when the resolver omits the SOA, stopping before the TLD", async () => {
    const calls: string[] = [];
    const fetchImpl = fakeDoh({ "example.com|48": { AD: true, Answer: [dnskey("example.com.", 13)] } }, { calls });
    const found = await probeDnssec("a.b.example.com", { fetchImpl });
    expect(found).toMatchObject({ status: "signed", zone: "example.com" });
    expect(calls.map((c) => c.split("|")[1])).toEqual(["a.b.example.com", "b.example.com", "example.com"]);

    const none = await probeDnssec("a.b.unsigned.net", { fetchImpl: fakeDoh({}) });
    expect(none).toMatchObject({ status: "unsigned", zone: "unsigned.net" });
  });

  it("is inconclusive when the resolvers are unreachable", async () => {
    const fetchImpl = fakeDoh({}, { failHosts: ["cloudflare-dns.com", "dns.google"] });
    const result = await probeDnssec("example.com", { fetchImpl });
    expect(result.status).toBe("inconclusive");
    expect(result.zone).toBeNull();
  });
});

describe("probeCaa", () => {
  it("uses the CAA RRset at the closest ancestor (RFC 8659 tree climbing)", async () => {
    const calls: string[] = [];
    const fetchImpl = fakeDoh(
      {
        "example.com|257": {
          Answer: [
            caa("example.com.", '0 issue "letsencrypt.org"'),
            caa("example.com.", '0 issue "pki.goog"'),
            caa("example.com.", '0 issuewild ";"'),
            caa("example.com.", '0 iodef "mailto:sec@example.com"'),
          ],
        },
      },
      { calls }
    );
    const result = await probeCaa("www.example.com", { fetchImpl });
    expect(result).toMatchObject({
      status: "present",
      foundAt: "example.com",
      issuers: ["letsencrypt.org", "pki.goog"],
      wildcardIssuers: [],
      issuanceForbidden: false,
      iodef: ["mailto:sec@example.com"],
    });
    expect(calls.map((c) => c.split("|")[1]).sort()).toEqual(["example.com", "www.example.com"]);
  });

  it("prefers the more specific name over a parent", async () => {
    const fetchImpl = fakeDoh({
      "www.example.com|257": { Answer: [caa("www.example.com.", '0 issue "digicert.com"')] },
      "example.com|257": { Answer: [caa("example.com.", '0 issue "letsencrypt.org"')] },
    });
    const result = await probeCaa("www.example.com", { fetchImpl });
    expect(result.foundAt).toBe("www.example.com");
    expect(result.issuers).toEqual(["digicert.com"]);
    expect(result.wildcardIssuers).toBeNull();
  });

  it("decodes hex-format records and ignores CNAME records in the answer", async () => {
    const body = Buffer.concat([Buffer.from([0, 5]), Buffer.from("issue"), Buffer.from("sectigo.com")]);
    const fetchImpl = fakeDoh({
      "example.com|257": {
        Answer: [
          { name: "example.com.", type: 5, data: "target.example.net." },
          caa("target.example.net.", `\\# ${body.length} ${body.toString("hex")}`),
        ],
      },
    });
    const result = await probeCaa("example.com", { fetchImpl });
    expect(result.issuers).toEqual(["sectigo.com"]);
  });

  it("flags an issue ';' record as forbidding issuance", async () => {
    const fetchImpl = fakeDoh({ "example.com|257": { Answer: [caa("example.com.", '0 issue ";"')] } });
    const result = await probeCaa("example.com", { fetchImpl });
    expect(result.status).toBe("present");
    expect(result.issuers).toEqual([]);
    expect(result.issuanceForbidden).toBe(true);
  });

  it("reports none when no ancestor has CAA records (NXDOMAIN counts as empty)", async () => {
    const fetchImpl = fakeDoh({ "www.example.com|257": { Status: 3 } });
    const result = await probeCaa("www.example.com", { fetchImpl });
    expect(result.status).toBe("none");
    expect(result.issuers).toEqual([]);
  });

  it("is inconclusive when a nearer lookup fails even if a parent has records", async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.searchParams.get("name") === "www.example.com") throw new Error("boom");
      return new Response(
        JSON.stringify({ Status: 0, Answer: [caa("example.com.", '0 issue "letsencrypt.org"')] }),
        { status: 200 }
      );
    }) as FetchLike;
    const result = await probeCaa("www.example.com", { fetchImpl });
    expect(result.status).toBe("inconclusive");
  });
});
