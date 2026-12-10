import type { Metadata } from "next";
import { DocShell } from "@/components/doc-shell";
import { CodeScanner } from "@/components/code-scanner";

export const metadata: Metadata = {
  title: "Post-Quantum Code Scanner - Post-Quantum Ready",
  description:
    "Scan any public GitHub repository for quantum-vulnerable cryptography: classical key exchange (ECDH, X25519, RSA-OAEP, NaCl boxes), TLS settings that block ML-KEM, Node, Go and Debian runtimes without ML-KEM, weak symmetric crypto and classical signatures. File and line findings, free, nothing stored.",
  alternates: { canonical: "/code" },
};

export default function CodePage() {
  return (
    <DocShell
      title="Post-quantum code scanner"
      subtitle="Your TLS grade covers the wire. This covers your code: key exchange, TLS settings, runtimes, symmetric crypto and signatures that quantum computers break, with file and line."
    >
      <CodeScanner />
      <section aria-labelledby="classes-heading" className="mt-10">
        <h2 id="classes-heading" className="text-[18px] font-semibold tracking-[-0.02em] text-[#171717]">
          What it looks for
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[#666666]">
          <li><strong className="font-medium text-[#171717]">Classical key exchange</strong>: ECDH, X25519, NaCl and libsodium boxes, RSA-OAEP, ECIES in JS, TS, Python, Go and Rust. Recorded ciphertext can be decrypted later (harvest now, decrypt later). Fix first.</li>
          <li><strong className="font-medium text-[#171717]">TLS settings that block ML-KEM</strong>: pinned curves without X25519MLKEM768, TLS 1.0 and 1.1.</li>
          <li><strong className="font-medium text-[#171717]">Runtimes without ML-KEM</strong>: Node images before 22.20 and 24.5, Go before 1.24, distro OpenSSL 3.0.</li>
          <li><strong className="font-medium text-[#171717]">Weak symmetric crypto</strong>: AES-128 (Grover&apos;s algorithm halves its strength), DES, RC4 and HMAC over MD5 or SHA-1.</li>
          <li><strong className="font-medium text-[#171717]">Classical signatures</strong>: ECDSA, Ed25519, RSA signing. Not harvestable, so plan the ML-DSA move on your own schedule.</li>
          <li><strong className="font-medium text-[#171717]">Blockchain keys</strong>: reported separately, since they change only through a protocol upgrade.</li>
        </ul>
        <p className="mt-3 text-[#666666]">
          Also available as <code className="font-mono text-[13px] text-[#171717]">npx post-quantum-ready code</code>, the{" "}
          <code className="font-mono text-[13px] text-[#171717]">scan_repository</code> and{" "}
          <code className="font-mono text-[13px] text-[#171717]">scan_source</code> MCP tools, and{" "}
          <code className="font-mono text-[13px] text-[#171717]">GET /api/v1/scan-repo?repo=owner/name</code>.
        </p>
      </section>
    </DocShell>
  );
}
