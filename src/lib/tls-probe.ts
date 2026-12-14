// pq-allow-file: a TLS probe has to offer classical groups to test how servers answer.
import crypto from "node:crypto";
import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import { ml_kem1024, ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import {
  INCONCLUSIVE_CAA,
  INCONCLUSIVE_DNSSEC,
  probeCaa,
  probeDnssec,
  type CaaProbeResult,
  type DnssecProbeResult,
} from "./dns-probe";
import { parseX509Crypto, type ParsedCertCrypto } from "./asn1";
import type { ProviderInfo } from "@/components/provider-logo";

// Cached ephemeral key material for probing (generated once per cold start for speed)
let cachedKeyMaterial: {
  x25519Pub: Buffer;
  x25519Mlkem768Share: Buffer;
} | null = null;

function getProbeKeyMaterial() {
  if (cachedKeyMaterial) return cachedKeyMaterial;

  // Real X25519 public key (32 bytes from SPKI DER suffix)
  const { publicKey } = crypto.generateKeyPairSync("x25519");
  const spkiDer = publicKey.export({ format: "der", type: "spki" });
  const x25519Pub = Buffer.from(spkiDer.subarray(spkiDer.length - 32));

  // Real ML-KEM-768 encapsulation key (1184 bytes)
  const { publicKey: mlkemEk } = ml_kem768.keygen();
  // Wire format for X25519MLKEM768 (draft-ietf-tls-ecdhe-mlkem): mlkem768_ek (1184) || x25519_pk (32) = 1216 bytes
  const x25519Mlkem768Share = Buffer.concat([Buffer.from(mlkemEk), x25519Pub]);

  cachedKeyMaterial = { x25519Pub, x25519Mlkem768Share };
  return cachedKeyMaterial;
}

/** Lazily built key shares for the CNSA 2.0 probe (P-384 point and ML-KEM-1024 encapsulation key). */
let cachedCnsaMaterial: {
  secp384r1Point: Buffer;
  mlkem1024Ek: Buffer;
} | null = null;

function getCnsaKeyMaterial() {
  if (cachedCnsaMaterial) return cachedCnsaMaterial;
  const ecdh = crypto.createECDH("secp384r1");
  ecdh.generateKeys();
  // Uncompressed SEC1 point: 0x04 || X (48) || Y (48) = 97 bytes
  const secp384r1Point = Buffer.from(ecdh.getPublicKey());
  const { publicKey } = ml_kem1024.keygen();
  cachedCnsaMaterial = { secp384r1Point, mlkem1024Ek: Buffer.from(publicKey) };
  return cachedCnsaMaterial;
}

export interface NamedGroupInfo {
  id: number;
  hex: string;
  name: string;
  category:
    | "pq-hybrid"
    | "pq-pure"
    | "pq-legacy-draft"
    | "classical-interim"
    | "classical-256-ecc"
    | "unknown";
}

export const NAMED_GROUPS: Record<number, NamedGroupInfo> = {
  0x11ec: { id: 0x11ec, hex: "0x11ec", name: "X25519MLKEM768", category: "pq-hybrid" },
  0x11eb: { id: 0x11eb, hex: "0x11eb", name: "SecP256r1MLKEM768", category: "pq-hybrid" },
  0x11ed: { id: 0x11ed, hex: "0x11ed", name: "SecP384r1MLKEM1024", category: "pq-hybrid" },
  0x0202: { id: 0x0202, hex: "0x0202", name: "MLKEM1024", category: "pq-pure" },
  0x0201: { id: 0x0201, hex: "0x0201", name: "MLKEM768", category: "pq-pure" },
  0x0200: { id: 0x0200, hex: "0x0200", name: "MLKEM512", category: "pq-pure" },
  0x6399: { id: 0x6399, hex: "0x6399", name: "X25519Kyber768Draft00", category: "pq-legacy-draft" },
  0x001d: { id: 0x001d, hex: "0x001d", name: "X25519", category: "classical-256-ecc" },
  0x0017: { id: 0x0017, hex: "0x0017", name: "secp256r1 (P-256)", category: "classical-256-ecc" },
  0x0018: { id: 0x0018, hex: "0x0018", name: "secp384r1 (P-384)", category: "classical-interim" },
  0x0019: { id: 0x0019, hex: "0x0019", name: "secp521r1 (P-521)", category: "classical-interim" },
};

const CIPHER_SUITES: Record<
  number,
  { name: string; symmetric: string; symmetricBits: number; forwardSecrecy: boolean }
> = {
  0x1301: { name: "TLS_AES_128_GCM_SHA256", symmetric: "AES-128-GCM", symmetricBits: 128, forwardSecrecy: true },
  0x1302: { name: "TLS_AES_256_GCM_SHA384", symmetric: "AES-256-GCM", symmetricBits: 256, forwardSecrecy: true },
  0x1303: {
    name: "TLS_CHACHA20_POLY1305_SHA256",
    symmetric: "ChaCha20-Poly1305",
    symmetricBits: 256,
    forwardSecrecy: true,
  },
  0xc02b: {
    name: "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256",
    symmetric: "AES-128-GCM",
    symmetricBits: 128,
    forwardSecrecy: true,
  },
  0xc02c: {
    name: "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384",
    symmetric: "AES-256-GCM",
    symmetricBits: 256,
    forwardSecrecy: true,
  },
  0xc02f: {
    name: "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256",
    symmetric: "AES-128-GCM",
    symmetricBits: 128,
    forwardSecrecy: true,
  },
  0xc030: {
    name: "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384",
    symmetric: "AES-256-GCM",
    symmetricBits: 256,
    forwardSecrecy: true,
  },
  0xcca8: {
    name: "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256",
    symmetric: "ChaCha20-Poly1305",
    symmetricBits: 256,
    forwardSecrecy: true,
  },
  0xcca9: {
    name: "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
    symmetric: "ChaCha20-Poly1305",
    symmetricBits: 256,
    forwardSecrecy: true,
  },
  0x009c: { name: "TLS_RSA_WITH_AES_128_GCM_SHA256", symmetric: "AES-128-GCM", symmetricBits: 128, forwardSecrecy: false },
  0x009d: { name: "TLS_RSA_WITH_AES_256_GCM_SHA384", symmetric: "AES-256-GCM", symmetricBits: 256, forwardSecrecy: false },
  0x002f: { name: "TLS_RSA_WITH_AES_128_CBC_SHA", symmetric: "AES-128-CBC", symmetricBits: 128, forwardSecrecy: false },
  0x0035: { name: "TLS_RSA_WITH_AES_256_CBC_SHA", symmetric: "AES-256-CBC", symmetricBits: 256, forwardSecrecy: false },
  0x000a: { name: "TLS_RSA_WITH_3DES_EDE_CBC_SHA", symmetric: "3DES-CBC", symmetricBits: 112, forwardSecrecy: false },
};

const HRR_RANDOM = Buffer.from(
  "cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c",
  "hex"
);

/** Eight 16-bit groups of an IPv6 address, or null if it is not one. */
function ipv6Groups(ip: string): number[] | null {
  if (!net.isIPv6(ip)) return null;
  let text = ip.toLowerCase().replace(/%.*$/, "");
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (dotted) {
    const [a, b, c, d] = dotted[1].split(".").map(Number);
    text = text.slice(0, -dotted[1].length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const parts = tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  return parts.map((p) => parseInt(p, 16));
}

const v4FromGroups = (hi: number, lo: number) => `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;

// SSRF protection: reject private, loopback, link-local, NAT64, documentation, multicast, and reserved IPs
export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
    if (a === 192 && b === 88 && c === 99) return true; // deprecated 6to4 relay 192.88.99.0/24
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast & reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA fc00::/7
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // link-local fe80::/10
    }
    if (normalized.startsWith("ff")) return true; // multicast
    if (normalized.startsWith("64:ff9b:")) return true; // NAT64 RFC 6052 / 8215
    if (normalized.startsWith("2001:db8:")) return true; // IPv6 documentation
    if (normalized.startsWith("::ffff:")) {
      const v4 = normalized.slice(7);
      return isPrivateOrReservedIp(v4);
    }
    const g = ipv6Groups(normalized);
    if (!g) return true;
    if (g.slice(0, 6).every((x) => x === 0)) return true; // ::/96 IPv4-compatible (deprecated) and ::
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivateOrReservedIp(v4FromGroups(g[6], g[7]));
    if ((g[0] & 0xffc0) === 0xfec0) return true; // site-local fec0::/10 (deprecated)
    if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true; // discard 100::/64
    if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo 2001::/32 tunnels
    if (g[0] === 0x2002) return isPrivateOrReservedIp(v4FromGroups(g[1], g[2])); // 6to4 wraps an IPv4
    return false;
  }
  return true;
}

export function friendlyProbeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes("valid") ||
    msg.includes("raw IP") ||
    msg.includes("Local and internal") ||
    msg.includes("private or non-routable") ||
    msg.includes("Could not resolve DNS") ||
    msg.includes("No DNS records")
  ) {
    return msg;
  }
  if (msg.includes("TLS_ALERT_70") || msg.includes("protocol version")) {
    return "The server rejected our handshake because it only supports an unsupported or legacy TLS version.";
  }
  if (msg.includes("TLS_ALERT_40") || msg.includes("handshake failure")) {
    return "The server rejected our handshake. It may require cipher suites or signature algorithms we do not offer.";
  }
  if (msg.includes("TLS_ALERT_112") || msg.includes("unrecognized name")) {
    return "The server did not recognize this hostname over TLS (SNI mismatch).";
  }
  if (msg.startsWith("TLS_ALERT_")) {
    return "The server aborted the TLS handshake with a protocol alert.";
  }
  if (msg.includes("ECONNREFUSED")) {
    return "Connection refused on port 443. This host may not serve HTTPS.";
  }
  if (msg.includes("ETIMEDOUT") || msg.includes("timed out")) {
    return "Connection timed out on port 443. Please try again.";
  }
  if (msg.includes("ECONNRESET") || msg.includes("Connection closed")) {
    return "The server closed the connection before completing the TLS handshake.";
  }
  return "Could not complete a TLS handshake with this host on port 443.";
}

export function normalizeDomain(input: string): string {
  let raw = input.trim().toLowerCase();
  raw = raw.replace(/^https?:\/\//, "");
  raw = raw.split("/")[0] ?? "";
  raw = raw.split("?")[0] ?? "";
  raw = raw.split("#")[0] ?? "";
  // Strip port if provided (we always scan standard HTTPS 443)
  raw = raw.replace(/:\d+$/, "");
  raw = raw.replace(/\.$/, "");

  if (!raw || raw.length > 253) {
    throw new Error("Please enter a valid domain name (e.g. cloudflare.com).");
  }
  if (net.isIP(raw)) {
    throw new Error("Please enter a domain name rather than a raw IP address.");
  }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(raw)) {
    throw new Error("Please enter a valid public domain name (e.g. cloudflare.com).");
  }
  if (raw.endsWith(".local") || raw.endsWith(".internal") || raw.endsWith(".localhost")) {
    throw new Error("Local and internal domains cannot be scanned.");
  }
  return raw;
}

async function resolvePublicIp(hostname: string): Promise<{ ip: string; family: 4 | 6 }> {
  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`Could not resolve DNS for "${hostname}".`);
  }
  if (!addresses.length) {
    throw new Error(`No DNS records found for "${hostname}".`);
  }
  // Prefer IPv4 first for broad serverless network compatibility
  const sorted = [...addresses].sort((a, b) => a.family - b.family);
  for (const addr of sorted) {
    if (!isPrivateOrReservedIp(addr.address)) {
      return { ip: addr.address, family: addr.family === 6 ? 6 : 4 };
    }
  }
  throw new Error(`"${hostname}" resolves to a private or non-routable address.`);
}

function u16(val: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(val, 0);
  return b;
}

function u24(val: number): Buffer {
  const b = Buffer.alloc(3);
  b[0] = (val >> 16) & 0xff;
  b[1] = (val >> 8) & 0xff;
  b[2] = val & 0xff;
  return b;
}

function ext(type: number, body: Buffer): Buffer {
  return Buffer.concat([u16(type), u16(body.length), body]);
}

export interface ClientHelloKeyShare {
  group: number;
  data: Buffer;
}

export interface ClientHelloSpec {
  hostname: string;
  /** supported_groups in preference order. */
  groups: number[];
  /** key_share entries, in the order sent. */
  keyShares: ClientHelloKeyShare[];
}

const PROBE_CIPHER_IDS = [
  0x1302, // TLS_AES_256_GCM_SHA384
  0x1303, // TLS_CHACHA20_POLY1305_SHA256
  0x1301, // TLS_AES_128_GCM_SHA256
  0xc02c, // ECDHE-ECDSA-AES256-GCM-SHA384
  0xc030, // ECDHE-RSA-AES256-GCM-SHA384
  0xcca9, // ECDHE-ECDSA-CHACHA20-POLY1305
  0xcca8, // ECDHE-RSA-CHACHA20-POLY1305
  0xc02b, // ECDHE-ECDSA-AES128-GCM-SHA256
  0xc02f, // ECDHE-RSA-AES128-GCM-SHA256
  0x009d, // RSA-AES256-GCM
  0x009c, // RSA-AES128-GCM
];

const PROBE_SIGNATURE_ALGORITHMS = [
  0x0403, // ecdsa_secp256r1_sha256
  0x0804, // rsa_pss_rsae_sha256
  0x0401, // rsa_pkcs1_sha256
  0x0503, // ecdsa_secp384r1_sha384
  0x0805, // rsa_pss_rsae_sha384
  0x0501, // rsa_pkcs1_sha384
  0x0603, // ecdsa_secp521r1_sha512
  0x0806, // rsa_pss_rsae_sha512
  0x0601, // rsa_pkcs1_sha512
  0x0809, // rsa_pss_pss_sha256
  0x080a, // rsa_pss_pss_sha384
  0x080b, // rsa_pss_pss_sha512
  0x0807, // ed25519
  0x0808, // ed448
  0x0904, // mldsa44
  0x0905, // mldsa65
  0x0906, // mldsa87
];

/** Builds a TLS 1.3 ClientHello record with exactly the supported_groups and key_share entries given. */
export function buildClientHelloFromSpec(spec: ClientHelloSpec): Buffer {
  const legacyVersion = Buffer.from([0x03, 0x03]); // TLS 1.2
  const random = crypto.randomBytes(32);
  const sessionId = crypto.randomBytes(32);
  const cipherBuf = Buffer.concat(PROBE_CIPHER_IDS.map(u16));

  const extensions: Buffer[] = [];

  // 1. SNI (0x0000)
  const hostBytes = Buffer.from(spec.hostname, "ascii");
  const sniEntry = Buffer.concat([Buffer.from([0x00]), u16(hostBytes.length), hostBytes]);
  extensions.push(ext(0x0000, Buffer.concat([u16(sniEntry.length), sniEntry])));

  // 2. supported_versions (0x002b): TLS 1.3 (0x0304), TLS 1.2 (0x0303)
  extensions.push(ext(0x002b, Buffer.from([0x04, 0x03, 0x04, 0x03, 0x03])));

  // 3. supported_groups (0x000a)
  const groupBuf = Buffer.concat(spec.groups.map(u16));
  extensions.push(ext(0x000a, Buffer.concat([u16(groupBuf.length), groupBuf])));

  // 4. signature_algorithms (0x000d): classical (incl. P-521, Ed448, rsa_pss_pss_*) + ML-DSA
  const sigAlgBuf = Buffer.concat(PROBE_SIGNATURE_ALGORITHMS.map(u16));
  extensions.push(ext(0x000d, Buffer.concat([u16(sigAlgBuf.length), sigAlgBuf])));

  // 5. ec_point_formats (0x000b) for TLS 1.2 compatibility
  extensions.push(ext(0x000b, Buffer.from([0x01, 0x00])));

  // 6. ALPN (0x0010): h2, http/1.1
  const alpnList = Buffer.concat([
    Buffer.from([0x02]),
    Buffer.from("h2", "ascii"),
    Buffer.from([0x08]),
    Buffer.from("http/1.1", "ascii"),
  ]);
  extensions.push(ext(0x0010, Buffer.concat([u16(alpnList.length), alpnList])));

  // 7. psk_key_exchange_modes (0x002d): psk_dhe_ke (1)
  extensions.push(ext(0x002d, Buffer.from([0x01, 0x01])));

  // 8. key_share (0x0033)
  const sharesBuf = Buffer.concat(
    spec.keyShares.map((share) => Buffer.concat([u16(share.group), u16(share.data.length), share.data]))
  );
  extensions.push(ext(0x0033, Buffer.concat([u16(sharesBuf.length), sharesBuf])));

  const extBuf = Buffer.concat(extensions);

  const clientHelloBody = Buffer.concat([
    legacyVersion,
    random,
    Buffer.from([sessionId.length]),
    sessionId,
    u16(cipherBuf.length),
    cipherBuf,
    Buffer.from([0x01, 0x00]), // compression methods: null
    u16(extBuf.length),
    extBuf,
  ]);

  const handshakeMsg = Buffer.concat([Buffer.from([0x01]), u24(clientHelloBody.length), clientHelloBody]);

  // TLS Record header: Handshake (0x16), Legacy Record Version 0x0301, length
  return Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), u16(handshakeMsg.length), handshakeMsg]);
}

export function buildClientHello(hostname: string, includePqShares: boolean): Buffer {
  const { x25519Pub, x25519Mlkem768Share } = getProbeKeyMaterial();
  const groups = includePqShares
    ? [
        0x11ec, // X25519MLKEM768
        0x11eb, // SecP256r1MLKEM768
        0x11ed, // SecP384r1MLKEM1024
        0x0202, // MLKEM1024 (pure)
        0x0201, // MLKEM768 (pure)
        0x0200, // MLKEM512 (pure)
        0x6399, // X25519Kyber768Draft00
        0x001d, // X25519
        0x0017, // secp256r1
        0x0018, // secp384r1
        0x0019, // secp521r1
      ]
    : [0x001d, 0x0017, 0x0018, 0x0019];
  const keyShares: ClientHelloKeyShare[] = [];
  if (includePqShares) keyShares.push({ group: 0x11ec, data: x25519Mlkem768Share });
  keyShares.push({ group: 0x001d, data: x25519Pub });
  return buildClientHelloFromSpec({ hostname, groups, keyShares });
}

/**
 * ClientHello for the server-preference probe: X25519MLKEM768 is the first supported group but the
 * only key share is X25519. A server that prefers PQ must answer with a HelloRetryRequest asking for
 * 0x11ec; a server that merely supports it will accept the X25519 share.
 */
export function buildPqPreferenceClientHello(hostname: string): Buffer {
  const { x25519Pub } = getProbeKeyMaterial();
  return buildClientHelloFromSpec({
    hostname,
    groups: [0x11ec, 0x001d, 0x0017, 0x0018],
    keyShares: [{ group: 0x001d, data: x25519Pub }],
  });
}

/** CNSA 2.0 group the probe offers on its own: hybrid (0x11ed) or pure (0x0202) ML-KEM-1024. */
export type Cnsa2Group = 0x11ed | 0x0202;

/**
 * ClientHello offering only one ML-KEM-1024 group with a real key share. SecP384r1MLKEM1024 carries
 * a P-384 uncompressed point (97 bytes) followed by an ML-KEM-1024 encapsulation key (1568 bytes);
 * pure MLKEM1024 carries just the 1568-byte encapsulation key.
 */
export function buildCnsa2ClientHello(hostname: string, group: Cnsa2Group): Buffer {
  const { secp384r1Point, mlkem1024Ek } = getCnsaKeyMaterial();
  const data = group === 0x11ed ? Buffer.concat([secp384r1Point, mlkem1024Ek]) : mlkem1024Ek;
  return buildClientHelloFromSpec({ hostname, groups: [group], keyShares: [{ group, data }] });
}

export interface KeyExchangeProbeResult {
  tlsVersion: string;
  cipherSuiteId: number;
  cipherSuite: string;
  symmetricAlgorithm: string;
  symmetricBits: number;
  forwardSecrecy: boolean;
  keyExchangeGroup: NamedGroupInfo | null;
  helloRetryRequest: boolean;
  serverKeyShareBytes: number | null;
  probeMethod: "pq-client-hello" | "classical-fallback" | "legacy-only-fallback";
}

export function parseServerHelloFromBuffer(buf: Buffer): KeyExchangeProbeResult | "need-more" | { alert: number } {
  // Reassemble handshake bytes across one or more TLS records
  let offset = 0;
  const handshakeChunks: Buffer[] = [];

  while (offset + 5 <= buf.length) {
    const contentType = buf[offset];
    const recLen = buf.readUInt16BE(offset + 3);
    if (offset + 5 + recLen > buf.length) {
      return "need-more";
    }
    const payload = buf.subarray(offset + 5, offset + 5 + recLen);
    if (contentType === 0x15) {
      // TLS Alert
      const alertDesc = payload.length >= 2 ? payload[1] : 0;
      return { alert: alertDesc };
    }
    if (contentType === 0x16) {
      handshakeChunks.push(payload);
    }
    offset += 5 + recLen;
    // Once we have the complete first handshake message, parse it
    const hs = Buffer.concat(handshakeChunks);
    if (hs.length >= 4) {
      const hsType = hs[0];
      const hsLen = (hs[1] << 16) | (hs[2] << 8) | hs[3];
      if (hsType === 0x02 && hs.length >= 4 + hsLen) {
        const body = hs.subarray(4, 4 + hsLen);
        let p = 0;
        const legacyVer = body.readUInt16BE(p);
        p += 2;
        const serverRandom = body.subarray(p, p + 32);
        p += 32;
        const isHrr = serverRandom.equals(HRR_RANDOM);

        const sessLen = body[p++];
        p += sessLen;
        const cipherId = body.readUInt16BE(p);
        p += 2;
        p += 1; // compression method

        let negotiatedVersion = legacyVer;
        let selectedGroupId: number | null = null;
        let serverKeyShareBytes: number | null = null;

        if (p + 2 <= body.length) {
          const extTotalLen = body.readUInt16BE(p);
          p += 2;
          const extEnd = Math.min(p + extTotalLen, body.length);
          while (p + 4 <= extEnd) {
            const extType = body.readUInt16BE(p);
            const extLen = body.readUInt16BE(p + 2);
            p += 4;
            const extData = body.subarray(p, p + extLen);
            p += extLen;

            if (extType === 0x002b && extData.length >= 2) {
              negotiatedVersion = extData.readUInt16BE(0);
            } else if (extType === 0x0033 && extData.length >= 2) {
              selectedGroupId = extData.readUInt16BE(0);
              if (!isHrr && extData.length >= 4) {
                serverKeyShareBytes = extData.readUInt16BE(2);
              }
            }
          }
        }

        const tlsVersion =
          negotiatedVersion === 0x0304
            ? "TLSv1.3"
            : negotiatedVersion === 0x0303
              ? "TLSv1.2"
              : negotiatedVersion === 0x0302
                ? "TLSv1.1"
                : negotiatedVersion === 0x0301
                  ? "TLSv1.0"
                  : `0x${negotiatedVersion.toString(16)}`;

        const cipherInfo = CIPHER_SUITES[cipherId] ?? {
          name: `0x${cipherId.toString(16).padStart(4, "0")}`,
          symmetric: "Unknown",
          symmetricBits: 128,
          forwardSecrecy: tlsVersion === "TLSv1.3",
        };

        const groupInfo =
          selectedGroupId !== null
            ? (NAMED_GROUPS[selectedGroupId] ?? {
                id: selectedGroupId,
                hex: `0x${selectedGroupId.toString(16).padStart(4, "0")}`,
                name: `Group 0x${selectedGroupId.toString(16).padStart(4, "0")}`,
                category: "unknown" as const,
              })
            : null;

        return {
          tlsVersion,
          cipherSuiteId: cipherId,
          cipherSuite: cipherInfo.name,
          symmetricAlgorithm: cipherInfo.symmetric,
          symmetricBits: cipherInfo.symmetricBits,
          forwardSecrecy: tlsVersion === "TLSv1.3" ? true : cipherInfo.forwardSecrecy,
          keyExchangeGroup: groupInfo,
          helloRetryRequest: isHrr,
          serverKeyShareBytes,
          probeMethod: "pq-client-hello",
        };
      }
    }
  }

  return "need-more";
}

function runRawTlsProbe(
  ip: string,
  hostname: string,
  includePqShares: boolean,
  timeoutMs = 5500
): Promise<KeyExchangeProbeResult> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: ip, port: 443 });
    let buffer = Buffer.alloc(0);
    let settled = false;

    const done = (err: Error | null, res?: KeyExchangeProbeResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(res!);
    };

    const timer = setTimeout(() => {
      done(new Error("TLS handshake timed out on port 443."));
    }, timeoutMs);

    socket.on("connect", () => {
      try {
        const ch = buildClientHello(hostname, includePqShares);
        socket.write(ch);
      } catch (e) {
        done(e instanceof Error ? e : new Error("Failed to construct TLS ClientHello"));
      }
    });

    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const parsed = parseServerHelloFromBuffer(buffer);
      if (parsed === "need-more") {
        if (buffer.length > 65536) {
          done(new Error("Server response exceeded expected ServerHello size."));
        }
        return;
      }
      if ("alert" in parsed) {
        done(new Error(`TLS_ALERT_${parsed.alert}`));
        return;
      }
      parsed.probeMethod = includePqShares ? "pq-client-hello" : "classical-fallback";
      done(null, parsed);
    });

    socket.on("error", (err) => {
      done(err);
    });

    socket.on("close", () => {
      if (!settled) {
        done(new Error("Connection closed before ServerHello was received."));
      }
    });
  });
}

export interface CertChainItem {
  role: "leaf" | "intermediate" | "root";
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  lifetimeDays: number;
  daysRemaining: number;
  isExpired: boolean;
  fingerprint256: string;
  crypto: ParsedCertCrypto;
}

export interface CertProbeResult {
  available: boolean;
  error: string | null;
  authorized: boolean;
  authorizationError: string | null;
  protocol: string | null;
  cipherName: string | null;
  ephemeralKeyInfo: { type: string; name?: string; size?: number } | null;
  chain: CertChainItem[];
}

function formatDn(obj: Record<string, string | string[]> | undefined): string {
  if (!obj) return "Unknown";
  const cn = Array.isArray(obj.CN) ? obj.CN[0] : obj.CN;
  const o = Array.isArray(obj.O) ? obj.O[0] : obj.O;
  if (cn && o && cn !== o) return `${cn} (${o})`;
  return cn || o || "Unknown";
}

function runCertChainProbe(ip: string, hostname: string, timeoutMs = 5500): Promise<CertProbeResult> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const socket = tls.connect({
      host: ip,
      port: 443,
      servername: hostname,
      rejectUnauthorized: false,
      ALPNProtocols: ["h2", "http/1.1"],
    });

    const done = (err: Error | null, res?: CertProbeResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(res!);
    };

    const timer = setTimeout(() => {
      done(new Error("Certificate inspection timed out."));
    }, timeoutMs);

    socket.on("secureConnect", () => {
      try {
        const protocol = socket.getProtocol();
        const cipher = socket.getCipher();
        const eph = socket.getEphemeralKeyInfo();
        const ephemeralKeyInfo =
          eph && "type" in eph
            ? {
                type: eph.type,
                name: "name" in eph ? eph.name : undefined,
                size: "size" in eph ? eph.size : undefined,
              }
            : null;

        const peer = socket.getPeerCertificate(true);
        const chain: CertChainItem[] = [];
        const seen = new Set<string>();

        let current: tls.DetailedPeerCertificate | undefined = peer;
        let idx = 0;

        while (current && current.raw && current.raw.length > 0) {
          const fp = current.fingerprint256 || `idx-${idx}`;
          if (seen.has(fp)) break;
          seen.add(fp);

          const validFromDate = new Date(current.valid_from);
          const validToDate = new Date(current.valid_to);
          const now = Date.now();
          const lifetimeDays = Math.max(
            1,
            Math.round((validToDate.getTime() - validFromDate.getTime()) / (1000 * 60 * 60 * 24))
          );
          const daysRemaining = Math.round((validToDate.getTime() - now) / (1000 * 60 * 60 * 24));

          const parsedCrypto = parseX509Crypto(current.raw);
          const subjectStr = formatDn(current.subject as unknown as Record<string, string | string[]>);
          const issuerStr = formatDn(current.issuer as unknown as Record<string, string | string[]>);

          const isSelfSigned =
            Boolean(current.issuerCertificate) &&
            current.issuerCertificate.fingerprint256 === current.fingerprint256;
          // Cross-signed roots (e.g. GTS Root R4, ISRG Root X1) act as trust-store roots, not leaf-signing intermediates
          const isCrossSignedRoot = idx > 0 && !isSelfSigned && /\broot\b/i.test(subjectStr);

          const role: CertChainItem["role"] =
            idx === 0 ? "leaf" : isSelfSigned || isCrossSignedRoot ? "root" : "intermediate";

          chain.push({
            role,
            subject: subjectStr,
            issuer: issuerStr,
            validFrom: validFromDate.toISOString(),
            validTo: validToDate.toISOString(),
            lifetimeDays,
            daysRemaining,
            isExpired: now > validToDate.getTime() || now < validFromDate.getTime(),
            fingerprint256: current.fingerprint256 || "",
            crypto: parsedCrypto,
          });

          if (isSelfSigned || !current.issuerCertificate) break;
          current = current.issuerCertificate;
          idx++;
          if (idx > 8) break;
        }

        done(null, {
          available: true,
          error: null,
          authorized: socket.authorized,
          authorizationError: socket.authorizationError ? String(socket.authorizationError) : null,
          protocol,
          cipherName: cipher?.standardName || cipher?.name || null,
          ephemeralKeyInfo,
          chain,
        });
      } catch (e) {
        done(e instanceof Error ? e : new Error("Failed to inspect certificate chain."));
      }
    });

    socket.on("error", (err) => {
      done(err);
    });
  });
}

export interface HostingProbeResult {
  serverHeader: string | null;
  provider: ProviderInfo | null;
}

function detectProviderFromHeaders(
  headers: Record<string, string | string[] | undefined>
): ProviderInfo | null {
  const get = (k: string) => {
    const v = headers[k];
    return Array.isArray(v) ? v.join(" ").toLowerCase() : (v ?? "").toLowerCase();
  };
  const has = (k: string) => headers[k] !== undefined;

  const server = get("server");
  const via = get("via");

  // 1. Outer TLS-terminating CDNs / WAFs FIRST.
  // Origins behind a CDN (e.g. Vercel behind Cloudflare) can forward origin headers like
  // x-vercel-id through the proxy, so the outermost edge terminating TLS must take precedence.
  if (has("cf-ray") || server.includes("cloudflare")) {
    return { id: "cloudflare", name: "Cloudflare" };
  }
  if (
    server.includes("akamaighost") ||
    server.includes("akamai") ||
    has("x-akamai-transformed") ||
    has("akamai-grn") ||
    has("x-akamai-request-id") ||
    has("x-akamai-session-info")
  ) {
    return { id: "akamai", name: "Akamai" };
  }
  if (
    has("x-fastly-request-id") ||
    has("fastly-restarts") ||
    (has("x-served-by") && get("x-served-by").includes("cache-"))
  ) {
    return { id: "fastly", name: "Fastly" };
  }
  if (
    has("x-amz-cf-id") ||
    has("x-amz-cf-pop") ||
    via.includes("cloudfront") ||
    server === "cloudfront"
  ) {
    return { id: "cloudfront", name: "CloudFront" };
  }
  if (has("x-azure-ref") || has("x-fd-healthprobe")) {
    return { id: "azure", name: "Azure" };
  }
  const setCookie = get("set-cookie");
  if (
    get("x-cdn") === "imperva" ||
    has("x-iinfo") ||
    setCookie.includes("visid_incap_") ||
    setCookie.includes("incap_ses_")
  ) {
    return { id: "imperva", name: "Imperva" };
  }
  if (server.includes("bunnycdn") || has("cdn-pullzone")) {
    return { id: "bunny", name: "Bunny.net" };
  }

  // 2. Direct edge / hosting platforms (when terminating TLS directly)
  if (server === "vercel" || (has("x-vercel-id") && !server)) {
    return { id: "vercel", name: "Vercel" };
  }
  if (server === "netlify" || (has("x-nf-request-id") && !server)) {
    return { id: "netlify", name: "Netlify" };
  }
  if (server === "github.com" || has("x-github-request-id")) {
    return { id: "github", name: "GitHub" };
  }
  if (has("x-shopid") || has("x-sorting-hat-shopid") || get("powered-by").includes("shopify")) {
    return { id: "shopify", name: "Shopify" };
  }
  if (server.startsWith("fly/") || has("fly-request-id")) {
    return { id: "fly", name: "Fly.io" };
  }
  if (has("x-render-origin-server")) {
    return { id: "render", name: "Render" };
  }
  if (server.includes("squarespace")) {
    return { id: "squarespace", name: "Squarespace" };
  }
  if (has("x-wix-request-id")) {
    return { id: "wix", name: "Wix" };
  }
  if (
    server === "gws" ||
    server === "gse" ||
    server === "esf" ||
    server === "sffe" ||
    server === "google frontend" ||
    via.includes("1.1 google")
  ) {
    return { id: "google", name: "Google" };
  }
  if (
    server.startsWith("awselb") ||
    server === "amazons3" ||
    has("x-amzn-requestid") ||
    has("x-amz-request-id")
  ) {
    return { id: "aws", name: "AWS" };
  }

  return null;
}

function detectProviderFromNames(names: string[]): ProviderInfo | null {
  const joined = names.map((n) => n.toLowerCase()).join(" ");
  if (!joined) return null;

  // Outer TLS-terminating CDNs first
  if (
    joined.includes("akamai") ||
    joined.includes("edgekey.net") ||
    joined.includes("edgesuite.net") ||
    joined.includes("akamaiedge.net") ||
    joined.includes("akamaized.net")
  ) {
    return { id: "akamai", name: "Akamai" };
  }
  if (joined.includes("cloudflare")) return { id: "cloudflare", name: "Cloudflare" };
  if (joined.includes("fastly.net") || joined.includes("fastlylb.net")) {
    return { id: "fastly", name: "Fastly" };
  }
  if (joined.includes("cloudfront.net")) return { id: "cloudfront", name: "CloudFront" };
  if (joined.includes("incapdns.net") || joined.includes("impervadns.net")) {
    return { id: "imperva", name: "Imperva" };
  }
  if (joined.includes("b-cdn.net")) return { id: "bunny", name: "Bunny.net" };
  if (
    joined.includes("azurefd.net") ||
    joined.includes("azureedge.net") ||
    joined.includes("trafficmanager.net") ||
    joined.includes("azure.com")
  ) {
    return { id: "azure", name: "Azure" };
  }

  // Direct hosting platforms
  if (joined.includes("vercel-dns.com") || joined.includes("vercel.app") || joined.includes("now.sh")) {
    return { id: "vercel", name: "Vercel" };
  }
  if (joined.includes("netlify.app") || joined.includes("netlifyglobalcdn.com")) {
    return { id: "netlify", name: "Netlify" };
  }
  if (joined.includes("github.io") || joined.includes("github.com")) {
    return { id: "github", name: "GitHub" };
  }
  if (joined.includes("myshopify.com") || joined.includes("shopify.com")) {
    return { id: "shopify", name: "Shopify" };
  }
  if (joined.includes("fly.dev") || joined.includes("fly.io")) return { id: "fly", name: "Fly.io" };
  if (joined.includes("onrender.com")) return { id: "render", name: "Render" };
  if (joined.includes("squarespace.com")) return { id: "squarespace", name: "Squarespace" };
  if (
    joined.includes("1e100.net") ||
    joined.includes("googleusercontent.com") ||
    joined.includes("googlehosted.com")
  ) {
    return { id: "google", name: "Google" };
  }
  if (joined.includes("amazonaws.com") || joined.includes("awsglobalaccelerator.com")) {
    return { id: "aws", name: "AWS" };
  }

  return null;
}

interface AsnInfo {
  asn: number;
  org: string;
}

const ASN_CACHE_MAX = 500;
const ASN_CACHE_TTL_MS = 60 * 60 * 1000;
const ipAsnCache = new Map<string, { value: AsnInfo | null; expiresAt: number }>();

const KNOWN_NUMERIC_ASNS = new Set([
  54113, // Fastly
  13335, 209242, 395747, 394536, 132892, // Cloudflare
  20940, 16625, 33905, 35994, 32787, 12222, 21342, 23454, 23455, 18680, 24319, // Akamai
  19551, // Imperva / Incapsula
  200325, 40027, 212238, // Bunny
  40509, // Fly.io
  36459, // GitHub
  16509, 14618, // AWS
  15169, 396982, // Google
  8075, 8068, 8069, // Microsoft / Azure
]);

function expandIpv6NibblesReversed(ip: string): string | null {
  const clean = ip.split("%")[0];
  const halves = clean.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").filter(Boolean) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right].map((g) => g.padStart(4, "0"));
  if (groups.length !== 8) return null;
  return groups.join("").split("").reverse().join(".");
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

async function lookupIpAsn(ip: string): Promise<AsnInfo | null> {
  const now = Date.now();
  const cached = ipAsnCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  let query: string | null = null;
  if (net.isIPv4(ip)) {
    query = `${ip.split(".").reverse().join(".")}.origin.asn.cymru.com`;
  } else if (net.isIPv6(ip)) {
    const rev = expandIpv6NibblesReversed(ip);
    if (rev) query = `${rev}.origin6.asn.cymru.com`;
  }
  if (!query) return null;

  const records = await withTimeout(dns.resolveTxt(query), 1200, null);
  if (!records || records.length === 0) return null;

  const line = records[0].join("");
  const asnStr = line.split("|")[0]?.trim().split(/\s+/)[0];
  const asn = asnStr ? Number.parseInt(asnStr, 10) : Number.NaN;
  if (!Number.isFinite(asn) || asn <= 0) return null;

  // Skip the second AS-org TXT lookup when the numeric ASN is already known
  let org = "";
  if (!KNOWN_NUMERIC_ASNS.has(asn)) {
    const orgRecords = await withTimeout(dns.resolveTxt(`AS${asn}.asn.cymru.com`), 900, null);
    if (orgRecords && orgRecords.length > 0) {
      const orgLine = orgRecords[0].join("");
      org = orgLine.split("|").pop()?.trim() ?? "";
    }
  }

  const result: AsnInfo = { asn, org };
  if (ipAsnCache.size >= ASN_CACHE_MAX) {
    const oldestKey = ipAsnCache.keys().next().value;
    if (oldestKey) ipAsnCache.delete(oldestKey);
  }
  ipAsnCache.set(ip, { value: result, expiresAt: now + ASN_CACHE_TTL_MS });
  return result;
}

// Dedicated edge/CDN ASNs where the network owning the IP is definitively terminating TLS in front.
// Shared IaaS clouds (AWS, GCP, Azure) are intentionally excluded here so PaaS/CDN headers
// (Vercel, Netlify, CloudFront, GitHub, Render, etc.) can identify the actual front-end platform.
function detectDedicatedEdgeProviderFromAsn(info: AsnInfo | null): ProviderInfo | null {
  if (!info) return null;
  const { asn } = info;
  const org = info.org.toLowerCase();

  if (asn === 54113 || org.includes("fastly")) {
    return { id: "fastly", name: "Fastly" };
  }
  if (
    asn === 13335 ||
    asn === 209242 ||
    asn === 395747 ||
    asn === 394536 ||
    asn === 132892 ||
    org.includes("cloudflare")
  ) {
    return { id: "cloudflare", name: "Cloudflare" };
  }
  if (
    asn === 20940 ||
    asn === 16625 ||
    asn === 33905 ||
    asn === 35994 ||
    asn === 32787 ||
    asn === 12222 ||
    asn === 21342 ||
    asn === 23454 ||
    asn === 23455 ||
    asn === 18680 ||
    asn === 24319 ||
    org.includes("akamai")
  ) {
    return { id: "akamai", name: "Akamai" };
  }
  if (asn === 19551 || org.includes("imperva") || org.includes("incapsula")) {
    return { id: "imperva", name: "Imperva" };
  }
  if (asn === 200325 || asn === 40027 || asn === 212238 || org.includes("bunnyway") || org.includes("bunnycdn")) {
    return { id: "bunny", name: "Bunny.net" };
  }
  if (asn === 40509 || org.includes("flyio") || org.includes("fly.io")) {
    return { id: "fly", name: "Fly.io" };
  }
  if (asn === 36459) {
    return { id: "github", name: "GitHub" };
  }

  return null;
}

function detectSharedCloudFallbackFromAsn(info: AsnInfo | null): ProviderInfo | null {
  if (!info) return null;
  const { asn } = info;
  const org = info.org.toLowerCase();

  if (asn === 16509 || asn === 14618 || org.includes("amazon")) {
    return { id: "aws", name: "AWS" };
  }
  if (asn === 15169 || asn === 396982 || org.includes("google")) {
    return { id: "google", name: "Google" };
  }
  if (asn === 8075 || asn === 8068 || asn === 8069 || org.includes("microsoft")) {
    return { id: "azure", name: "Azure" };
  }

  return null;
}

function runHeadHeaders(
  ip: string,
  hostname: string,
  timeoutMs = 2800
): Promise<Record<string, string | string[] | undefined>> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (headers: Record<string, string | string[] | undefined>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(headers);
    };

    const req = https.request(
      {
        host: ip,
        port: 443,
        path: "/",
        method: "HEAD",
        servername: hostname,
        rejectUnauthorized: false,
        headers: {
          Host: hostname,
          "User-Agent": "Mozilla/5.0 (compatible; post-quantum-ready/1.0; +https://github.com/nirholas/post-quantum-ready)",
        },
      },
      (res) => {
        const headers = res.headers;
        res.resume();
        done(headers);
      }
    );

    const timer = setTimeout(() => {
      req.destroy();
      done({});
    }, timeoutMs);

    req.on("error", () => done({}));
    req.end();
  });
}

async function runHostingProbe(ip: string, hostname: string): Promise<HostingProbeResult> {
  const [headers, cnames, ptrs, asnInfo] = await Promise.all([
    runHeadHeaders(ip, hostname),
    dns.resolveCname(hostname).catch(() => [] as string[]),
    dns.reverse(ip).catch(() => [] as string[]),
    lookupIpAsn(ip),
  ]);

  const serverHeader = typeof headers["server"] === "string" ? headers["server"] : null;
  const dedicatedEdgeAsnProvider = detectDedicatedEdgeProviderFromAsn(asnInfo);
  const headerProvider = detectProviderFromHeaders(headers);
  const dnsProvider = detectProviderFromNames([...cnames, ...ptrs]);
  const sharedCloudAsnProvider = detectSharedCloudFallbackFromAsn(asnInfo);

  // Dedicated CDN/edge BGP ASN is authoritative for who terminates TLS on port 443.
  // On shared IaaS clouds (AWS, GCP, Azure), headers and CNAMEs distinguish PaaS/CDN fronts.
  const provider =
    dedicatedEdgeAsnProvider ?? headerProvider ?? dnsProvider ?? sharedCloudAsnProvider;

  return { serverHeader, provider };
}

export type TriState = "accepted" | "rejected" | "inconclusive";

const LEGACY_BROAD_CIPHERS = [
  0xc02f, // ECDHE-RSA-AES128-GCM-SHA256
  0xc030, // ECDHE-RSA-AES256-GCM-SHA384
  0xc02b, // ECDHE-ECDSA-AES128-GCM-SHA256
  0xc02c, // ECDHE-ECDSA-AES256-GCM-SHA384
  0xc013, // ECDHE-RSA-AES128-SHA
  0xc014, // ECDHE-RSA-AES256-SHA
  0xc009, // ECDHE-ECDSA-AES128-SHA
  0xc00a, // ECDHE-ECDSA-AES256-SHA
  0x009d, // RSA-AES256-GCM-SHA384
  0x009c, // RSA-AES128-GCM-SHA256
  0x0035, // RSA-AES256-CBC-SHA
  0x002f, // RSA-AES128-CBC-SHA
  0x000a, // RSA-3DES-EDE-CBC-SHA
];

const NON_PFS_RSA_CIPHERS = [
  0x009d, // TLS_RSA_WITH_AES_256_GCM_SHA384
  0x009c, // TLS_RSA_WITH_AES_128_GCM_SHA256
  0x0035, // TLS_RSA_WITH_AES_256_CBC_SHA
  0x002f, // TLS_RSA_WITH_AES_128_CBC_SHA
  0x000a, // TLS_RSA_WITH_3DES_EDE_CBC_SHA
];

function buildLegacyVersionClientHello(
  hostname: string,
  versionLow: 0x01 | 0x02 | 0x03,
  cipherIds: number[]
): Buffer {
  const version = Buffer.from([0x03, versionLow]);
  const random = crypto.randomBytes(32);
  const cipherBuf = Buffer.concat(cipherIds.map(u16));

  const extensions: Buffer[] = [];
  const hostBytes = Buffer.from(hostname, "ascii");
  const sniEntry = Buffer.concat([Buffer.from([0x00]), u16(hostBytes.length), hostBytes]);
  extensions.push(ext(0x0000, Buffer.concat([u16(sniEntry.length), sniEntry])));

  const groupBuf = Buffer.concat([0x0017, 0x0018, 0x0019, 0x001d].map(u16));
  extensions.push(ext(0x000a, Buffer.concat([u16(groupBuf.length), groupBuf])));
  extensions.push(ext(0x000b, Buffer.from([0x01, 0x00])));

  if (versionLow >= 0x03) {
    const sigAlgs = [
      0x0403, 0x0804, 0x0401, 0x0503, 0x0805, 0x0501, 0x0603, 0x0806, 0x0601, 0x0809, 0x080a,
      0x080b, 0x0807, 0x0808, 0x0201, 0x0203,
    ];
    const sigAlgBuf = Buffer.concat(sigAlgs.map(u16));
    extensions.push(ext(0x000d, Buffer.concat([u16(sigAlgBuf.length), sigAlgBuf])));
  }

  const extBuf = Buffer.concat(extensions);

  const clientHelloBody = Buffer.concat([
    version,
    random,
    Buffer.from([0x00]),
    u16(cipherBuf.length),
    cipherBuf,
    Buffer.from([0x01, 0x00]),
    u16(extBuf.length),
    extBuf,
  ]);

  const handshakeMsg = Buffer.concat([Buffer.from([0x01]), u24(clientHelloBody.length), clientHelloBody]);
  return Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), u16(handshakeMsg.length), handshakeMsg]);
}

function probeClientHelloTriState(
  ip: string,
  helloBytes: Buffer,
  expectedVersion: "TLSv1.0" | "TLSv1.1" | "TLSv1.2",
  timeoutMs = 1500
): Promise<{ state: TriState; result?: KeyExchangeProbeResult }> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: ip, port: 443 });
    let buffer = Buffer.alloc(0);
    let settled = false;
    let connected = false;

    const done = (state: TriState, result?: KeyExchangeProbeResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({ state, result });
    };

    const timer = setTimeout(() => done("inconclusive"), timeoutMs);

    socket.on("connect", () => {
      connected = true;
      socket.write(helloBytes);
    });

    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const parsed = parseServerHelloFromBuffer(buffer);
      if (parsed === "need-more") {
        if (buffer.length > 32768) done("inconclusive");
        return;
      }
      if ("alert" in parsed) {
        done("rejected");
        return;
      }
      if (parsed.tlsVersion === expectedVersion) {
        done("accepted", parsed);
      } else {
        done("rejected");
      }
    });

    socket.on("error", (err: NodeJS.ErrnoException) => {
      if (connected && (err.code === "ECONNRESET" || err.code === "EPIPE")) {
        done("rejected");
      } else {
        done("inconclusive");
      }
    });
    socket.on("close", () => {
      if (!settled) {
        done(connected ? "rejected" : "inconclusive");
      }
    });
  });
}

// ---------------------------------------------------------------------------------------------
// Extended wire probes: server PQ preference (HelloRetryRequest) and CNSA 2.0 group support
// ---------------------------------------------------------------------------------------------

/** What came back after sending one ClientHello. Never rejects: failures are values. */
export type WireOutcome =
  | { kind: "hello"; hello: KeyExchangeProbeResult }
  | { kind: "alert"; description: number }
  | { kind: "closed" }
  | { kind: "unreachable" };

/** Sends one prebuilt ClientHello to the already-validated IP on port 443 and reads the first server flight. */
export function exchangeClientHello(ip: string, helloBytes: Buffer, timeoutMs: number): Promise<WireOutcome> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: ip, port: 443 });
    let buffer = Buffer.alloc(0);
    let settled = false;
    let connected = false;

    const done = (outcome: WireOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(outcome);
    };

    const timer = setTimeout(() => done({ kind: "unreachable" }), timeoutMs);

    socket.on("connect", () => {
      connected = true;
      socket.write(helloBytes);
    });

    socket.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      let parsed: ReturnType<typeof parseServerHelloFromBuffer>;
      try {
        parsed = parseServerHelloFromBuffer(buffer);
      } catch {
        done({ kind: "unreachable" });
        return;
      }
      if (parsed === "need-more") {
        if (buffer.length > 65536) done({ kind: "unreachable" });
        return;
      }
      if ("alert" in parsed) {
        done({ kind: "alert", description: parsed.alert });
        return;
      }
      done({ kind: "hello", hello: parsed });
    });

    socket.on("error", (err: NodeJS.ErrnoException) => {
      if (connected && (err.code === "ECONNRESET" || err.code === "EPIPE")) {
        done({ kind: "closed" });
      } else {
        done({ kind: "unreachable" });
      }
    });

    socket.on("close", () => {
      done(connected ? { kind: "closed" } : { kind: "unreachable" });
    });
  });
}

export type PqPreferenceVerdict = "prefers-pq" | "accepts-classical" | "inconclusive";

export interface PqPreferenceResult {
  /**
   * prefers-pq: the server answered an X25519-only key share with a HelloRetryRequest for
   * X25519MLKEM768. accepts-classical: it completed the handshake with the classical share.
   */
  verdict: PqPreferenceVerdict;
  /** Group named by the server (the HelloRetryRequest target or the accepted classical group). */
  selectedGroup: NamedGroupInfo | null;
}

export const INCONCLUSIVE_PQ_PREFERENCE: PqPreferenceResult = {
  verdict: "inconclusive",
  selectedGroup: null,
};

export function classifyPqPreference(outcome: WireOutcome): PqPreferenceResult {
  if (outcome.kind !== "hello") return INCONCLUSIVE_PQ_PREFERENCE;
  const hello = outcome.hello;
  const group = hello.keyExchangeGroup;
  if (hello.helloRetryRequest) {
    if (group?.id === 0x11ec) return { verdict: "prefers-pq", selectedGroup: group };
    return { verdict: "inconclusive", selectedGroup: group };
  }
  if (group && (group.category === "pq-hybrid" || group.category === "pq-pure")) {
    // A PQ group cannot be selected without a share for it; treat as an unexpected response.
    return { verdict: "inconclusive", selectedGroup: group };
  }
  return { verdict: "accepts-classical", selectedGroup: group };
}

export async function probePqPreference(
  ip: string,
  hostname: string,
  timeoutMs = 4500
): Promise<PqPreferenceResult> {
  const outcome = await exchangeClientHello(ip, buildPqPreferenceClientHello(hostname), timeoutMs);
  return classifyPqPreference(outcome);
}

export interface Cnsa2ProbeResult {
  /** supported: a CNSA 2.0 ML-KEM-1024 group was accepted. unsupported: the server refused them. */
  state: "supported" | "unsupported" | "inconclusive";
  /** The ML-KEM-1024 group the server accepted or asked for. */
  group: NamedGroupInfo | null;
  via: "server-hello" | "hello-retry-request" | null;
  /** Groups offered, in the order they were tried. */
  attempted: string[];
}

export const INCONCLUSIVE_CNSA2: Cnsa2ProbeResult = {
  state: "inconclusive",
  group: null,
  via: null,
  attempted: [],
};

export type Cnsa2AttemptVerdict =
  | { state: "supported"; group: NamedGroupInfo; via: "server-hello" | "hello-retry-request" }
  | { state: "unsupported" }
  | { state: "inconclusive" };

export function classifyCnsa2Attempt(outcome: WireOutcome, target: Cnsa2Group): Cnsa2AttemptVerdict {
  if (outcome.kind === "unreachable") return { state: "inconclusive" };
  if (outcome.kind !== "hello") return { state: "unsupported" };
  const hello = outcome.hello;
  const group = hello.keyExchangeGroup;
  if (group?.id === target) {
    return { state: "supported", group, via: hello.helloRetryRequest ? "hello-retry-request" : "server-hello" };
  }
  return { state: "unsupported" };
}

export async function probeCnsa2(ip: string, hostname: string, attemptTimeoutMs = 2500): Promise<Cnsa2ProbeResult> {
  const attempted: string[] = [];
  for (const target of [0x11ed, 0x0202] as const) {
    attempted.push(NAMED_GROUPS[target].name);
    const verdict = classifyCnsa2Attempt(
      await exchangeClientHello(ip, buildCnsa2ClientHello(hostname, target), attemptTimeoutMs),
      target
    );
    if (verdict.state === "supported") {
      return { state: "supported", group: verdict.group, via: verdict.via, attempted };
    }
    if (verdict.state === "inconclusive") {
      return { state: "inconclusive", group: null, via: null, attempted };
    }
  }
  return { state: "unsupported", group: null, via: null, attempted };
}

export interface FullTlsProbeResult {
  domain: string;
  resolvedIp: string;
  scannedAt: string;
  durationMs: number;
  minTlsVersion: "TLSv1.0" | "TLSv1.1" | "TLSv1.2" | "TLSv1.3" | "inconclusive";
  acceptsRsaKeyExchange: TriState;
  rsaKeyExchangeCipher: string | null;
  hosting: HostingProbeResult;
  keyExchange: KeyExchangeProbeResult;
  certificates: CertProbeResult;
  /** Does the server ask a classical-only client to upgrade to X25519MLKEM768 (HelloRetryRequest)? */
  pqPreference: PqPreferenceResult;
  /** Does the server accept the CNSA 2.0 ML-KEM-1024 groups? */
  cnsa2: Cnsa2ProbeResult;
  /** DNSSEC status of the zone that contains the domain. */
  dnssec: DnssecProbeResult;
  /** CAA policy that governs certificate issuance for the domain. */
  caa: CaaProbeResult;
}

const EXTENDED_PROBE_TIMEOUT_MS = 5000;

export async function probeWebsite(rawDomain: string): Promise<FullTlsProbeResult> {
  const started = Date.now();
  const domain = normalizeDomain(rawDomain);
  const { ip } = await resolvePublicIp(domain);

  // Never silently downgrade to classical-only on transient network errors/timeouts.
  // Retry PQ once on transient errors; only fall back to compact classical / legacy hellos
  // when the server explicitly rejects the PQ ClientHello with a TLS protocol alert.
  const pqProbePromise = (async (): Promise<KeyExchangeProbeResult> => {
    try {
      return await runRawTlsProbe(ip, domain, true);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : "";
      if (msg.startsWith("TLS_ALERT_")) {
        try {
          return await runRawTlsProbe(ip, domain, false);
        } catch (classicalErr) {
          const cMsg = classicalErr instanceof Error ? classicalErr.message : "";
          if (cMsg.startsWith("TLS_ALERT_")) {
            for (const v of [0x02, 0x01] as const) {
              const expected = v === 0x02 ? "TLSv1.1" : "TLSv1.0";
              const leg = await probeClientHelloTriState(
                ip,
                buildLegacyVersionClientHello(domain, v, LEGACY_BROAD_CIPHERS),
                expected,
                3000
              );
              if (leg.state === "accepted" && leg.result) {
                return { ...leg.result, probeMethod: "legacy-only-fallback" };
              }
            }
          }
          throw classicalErr;
        }
      }
      return await runRawTlsProbe(ip, domain, true);
    }
  })();

  const [
    keyExchange,
    certificates,
    hosting,
    tls10Probe,
    tls11Probe,
    tls12Probe,
    rsaKxProbe,
    pqPreference,
    cnsa2,
    dnssec,
    caa,
  ] = await Promise.all([
      pqProbePromise,
      runCertChainProbe(ip, domain).catch(
        (err): CertProbeResult => ({
          available: false,
          error: friendlyProbeError(err),
          authorized: false,
          authorizationError: friendlyProbeError(err),
          protocol: null,
          cipherName: null,
          ephemeralKeyInfo: null,
          chain: [],
        })
      ),
      runHostingProbe(ip, domain),
      probeClientHelloTriState(
        ip,
        buildLegacyVersionClientHello(domain, 0x01, LEGACY_BROAD_CIPHERS),
        "TLSv1.0"
      ),
      probeClientHelloTriState(
        ip,
        buildLegacyVersionClientHello(domain, 0x02, LEGACY_BROAD_CIPHERS),
        "TLSv1.1"
      ),
      probeClientHelloTriState(
        ip,
        buildLegacyVersionClientHello(domain, 0x03, LEGACY_BROAD_CIPHERS),
        "TLSv1.2"
      ),
      probeClientHelloTriState(
        ip,
        buildLegacyVersionClientHello(domain, 0x03, NON_PFS_RSA_CIPHERS),
        "TLSv1.2"
      ),
      withTimeout(probePqPreference(ip, domain), EXTENDED_PROBE_TIMEOUT_MS, INCONCLUSIVE_PQ_PREFERENCE),
      withTimeout(probeCnsa2(ip, domain), EXTENDED_PROBE_TIMEOUT_MS + 500, INCONCLUSIVE_CNSA2),
      withTimeout(probeDnssec(domain), EXTENDED_PROBE_TIMEOUT_MS, INCONCLUSIVE_DNSSEC),
      withTimeout(probeCaa(domain), EXTENDED_PROBE_TIMEOUT_MS, INCONCLUSIVE_CAA),
    ]);

  let minTlsVersion: FullTlsProbeResult["minTlsVersion"];
  if (tls10Probe.state === "accepted" || keyExchange.tlsVersion === "TLSv1.0") {
    minTlsVersion = "TLSv1.0";
  } else if (tls11Probe.state === "accepted" || keyExchange.tlsVersion === "TLSv1.1") {
    minTlsVersion = "TLSv1.1";
  } else if (tls10Probe.state === "inconclusive" || tls11Probe.state === "inconclusive") {
    minTlsVersion = "inconclusive";
  } else if (tls12Probe.state === "accepted" || keyExchange.tlsVersion === "TLSv1.2") {
    minTlsVersion = "TLSv1.2";
  } else if (tls12Probe.state === "rejected" && keyExchange.tlsVersion === "TLSv1.3") {
    minTlsVersion = "TLSv1.3";
  } else {
    minTlsVersion = "inconclusive";
  }

  if (!keyExchange.keyExchangeGroup && certificates.ephemeralKeyInfo?.name) {
    const lower = certificates.ephemeralKeyInfo.name.toLowerCase();
    if (lower.includes("x25519")) keyExchange.keyExchangeGroup = NAMED_GROUPS[0x001d];
    else if (lower.includes("256")) keyExchange.keyExchangeGroup = NAMED_GROUPS[0x0017];
    else if (lower.includes("384")) keyExchange.keyExchangeGroup = NAMED_GROUPS[0x0018];
    else if (lower.includes("521")) keyExchange.keyExchangeGroup = NAMED_GROUPS[0x0019];
  }

  return {
    domain,
    resolvedIp: ip,
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    minTlsVersion,
    acceptsRsaKeyExchange: rsaKxProbe.state,
    rsaKeyExchangeCipher: rsaKxProbe.result?.cipherSuite ?? null,
    hosting,
    keyExchange,
    certificates,
    pqPreference,
    cnsa2,
    dnssec,
    caa,
  };
}
