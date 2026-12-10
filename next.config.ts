import path from "node:path";
import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  turbopack: {
    root: path.resolve(__dirname),
  },
  async headers() {
    return [
      {
        source: "/((?!embed/).*)",
        headers: SECURITY_HEADERS,
      },
      {
        // Report cards are meant to be framed by any site.
        source: "/embed/:path*",
        headers: SECURITY_HEADERS.filter((h) => h.key !== "X-Frame-Options"),
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "query", key: "domain", value: "(?<domain>.+)" }],
        destination: "/:domain",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
