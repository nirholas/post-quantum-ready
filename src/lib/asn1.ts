// Minimal ASN.1 DER parser for X.509 certificate inspection
// Extracts exact signatureAlgorithm OID, publicKey algorithm OID, curve OID, and RSA key bits.

export interface DerNode {
  tag: number;
  headerLen: number;
  length: number;
  start: number;
  contentStart: number;
  end: number;
}

export function readDerNode(buf: Buffer, offset: number): DerNode {
  if (offset >= buf.length) {
    throw new Error("Unexpected end of DER buffer");
  }
  const tag = buf[offset];
  let pos = offset + 1;
  if (pos >= buf.length) {
    throw new Error("Truncated DER length");
  }
  let length = buf[pos++];
  if (length & 0x80) {
    const numBytes = length & 0x7f;
    if (numBytes === 0 || numBytes > 4 || pos + numBytes > buf.length) {
      throw new Error("Unsupported DER length encoding");
    }
    length = 0;
    for (let i = 0; i < numBytes; i++) {
      length = (length << 8) | buf[pos++];
    }
  }
  const headerLen = pos - offset;
  const end = pos + length;
  if (end > buf.length) {
    throw new Error("DER node exceeds buffer bounds");
  }
  return {
    tag,
    headerLen,
    length,
    start: offset,
    contentStart: pos,
    end,
  };
}

export function readDerChildren(buf: Buffer, node: DerNode): DerNode[] {
  const children: DerNode[] = [];
  let pos = node.contentStart;
  while (pos < node.end) {
    const child = readDerNode(buf, pos);
    children.push(child);
    pos = child.end;
  }
  return children;
}

export function decodeOid(buf: Buffer, node: DerNode): string {
  if (node.tag !== 0x06 || node.length === 0) {
    return "";
  }
  const first = buf[node.contentStart];
  const parts: number[] = [Math.floor(first / 40), first % 40];
  let value = 0;
  for (let i = node.contentStart + 1; i < node.end; i++) {
    const byte = buf[i];
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      parts.push(value);
      value = 0;
    }
  }
  return parts.join(".");
}

const SIG_OID_NAMES: Record<string, string> = {
  "1.2.840.113549.1.1.4": "MD5 with RSA",
  "1.2.840.113549.1.1.5": "SHA-1 with RSA",
  "1.2.840.113549.1.1.11": "SHA-256 with RSA",
  "1.2.840.113549.1.1.12": "SHA-384 with RSA",
  "1.2.840.113549.1.1.13": "SHA-512 with RSA",
  "1.2.840.113549.1.1.10": "RSA-PSS",
  "1.2.840.10045.4.1": "ECDSA with SHA-1",
  "1.2.840.10045.4.3.2": "ECDSA with SHA-256",
  "1.2.840.10045.4.3.3": "ECDSA with SHA-384",
  "1.2.840.10045.4.3.4": "ECDSA with SHA-512",
  "1.2.840.10040.4.3": "DSA with SHA-1",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  // NIST Post-Quantum Signature OIDs (FIPS 204 / FIPS 205 + HashML-DSA)
  "2.16.840.1.101.3.4.3.17": "ML-DSA-44",
  "2.16.840.1.101.3.4.3.18": "ML-DSA-65",
  "2.16.840.1.101.3.4.3.19": "ML-DSA-87",
  "2.16.840.1.101.3.4.3.32": "HashML-DSA-44",
  "2.16.840.1.101.3.4.3.33": "HashML-DSA-65",
  "2.16.840.1.101.3.4.3.34": "HashML-DSA-87",
  "2.16.840.1.101.3.4.3.20": "SLH-DSA-SHA2-128s",
  "2.16.840.1.101.3.4.3.21": "SLH-DSA-SHA2-128f",
  "2.16.840.1.101.3.4.3.22": "SLH-DSA-SHA2-192s",
  "2.16.840.1.101.3.4.3.23": "SLH-DSA-SHA2-192f",
  "2.16.840.1.101.3.4.3.24": "SLH-DSA-SHA2-256s",
  "2.16.840.1.101.3.4.3.25": "SLH-DSA-SHA2-256f",
  "2.16.840.1.101.3.4.3.26": "SLH-DSA-SHAKE-128s",
  "2.16.840.1.101.3.4.3.27": "SLH-DSA-SHAKE-128f",
  "2.16.840.1.101.3.4.3.28": "SLH-DSA-SHAKE-192s",
  "2.16.840.1.101.3.4.3.29": "SLH-DSA-SHAKE-192f",
  "2.16.840.1.101.3.4.3.30": "SLH-DSA-SHAKE-256s",
  "2.16.840.1.101.3.4.3.31": "SLH-DSA-SHAKE-256f",
};

