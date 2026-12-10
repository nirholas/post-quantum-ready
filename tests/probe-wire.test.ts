import { describe, expect, it } from "vitest";
import {
  buildClientHello,
  buildCnsa2ClientHello,
  buildPqPreferenceClientHello,
  classifyCnsa2Attempt,
  classifyPqPreference,
  parseServerHelloFromBuffer,
  type KeyExchangeProbeResult,
  type WireOutcome,
} from "@/lib/tls-probe";
import { buildAlertRecord, buildServerHelloRecords, parseClientHello } from "./fixtures/tls-records";

function parsed(buf: Buffer): KeyExchangeProbeResult {
  const result = parseServerHelloFromBuffer(buf);
  if (result === "need-more" || "alert" in result) throw new Error("expected a parsed hello");
  return result;
}

const helloOutcome = (buf: Buffer): WireOutcome => ({ kind: "hello", hello: parsed(buf) });

describe("parseServerHelloFromBuffer", () => {
  it("accepts a ServerHello that selects X25519MLKEM768", () => {
    const hello = parsed(buildServerHelloRecords({ group: 0x11ec, version: 0x0304 }));
    expect(hello.tlsVersion).toBe("TLSv1.3");
    expect(hello.helloRetryRequest).toBe(false);
    expect(hello.keyExchangeGroup?.name).toBe("X25519MLKEM768");
    expect(hello.keyExchangeGroup?.category).toBe("pq-hybrid");
    expect(hello.serverKeyShareBytes).toBe(1120);
    expect(hello.cipherSuite).toBe("TLS_AES_256_GCM_SHA384");
  });

  it("recognises a HelloRetryRequest to X25519MLKEM768 by its fixed random", () => {
    const hello = parsed(buildServerHelloRecords({ hrr: true, group: 0x11ec, version: 0x0304 }));
    expect(hello.helloRetryRequest).toBe(true);
    expect(hello.keyExchangeGroup?.id).toBe(0x11ec);
    expect(hello.serverKeyShareBytes).toBeNull();
  });

  it("parses a classical X25519 ServerHello with a 32-byte share", () => {
    const hello = parsed(buildServerHelloRecords({ group: 0x001d, version: 0x0304 }));
    expect(hello.keyExchangeGroup?.name).toBe("X25519");
    expect(hello.serverKeyShareBytes).toBe(32);
  });

  it("returns the alert description for an alert record", () => {
    expect(parseServerHelloFromBuffer(buildAlertRecord(40))).toEqual({ alert: 40 });
    expect(parseServerHelloFromBuffer(buildAlertRecord(70))).toEqual({ alert: 70 });
  });

  it("asks for more bytes until the whole record has arrived", () => {
    const full = buildServerHelloRecords({ group: 0x11ec, version: 0x0304 });
    expect(parseServerHelloFromBuffer(full.subarray(0, 3))).toBe("need-more");
    expect(parseServerHelloFromBuffer(full.subarray(0, full.length - 1))).toBe("need-more");
  });

  it("reassembles a handshake message split across two records", () => {
    const hello = parsed(buildServerHelloRecords({ hrr: true, group: 0x11ec, version: 0x0304, splitHandshakeAt: 20 }));
    expect(hello.helloRetryRequest).toBe(true);
    expect(hello.keyExchangeGroup?.id).toBe(0x11ec);
  });

  it("reports a TLS 1.2 ServerHello without key_share as TLSv1.2 and no group", () => {
    const hello = parsed(buildServerHelloRecords({ cipher: 0xc030 }));
    expect(hello.tlsVersion).toBe("TLSv1.2");
    expect(hello.keyExchangeGroup).toBeNull();
    expect(hello.cipherSuite).toBe("TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384");
  });
});

