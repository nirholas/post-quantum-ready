import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import {
  MCP_URL,
  REPO_URL,
  SITE_DESCRIPTION,
  SITE_TITLE,
  SITE_URL,
  UPSTREAM_REPO_URL,
} from "@/lib/site-content";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  applicationName: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: [
    "post-quantum TLS",
    "X25519MLKEM768",
    "ML-KEM",
    "TLS 1.3",
    "X.509 certificate chain",
    "ECDSA P-256 CA",
    "MCP server",
  ],
  authors: [{ name: "nirholas", url: "https://github.com/nirholas" }],
  creator: "nirholas",
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/",
  },
  other: {
    "is-agentic-site-type": "app",
  },
  openGraph: {
    url: SITE_URL,
    siteName: SITE_TITLE,
    title: SITE_TITLE,
    description:
      "Live TLS 1.3 handshake probe scoring post-quantum traffic encryption (X25519MLKEM768) and certificate authentication.",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Post-Quantum Ready: live ML-KEM TLS handshake and certificate chain readiness scanner.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description:
      "Score any website on post-quantum TLS key exchange (ML-KEM) and certificate readiness.",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Post-Quantum Ready: live ML-KEM TLS handshake and certificate chain readiness scanner.",
      },
    ],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Post-Quantum Ready",
      url: SITE_URL,
      sameAs: [REPO_URL, UPSTREAM_REPO_URL],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "technical support",
        url: `${SITE_URL}/contact`,
        availableLanguage: "English",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_TITLE,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      sameAs: [REPO_URL],
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#application`,
      name: SITE_TITLE,
      url: `${SITE_URL}/`,
      description: SITE_DESCRIPTION,
      applicationCategory: "SecurityApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      keywords: [
        "post-quantum TLS",
        "X25519MLKEM768",
        "ML-KEM",
        "X.509 certificate chain",
        "MCP server",
      ],
      softwareHelp: `${SITE_URL}/docs`,
      featureList: [
        "Live raw TLS 1.3 X25519MLKEM768 handshake probe",
        "Full X.509 DER certificate chain inspection",
        "Chrome and Apple March 15, 2027 ECDSA P-256 CA distrust detection",
        `Public Streamable HTTP MCP server at ${MCP_URL}`,
      ],
      author: {
        "@type": "Person",
        name: "nirholas",
        url: "https://github.com/nirholas",
      },
      isBasedOn: UPSTREAM_REPO_URL,
      license: "https://opensource.org/licenses/MIT",
      publisher: { "@id": `${SITE_URL}/#organization` },
      sameAs: [REPO_URL],
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-white text-[#171717] font-sans antialiased selection:bg-[#171717] selection:text-white">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
      </body>
    </html>
  );
}