const WEAK_SIG_OIDS = new Set([
  "1.2.840.113549.1.1.4", // MD5 with RSA
  "1.2.840.113549.1.1.5", // SHA-1 with RSA
  "1.2.840.10045.4.1", // ECDSA with SHA-1
  "1.2.840.10040.4.3", // DSA with SHA-1
]);

const CURVE_OID_NAMES: Record<string, { name: string; bits: number }> = {
  "1.2.840.10045.3.1.7": { name: "P-256", bits: 256 },
  "1.3.132.0.34": { name: "P-384", bits: 384 },
  "1.3.132.0.35": { name: "P-521", bits: 521 },
  "1.3.132.0.10": { name: "secp256k1", bits: 256 },
};

const PQ_OIDS = new Set([
  "2.16.840.1.101.3.4.3.17",
  "2.16.840.1.101.3.4.3.18",
  "2.16.840.1.101.3.4.3.19",
  "2.16.840.1.101.3.4.3.32",
  "2.16.840.1.101.3.4.3.33",
  "2.16.840.1.101.3.4.3.34",
  "2.16.840.1.101.3.4.3.20",
  "2.16.840.1.101.3.4.3.21",
  "2.16.840.1.101.3.4.3.22",
  "2.16.840.1.101.3.4.3.23",
  "2.16.840.1.101.3.4.3.24",
  "2.16.840.1.101.3.4.3.25",
  "2.16.840.1.101.3.4.3.26",
  "2.16.840.1.101.3.4.3.27",
  "2.16.840.1.101.3.4.3.28",
  "2.16.840.1.101.3.4.3.29",
  "2.16.840.1.101.3.4.3.30",
  "2.16.840.1.101.3.4.3.31",
]);

export interface ParsedCertCrypto {
  signatureAlgorithmOid: string;
  signatureAlgorithm: string;
  isSignaturePostQuantum: boolean;
  isSignatureWeak: boolean;
  publicKeyType: "RSA" | "ECDSA" | "Ed25519" | "Ed448" | "ML-DSA" | "SLH-DSA" | "Unknown";
  publicKeyLabel: string;
  publicKeyBits: number | null;
  curve: string | null;
  isKeyPostQuantum: boolean;
}

