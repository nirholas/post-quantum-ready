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
