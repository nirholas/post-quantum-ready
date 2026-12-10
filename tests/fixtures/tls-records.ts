import { Buffer } from "node:buffer";

export const HRR_RANDOM_HEX = "cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c";

function u16(v: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(v, 0);
  return b;
}

function u24(v: number): Buffer {
  return Buffer.from([(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]);
}

function extension(type: number, body: Buffer): Buffer {
  return Buffer.concat([u16(type), u16(body.length), body]);
}

export interface ServerHelloSpec {
  /** Build a HelloRetryRequest (fixed special random, key_share carries only the group). */
  hrr?: boolean;
  /** Selected key_share group. Omit for a TLS 1.2 style ServerHello without key_share. */
  group?: number;
  /** Server key share length for a non-HRR hello (defaults to a plausible size for the group). */
  shareLength?: number;
  cipher?: number;
  /** Negotiated version carried in supported_versions. Omit for none (TLS 1.2 ServerHello). */
  version?: number;
  /** Split the record into this many bytes per record to exercise reassembly. */
  splitHandshakeAt?: number;
}

/** Hand-builds a TLS record containing a ServerHello or HelloRetryRequest. */
export function buildServerHelloRecords(spec: ServerHelloSpec): Buffer {
  const random = spec.hrr ? Buffer.from(HRR_RANDOM_HEX, "hex") : Buffer.alloc(32, 0x42);
  const sessionId = Buffer.alloc(32, 0x07);
  const exts: Buffer[] = [];
  if (spec.version !== undefined) exts.push(extension(0x002b, u16(spec.version)));
  if (spec.group !== undefined) {
    if (spec.hrr) {
      exts.push(extension(0x0033, u16(spec.group)));
    } else {
      const shareLength = spec.shareLength ?? (spec.group === 0x11ec ? 1120 : 32);
      exts.push(extension(0x0033, Buffer.concat([u16(spec.group), u16(shareLength), Buffer.alloc(shareLength, 0x01)])));
    }
  }
  const extBuf = Buffer.concat(exts);
  const body = Buffer.concat([
    u16(0x0303),
    random,
    Buffer.from([sessionId.length]),
    sessionId,
    u16(spec.cipher ?? 0x1302),
    Buffer.from([0x00]),
    u16(extBuf.length),
    extBuf,
  ]);
  const handshake = Buffer.concat([Buffer.from([0x02]), u24(body.length), body]);

  if (spec.splitHandshakeAt === undefined) {
    return Buffer.concat([Buffer.from([0x16, 0x03, 0x03]), u16(handshake.length), handshake]);
  }
  const first = handshake.subarray(0, spec.splitHandshakeAt);
  const second = handshake.subarray(spec.splitHandshakeAt);
  return Buffer.concat([
    Buffer.from([0x16, 0x03, 0x03]),
    u16(first.length),
    first,
    Buffer.from([0x16, 0x03, 0x03]),
    u16(second.length),
    second,
  ]);
}

export function buildAlertRecord(description: number, level = 2): Buffer {
  return Buffer.concat([Buffer.from([0x15, 0x03, 0x03]), u16(2), Buffer.from([level, description])]);
}

export interface ParsedClientHello {
  recordType: number;
  handshakeType: number;
  sni: string | null;
  supportedVersions: number[];
  supportedGroups: number[];
  keyShares: { group: number; length: number }[];
  keyShareData: Buffer[];
  extensionTypes: number[];
}

/** Minimal ClientHello parser used to read the builders' output back. Throws on malformed input. */
export function parseClientHello(record: Buffer): ParsedClientHello {
  let p = 0;
  const recordType = record[p];
  p += 1 + 2;
  const recordLen = record.readUInt16BE(p);
  p += 2;
  if (record.length !== 5 + recordLen) throw new Error("record length mismatch");
  const handshakeType = record[p];
  const hsLen = (record[p + 1] << 16) | (record[p + 2] << 8) | record[p + 3];
  p += 4;
  if (p + hsLen !== record.length) throw new Error("handshake length mismatch");
  p += 2 + 32; // legacy_version, random
  p += 1 + record[p]; // session id
  p += 2 + record.readUInt16BE(p); // cipher suites
  p += 1 + record[p]; // compression
  const extTotal = record.readUInt16BE(p);
  p += 2;
  if (p + extTotal !== record.length) throw new Error("extensions length mismatch");

  const out: ParsedClientHello = {
    recordType,
    handshakeType,
    sni: null,
    supportedVersions: [],
    supportedGroups: [],
    keyShares: [],
    keyShareData: [],
    extensionTypes: [],
  };
  const end = p + extTotal;
  while (p < end) {
    const type = record.readUInt16BE(p);
    const len = record.readUInt16BE(p + 2);
    const data = record.subarray(p + 4, p + 4 + len);
    p += 4 + len;
    out.extensionTypes.push(type);
    if (type === 0x0000) {
      const nameLen = data.readUInt16BE(3);
      out.sni = data.subarray(5, 5 + nameLen).toString("ascii");
    } else if (type === 0x002b) {
      for (let i = 1; i + 1 < data.length; i += 2) out.supportedVersions.push(data.readUInt16BE(i));
    } else if (type === 0x000a) {
      const listLen = data.readUInt16BE(0);
      for (let i = 2; i < 2 + listLen; i += 2) out.supportedGroups.push(data.readUInt16BE(i));
    } else if (type === 0x0033) {
      const listLen = data.readUInt16BE(0);
      let q = 2;
      while (q < 2 + listLen) {
        const group = data.readUInt16BE(q);
        const length = data.readUInt16BE(q + 2);
        out.keyShares.push({ group, length });
        out.keyShareData.push(Buffer.from(data.subarray(q + 4, q + 4 + length)));
        q += 4 + length;
      }
    }
  }
  return out;
}