describe("ClientHello builders", () => {
  it("keeps the default hello shape: PQ share first, then X25519", () => {
    const hello = parseClientHello(buildClientHello("example.test", true));
    expect(hello.sni).toBe("example.test");
    expect(hello.supportedVersions).toEqual([0x0304, 0x0303]);
    expect(hello.supportedGroups[0]).toBe(0x11ec);
    expect(hello.keyShares).toEqual([
      { group: 0x11ec, length: 1216 },
      { group: 0x001d, length: 32 },
    ]);
  });

  it("keeps the classical fallback hello free of PQ groups and shares", () => {
    const hello = parseClientHello(buildClientHello("example.test", false));
    expect(hello.supportedGroups).toEqual([0x001d, 0x0017, 0x0018, 0x0019]);
    expect(hello.keyShares).toEqual([{ group: 0x001d, length: 32 }]);
  });

  it("preference hello lists X25519MLKEM768 first but shares only X25519", () => {
    const hello = parseClientHello(buildPqPreferenceClientHello("example.test"));
    expect(hello.handshakeType).toBe(0x01);
    expect(hello.recordType).toBe(0x16);
    expect(hello.supportedGroups[0]).toBe(0x11ec);
    expect(hello.supportedGroups).toContain(0x001d);
    expect(hello.keyShares).toEqual([{ group: 0x001d, length: 32 }]);
    expect(hello.supportedVersions).toContain(0x0304);
  });

  it("CNSA 2.0 hybrid hello offers only 0x11ed with a 97 + 1568 = 1665 byte share", () => {
    const hello = parseClientHello(buildCnsa2ClientHello("example.test", 0x11ed));
    expect(hello.supportedGroups).toEqual([0x11ed]);
    expect(hello.keyShares).toEqual([{ group: 0x11ed, length: 1665 }]);
    expect(hello.sni).toBe("example.test");
  });

  it("CNSA 2.0 pure hello offers only MLKEM1024 with a 1568 byte encapsulation key", () => {
    const hello = parseClientHello(buildCnsa2ClientHello("example.test", 0x0202));
    expect(hello.supportedGroups).toEqual([0x0202]);
    expect(hello.keyShares).toEqual([{ group: 0x0202, length: 1568 }]);
  });

  it("starts the hybrid share with an uncompressed P-384 point and ends with the ML-KEM key", () => {
    const hello = parseClientHello(buildCnsa2ClientHello("example.test", 0x11ed));
    const share = hello.keyShareData[0];
    expect(share[0]).toBe(0x04);
    const again = parseClientHello(buildCnsa2ClientHello("example.test", 0x0202)).keyShareData[0];
    expect(share.subarray(97).equals(again)).toBe(true);
  });

  it("uses a fresh random per hello but a stable key share per process", () => {
    const a = buildPqPreferenceClientHello("example.test");
    const b = buildPqPreferenceClientHello("example.test");
    expect(a.equals(b)).toBe(false);
    expect(parseClientHello(a).keyShares).toEqual(parseClientHello(b).keyShares);
  });
});

describe("classifyPqPreference", () => {
  it("prefers-pq on a HelloRetryRequest selecting X25519MLKEM768", () => {
    const result = classifyPqPreference(
      helloOutcome(buildServerHelloRecords({ hrr: true, group: 0x11ec, version: 0x0304 }))
    );
    expect(result.verdict).toBe("prefers-pq");
    expect(result.selectedGroup?.hex).toBe("0x11ec");
  });

  it("accepts-classical when the server takes the X25519 share", () => {
    const result = classifyPqPreference(helloOutcome(buildServerHelloRecords({ group: 0x001d, version: 0x0304 })));
    expect(result.verdict).toBe("accepts-classical");
    expect(result.selectedGroup?.name).toBe("X25519");
  });

  it("accepts-classical for a TLS 1.2 ServerHello (no PQ possible)", () => {
    const result = classifyPqPreference(helloOutcome(buildServerHelloRecords({ cipher: 0xc02f })));
    expect(result).toEqual({ verdict: "accepts-classical", selectedGroup: null });
  });

  it("inconclusive on alerts, closes and unreachable hosts", () => {
    expect(classifyPqPreference({ kind: "alert", description: 40 }).verdict).toBe("inconclusive");
    expect(classifyPqPreference({ kind: "closed" }).verdict).toBe("inconclusive");
    expect(classifyPqPreference({ kind: "unreachable" }).verdict).toBe("inconclusive");
  });

  it("inconclusive when a HelloRetryRequest names a group that was never offered first", () => {
    const result = classifyPqPreference(helloOutcome(buildServerHelloRecords({ hrr: true, group: 0x0017, version: 0x0304 })));
    expect(result.verdict).toBe("inconclusive");
  });
});

describe("classifyCnsa2Attempt", () => {
  it("counts a ServerHello that selects the offered group as supported", () => {
    const verdict = classifyCnsa2Attempt(
      helloOutcome(buildServerHelloRecords({ group: 0x11ed, shareLength: 1665, version: 0x0304 })),
      0x11ed
    );
    expect(verdict).toMatchObject({ state: "supported", via: "server-hello" });
  });

  it("counts a HelloRetryRequest selecting the offered group as supported", () => {
    const verdict = classifyCnsa2Attempt(
      helloOutcome(buildServerHelloRecords({ hrr: true, group: 0x0202, version: 0x0304 })),
      0x0202
    );
    expect(verdict).toMatchObject({ state: "supported", via: "hello-retry-request" });
  });

  it("treats a handshake_failure alert as unsupported", () => {
    expect(classifyCnsa2Attempt({ kind: "alert", description: 40 }, 0x11ed)).toEqual({ state: "unsupported" });
  });

  it("treats a different selected group as unsupported", () => {
    const verdict = classifyCnsa2Attempt(
      helloOutcome(buildServerHelloRecords({ group: 0x001d, version: 0x0304 })),
      0x11ed
    );
    expect(verdict).toEqual({ state: "unsupported" });
  });

  it("treats a reset after the hello as unsupported but a timeout as inconclusive", () => {
    expect(classifyCnsa2Attempt({ kind: "closed" }, 0x11ed)).toEqual({ state: "unsupported" });
    expect(classifyCnsa2Attempt({ kind: "unreachable" }, 0x11ed)).toEqual({ state: "inconclusive" });
  });
});
