import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Post-Quantum Ready",
    short_name: "PQ Ready",
    description:
      "Grade any website's TLS for hybrid ML-KEM and its certificate chain, and scan any repo for quantum-vulnerable crypto.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0a7f53",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { src: "/icon-512.png", type: "image/png", sizes: "512x512", purpose: "any" },
    ],
  };
}