export function parseX509Crypto(der: Buffer): ParsedCertCrypto {
  const certSeq = readDerNode(der, 0);
  const certChildren = readDerChildren(der, certSeq);
  const tbsCert = certChildren[0];
  const sigAlgSeq = certChildren[1];

  const sigAlgChildren = readDerChildren(der, sigAlgSeq);
  const signatureAlgorithmOid = sigAlgChildren[0] ? decodeOid(der, sigAlgChildren[0]) : "";
  const signatureAlgorithm = SIG_OID_NAMES[signatureAlgorithmOid] ?? (signatureAlgorithmOid || "Unknown");
  const isSignaturePostQuantum = PQ_OIDS.has(signatureAlgorithmOid);
  const isSignatureWeak = WEAK_SIG_OIDS.has(signatureAlgorithmOid);

  // TBSCertificate: [0] version (optional), serialNumber, signature, issuer, validity, subject, subjectPublicKeyInfo
  const tbsChildren = readDerChildren(der, tbsCert);
  const hasExplicitVersion = tbsChildren[0]?.tag === 0xa0;
  const spkiIndex = hasExplicitVersion ? 6 : 5;
  const spki = tbsChildren[spkiIndex];

  let publicKeyType: ParsedCertCrypto["publicKeyType"] = "Unknown";
  let publicKeyLabel = "Unknown";
  let publicKeyBits: number | null = null;
  let curve: string | null = null;
  let isKeyPostQuantum = false;

  if (spki) {
    const spkiChildren = readDerChildren(der, spki);
    const algSeq = spkiChildren[0];
    const bitString = spkiChildren[1];
    const algChildren = algSeq ? readDerChildren(der, algSeq) : [];
    const keyAlgOid = algChildren[0] ? decodeOid(der, algChildren[0]) : "";

    if (keyAlgOid === "1.2.840.113549.1.1.1" || keyAlgOid === "1.2.840.113549.1.1.10") {
      publicKeyType = "RSA";
      if (bitString && bitString.tag === 0x03 && bitString.length > 1) {
        try {
          const rsaSeq = readDerNode(der, bitString.contentStart + 1);
          const rsaChildren = readDerChildren(der, rsaSeq);
          const modulus = rsaChildren[0];
          if (modulus && modulus.tag === 0x02) {
            let start = modulus.contentStart;
            let len = modulus.length;
            while (len > 0 && der[start] === 0x00) {
              start++;
              len--;
            }
            if (len > 0) {
              const firstByte = der[start];
              const leadingZeroBits = Math.clz32(firstByte) - 24;
              publicKeyBits = len * 8 - leadingZeroBits;
              for (const std of [1024, 2048, 3072, 4096, 8192]) {
                if (Math.abs(publicKeyBits - std) <= 2) {
                  publicKeyBits = std;
                  break;
                }
              }
            }
          }
        } catch {
          // ignore
        }
      }
      publicKeyLabel = publicKeyBits ? `RSA-${publicKeyBits}` : "RSA";
    } else if (keyAlgOid === "1.2.840.10045.2.1") {
      publicKeyType = "ECDSA";
      const curveOid = algChildren[1] ? decodeOid(der, algChildren[1]) : "";
      const curveInfo = CURVE_OID_NAMES[curveOid];
      if (curveInfo) {
        curve = curveInfo.name;
        publicKeyBits = curveInfo.bits;
        publicKeyLabel = `ECDSA ${curveInfo.name}`;
      } else {
        curve = curveOid || null;
        publicKeyLabel = curve ? `ECDSA (${curve})` : "ECDSA";
      }
    } else if (keyAlgOid === "1.3.101.112") {
      publicKeyType = "Ed25519";
      curve = "Ed25519";
      publicKeyBits = 256;
      publicKeyLabel = "Ed25519";
    } else if (keyAlgOid === "1.3.101.113") {
      publicKeyType = "Ed448";
      curve = "Ed448";
      publicKeyBits = 448;
      publicKeyLabel = "Ed448";
    } else if (PQ_OIDS.has(keyAlgOid)) {
      const name = SIG_OID_NAMES[keyAlgOid] ?? keyAlgOid;
      publicKeyType = name.includes("ML-DSA") ? "ML-DSA" : "SLH-DSA";
      publicKeyLabel = name;
      isKeyPostQuantum = true;
    } else if (keyAlgOid) {
      publicKeyLabel = keyAlgOid;
    }
  }

  return {
    signatureAlgorithmOid,
    signatureAlgorithm,
    isSignaturePostQuantum,
    isSignatureWeak,
    publicKeyType,
    publicKeyLabel,
    publicKeyBits,
    curve,
    isKeyPostQuantum,
  };
}
