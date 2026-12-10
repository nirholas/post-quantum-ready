import type { CaaProbeResult, DnssecProbeResult } from "@/lib/dns-probe";
import type { ParsedCertCrypto } from "@/lib/asn1";
import {
  NAMED_GROUPS,
  type CertChainItem,
  type Cnsa2ProbeResult,
  type FullTlsProbeResult,
  type KeyExchangeProbeResult,
  type PqPreferenceResult,
} from "@/lib/tls-probe";

/** Fixed clock for scoring tests: 2026-12-01, before every P-256 CA cutoff. */
export const NOW = new Date("2026-12-01T12:00:00Z");

export const rsa2048: ParsedCertCrypto = {
  signatureAlgorithmOid: "1.2.840.113549.1.1.11",
  signatureAlgorithm: "sha256WithRSAEncryption",
  isSignaturePostQuantum: false,
  isSignatureWeak: false,
  publicKeyType: "RSA",
  publicKeyLabel: "RSA-2048",
  publicKeyBits: 2048,
  curve: null,
  isKeyPostQuantum: false,
};

export const rsa3072: ParsedCertCrypto = { ...rsa2048, publicKeyLabel: "RSA-3072", publicKeyBits: 3072 };

export const ecdsaP256: ParsedCertCrypto = {
  signatureAlgorithmOid: "1.2.840.10045.4.3.2",
  signatureAlgorithm: "ecdsa-with-SHA256",
  isSignaturePostQuantum: false,
  isSignatureWeak: false,
  publicKeyType: "ECDSA",
  publicKeyLabel: "ECDSA P-256",
  publicKeyBits: 256,
  curve: "P-256",
  isKeyPostQuantum: false,
};

export const ecdsaP384: ParsedCertCrypto = {
  ...ecdsaP256,
  signatureAlgorithmOid: "1.2.840.10045.4.3.3",
  signatureAlgorithm: "ecdsa-with-SHA384",
  publicKeyLabel: "ECDSA P-384",
  publicKeyBits: 384,
  curve: "P-384",
};

export function makeCert(
  role: CertChainItem["role"],
  crypto: ParsedCertCrypto,
  overrides: Partial<CertChainItem> = {}
): CertChainItem {
  return {
    role,
    subject: `${role}.example`,
    issuer: "issuer.example",
    validFrom: "2026-11-01T00:00:00.000Z",
    validTo: "2027-01-30T00:00:00.000Z",
    lifetimeDays: 90,
    daysRemaining: 60,
    isExpired: false,
    fingerprint256: `fp-${role}-${crypto.publicKeyLabel}`,
    crypto,
    ...overrides,
  };
}

function keyExchange(groupId: number | null, tlsVersion = "TLSv1.3"): KeyExchangeProbeResult {
  return {
    tlsVersion,
    cipherSuiteId: 0x1302,
    cipherSuite: "TLS_AES_256_GCM_SHA384",
    symmetricAlgorithm: "AES-256-GCM",
    symmetricBits: 256,
    forwardSecrecy: true,
    keyExchangeGroup: groupId === null ? null : NAMED_GROUPS[groupId],
    helloRetryRequest: false,
    serverKeyShareBytes: groupId === 0x11ec ? 1120 : 32,
    probeMethod: "pq-client-hello",
  };
}

export const noPqPreference: PqPreferenceResult = { verdict: "inconclusive", selectedGroup: null };
export const noCnsa2: Cnsa2ProbeResult = { state: "inconclusive", group: null, via: null, attempted: [] };
export const noDnssec: DnssecProbeResult = {
  status: "inconclusive",
  zone: null,
  validated: null,
  algorithms: [],
  postQuantum: false,
  resolver: null,
};
export const noCaa: CaaProbeResult = {
  status: "inconclusive",
  foundAt: null,
  issuers: [],
  wildcardIssuers: null,
  issuanceForbidden: false,
  iodef: [],
  records: [],
  resolver: null,
};

export interface ProbeFixtureOptions {
  groupId?: number | null;
  tlsVersion?: string;
  minTlsVersion?: FullTlsProbeResult["minTlsVersion"];
  chain?: CertChainItem[];
  authorized?: boolean;
  acceptsRsaKeyExchange?: FullTlsProbeResult["acceptsRsaKeyExchange"];
  pqPreference?: PqPreferenceResult;
  cnsa2?: Cnsa2ProbeResult;
  dnssec?: DnssecProbeResult;
  caa?: CaaProbeResult;
}

/** Builds a complete FullTlsProbeResult. Extended probes default to inconclusive. */
export function makeProbe(opts: ProbeFixtureOptions = {}): FullTlsProbeResult {
  const chain = opts.chain ?? [
    makeCert("leaf", rsa2048),
    makeCert("intermediate", rsa2048, { lifetimeDays: 3650, daysRemaining: 2000 }),
    makeCert("root", rsa2048, { lifetimeDays: 9000, daysRemaining: 4000 }),
  ];
  return {
    domain: "example.test",
    resolvedIp: "93.184.216.34",
    scannedAt: NOW.toISOString(),
    durationMs: 1234,
    minTlsVersion: opts.minTlsVersion ?? "TLSv1.2",
    acceptsRsaKeyExchange: opts.acceptsRsaKeyExchange ?? "rejected",
    rsaKeyExchangeCipher: null,
    hosting: { serverHeader: null, provider: null },
    keyExchange: keyExchange(opts.groupId === undefined ? 0x11ec : opts.groupId, opts.tlsVersion),
    certificates: {
      available: true,
      error: null,
      authorized: opts.authorized ?? true,
      authorizationError: null,
      protocol: opts.tlsVersion ?? "TLSv1.3",
      cipherName: "TLS_AES_256_GCM_SHA384",
      ephemeralKeyInfo: null,
      chain,
    },
    pqPreference: opts.pqPreference ?? noPqPreference,
    cnsa2: opts.cnsa2 ?? noCnsa2,
    dnssec: opts.dnssec ?? noDnssec,
    caa: opts.caa ?? noCaa,
  };
}
