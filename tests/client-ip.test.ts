import { afterEach, describe, expect, it } from "vitest";
import { getClientIp, isFromTrustedEdge } from "@/lib/scan-service";

function req(headers: Record<string, string>): Request {
  return new Request("https://origin.example/api/v1/check", { headers });
}

describe("getClientIp", () => {
  afterEach(() => {
    delete process.env.ORIGIN_SHARED_SECRET;
  });

  it("trusts CF-Connecting-IP when no origin secret is configured", () => {
    expect(getClientIp(req({ "cf-connecting-ip": "203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("trusts CF-Connecting-IP only with the matching origin secret", () => {
    process.env.ORIGIN_SHARED_SECRET = "s3cret-value";
    const viaWorker = req({ "cf-connecting-ip": "203.0.113.7", "x-origin-auth": "s3cret-value" });
    expect(isFromTrustedEdge(viaWorker)).toBe(true);
    expect(getClientIp(viaWorker)).toBe("203.0.113.7");
  });

  it("ignores a spoofed CF-Connecting-IP on direct origin calls and uses the platform hop", () => {
    process.env.ORIGIN_SHARED_SECRET = "s3cret-value";
    const direct = req({
      "cf-connecting-ip": "1.1.1.1",
      "x-origin-auth": "wrong",
      "x-forwarded-for": "9.9.9.9, 198.51.100.20",
    });
    expect(isFromTrustedEdge(direct)).toBe(false);
    expect(getClientIp(direct)).toBe("198.51.100.20");
  });
});

describe("rate limit subjects", () => {
  it("groups an IPv6 /64 into one bucket and keeps IPv4 as is", async () => {
    const { rateLimitSubject } = await import("@/lib/scan-service");
    expect(rateLimitSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:0DB8:0001:0002:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(rateLimitSubject("[2001:db8:1:2::9]")).toBe("2001:db8:1:2::/64");
    expect(rateLimitSubject("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(rateLimitSubject("::ffff:198.51.100.4")).toBe("198.51.100.4");
    expect(rateLimitSubject("0:0:0:0:0:ffff:198.51.100.4")).toBe("198.51.100.4");
    expect(rateLimitSubject("anonymous")).toBe("anonymous");
  });

  // Regression: each address in a /64 used to get its own quota.
  it("rotating addresses inside one IPv6 /64 does not reset the quota", async () => {
    const { checkRateLimit } = await import("@/lib/scan-service");
    let last;
    for (let i = 1; i <= 7; i++) last = checkRateLimit(`2001:db8:77:88::${i.toString(16)}`, "repo");
    expect(last?.allowed).toBe(false);
    expect(checkRateLimit("2001:db8:77:99::1", "repo").allowed).toBe(true);
  });
});
