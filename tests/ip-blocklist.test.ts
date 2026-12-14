// SSRF blocklist: targets the probe must refuse, and public addresses it must allow.
import { describe, expect, it } from "vitest";
import { isPrivateOrReservedIp } from "@/lib/tls-probe";

describe("isPrivateOrReservedIp", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "64:ff9b::7f00:1", "2001:db8::1",
    "::ffff:127.0.0.1", "::ffff:10.0.0.1",
    // Deprecated or tunnelling forms (regressions: these were allowed before).
    "::127.0.0.1", "::7f00:1", "::a00:1", "fec0::1", "feff::1", "100::1", "2001:0:4136:e378::1", "2002:7f00:1::1",
    "2002:a00:1::", "0:0:0:0:0:ffff:192.168.0.1", "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(true);
  });

  it.each(["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111", "2a00:1450:4001:80b::200e", "::ffff:8.8.8.8", "2002:808:808::1"])(
    "allows %s",
    (ip) => {
      expect(isPrivateOrReservedIp(ip)).toBe(false);
    }
  );
});
