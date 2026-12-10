# Security policy

Report vulnerabilities privately through [GitHub security advisories](https://github.com/nirholas/post-quantum-ready/security/advisories/new). Please do not open a public issue for a vulnerability.

In scope: the scanner at https://postquantumready.dev, its API and MCP endpoints, the `post-quantum-ready` npm package, and this repository. Expect a first response within 72 hours.

<!-- pq-crypto:start -->
## Cryptography and post-quantum readiness

Reviewed 2026-12-10 against NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), NIST IR 8547 and NSA CNSA 2.0.

| Area | What this repository uses | Quantum status |
|---|---|---|
| Transport (Node.js) | The service runs on `node:24-slim` (Dockerfile) and `engines.node` is `>=22.20`. | Node 22.20+ and 24.5+ bundle OpenSSL 3.5, which offers X25519MLKEM768 (X25519 plus ML-KEM-768, FIPS 203) by default on every outbound and inbound TLS connection. |
| Post-quantum key exchange (probe) | The TLS probe in `src/lib/tls-probe.ts` builds its own ClientHello with real X25519MLKEM768 and SecP384r1MLKEM1024 key shares from `@noble/post-quantum` (ML-KEM-768 and ML-KEM-1024) to see which group a server selects. The keys exist only to elicit the server's choice; no session completes and no data is protected with them. | FIPS 203 ML-KEM in use. The classical X25519 and P-384 halves are there because the hybrid groups define them. |
| Certificate signatures | `src/lib/asn1.ts` names certificate signature algorithms by OID, including ML-DSA and HashML-DSA (FIPS 204) and SLH-DSA (FIPS 205), to grade what a scanned server presents. It verifies no signatures itself. | Recognizes post-quantum certificates already. Classical certificate chains on scanned sites are reported, not used. |
| Source scanner | The rule table (`src/lib/code-scan.ts`), its fixtures and the probe have to name the classical primitives they look for; they carry `pq-allow-file` markers with the reason. | The scanner run on this repository reports no unallowed findings. |

Dates that apply: NIST IR 8547 (final, October 2026) deprecates quantum-vulnerable signatures and key establishment (RSA, ECDSA, EdDSA, ECDH) after 2030 and disallows them after 2035, and disallows 112-bit symmetric ciphers in 2030. CNSA 2.0 requires quantum-resistant algorithms in new US National Security System acquisitions from 2027-01-01. AES-256 and SHA-256 or stronger keep their security margin against quantum search.

Report a weakness in this section the same way as any other vulnerability. To re-run the source scan: `npx post-quantum-ready code .`
<!-- pq-crypto:end -->
