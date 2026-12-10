// pq-allow-file: this file is the rule table, so it names every pattern it looks for.
// Post-quantum source scanner: finds the cryptography a code base controls and sorts it by what a
// quantum attack does to it. Pure (no fs, no network) so it runs in the CLI, the API and the tests.
//
//   kex      Classical key establishment or public-key encryption the code performs itself (ECDH,
//            X25519, nacl.box, sealed boxes, RSA-OAEP, ECIES). Recorded ciphertext can be decrypted
//            later ("harvest now, decrypt later"): the urgent fixes. Move to hybrid X25519 + ML-KEM-768.
//   tls      TLS settings that hold back post-quantum key exchange: legacy protocol versions, or a
//            curve list pinned to classical groups (which silently disables X25519MLKEM768).
//   runtime  A pinned runtime whose TLS stack cannot negotiate ML-KEM (Node before 22.20 / 24.5 and
//            all of 23 bundle OpenSSL 3.0; Go below 1.24; Debian bookworm / Ubuntu noble and older).
//   sym      Symmetric choices below the 256-bit level (AES-128) or broken outright (DES, RC4).
//   sig      Signatures the application issues (JWT RS/ES/PS/EdDSA, node:crypto sign): a planned
//            migration to ML-DSA, not an emergency, because signatures cannot be harvested.
//   chain    Wallet signatures fixed by a blockchain protocol (ed25519, secp256k1). Reported so nobody
//            pretends an application can fix them; only the chain can.

import { gradeForScore, type Grade } from "@/lib/grade";

export type CodeClass = "kex" | "tls" | "runtime" | "sym" | "sig" | "chain";

export interface Rule {
  id: string;
  cls: CodeClass;
  re: RegExp;
  files?: RegExp;
  note: string;
  check?: (m: RegExpMatchArray, line: string) => boolean;
}

export interface CodeHit {
  rule: string;
  cls: CodeClass;
  line: number;
  text: string;
  note: string;
  allowed: boolean;
}

export interface FileHit extends CodeHit {
  file: string;
}

export type CodeAction = "fix" | "plan" | "chain-only" | "none";

// First release of each Node line that bundles OpenSSL 3.5 (ML-KEM), measured with
// process.versions.openssl in the official images on 2026-12-05: 22.19.0 ships 3.0.17 and 22.20.0
// ships 3.5.2; 24.4.1 ships 3.0.16 and 24.5.0 ships 3.5.1; 23 never moved off 3.0.
export const NODE_PQ_FIRST: Record<number, number> = { 22: 20, 24: 5 };
export const NODE_PQ_MIN_MAJOR = 25;
export const GO_PQ_MINOR = 24;
export const PLAYWRIGHT_PQ_MIN: [number, number] = [1, 60];

// A bare major (a floating tag such as node:22-slim) resolves to the newest release of that line.
export function nodeHasMlkem(major: number, minor?: number): boolean {
  if (major >= NODE_PQ_MIN_MAJOR) return true;
  const first = NODE_PQ_FIRST[major];
  if (first === undefined) return false;
  return minor === undefined || Number.isNaN(minor) || minor >= first;
}

// Playwright images from v1.60 ship a bundled-OpenSSL Node 24 and Chromium (BoringSSL).
function playwrightBundlesMlkem(line: string): boolean {
  const m = line.match(/playwright:v(\d+)\.(\d+)/);
  if (!m) return false;
  const [maj, min] = [Number(m[1]), Number(m[2])];
  return maj > PLAYWRIGHT_PQ_MIN[0] || (maj === PLAYWRIGHT_PQ_MIN[0] && min >= PLAYWRIGHT_PQ_MIN[1]);
}

const nodeVersionLacksMlkem = (major: string | undefined, minor?: string) =>
  !nodeHasMlkem(Number(major), minor === undefined ? undefined : Number(minor));

export const CODE_FILE = /\.(m?[jt]sx?|cjs|cts|mts|py|rs|go|sol|sh|rb|java|kt|php|cs)$/i;
export const CONFIG_FILE =
  /(^|\/)(Dockerfile[^/]*|[^/]*\.dockerfile|\.nvmrc|\.node-version|\.tool-versions|go\.mod|nginx[^/]*\.conf|Caddyfile|docker-compose[^/]*\.ya?ml|compose[^/]*\.ya?ml)$/i;

export const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".turbo", ".vercel",
  ".output", "coverage", "vendor", "third_party", "target", "__pycache__", ".venv", "venv", "bower_components",
  ".cache", ".parcel-cache", "artifacts", "cache", "typechain-types", "lib",
]);
// Solidity and Foundry keep dependencies under lib/; JS projects sometimes keep their own source
// there, so lib/ is skipped only when it looks vendored.
export const LIB_VENDOR_MARKERS = ["forge-std", "openzeppelin-contracts", "solmate", "ds-test"];

export const MAX_FILE_BYTES = 1_000_000;

export const RULES: Rule[] = [
  // ── kex: harvest-now-decrypt-later ────────────────────────────────────────
  { id: 'kex.nacl-box', cls: 'kex', re: /\bnacl\.box\b|\bbox\.keyPair\b|\bbox\.before\b|\bbox\.open\b|from\s+['"]tweetnacl['"][^\n]*\bbox\b/, files: /\.(m?[jt]sx?|cjs)$/, note: 'nacl.box (X25519 + XSalsa20-Poly1305) is classical public-key encryption' },
  { id: 'kex.sealed-box', cls: 'kex', re: /crypto_box_seal|sealedbox|SealedBox|sealed_box|sealedBox/, note: 'sealed boxes are X25519 public-key encryption' },
  { id: 'kex.sodium-box', cls: 'kex', re: /crypto_box_(easy|keypair|beforenm|detached|open)|crypto_kx_|crypto_scalarmult\b/, note: 'libsodium box / kx / scalarmult are classical key agreement' },
  { id: 'kex.node-ecdh', cls: 'kex', re: /createECDH\s*\(|crypto\.diffieHellman\s*\(|\bdiffieHellman\s*\(\s*\{|createDiffieHellman\s*\(|getDiffieHellman\s*\(/, note: 'node:crypto ECDH / DH key agreement' },
  { id: 'kex.shared-secret', cls: 'kex', re: /\.getSharedSecret\s*\(|\bsharedKey\s*\(\s*[\w.]+\s*,|\bscalarMult\s*\(|x25519\s*\.\s*(scalarMult|getSharedSecret)/, note: 'elliptic-curve shared-secret derivation (ECDH)' },
  { id: 'kex.webcrypto-ecdh', cls: 'kex', re: /name\s*:\s*['"](ECDH|X25519)['"]/, note: 'WebCrypto ECDH / X25519 key agreement' },
  { id: 'kex.rsa-encrypt', cls: 'kex', re: /publicEncrypt\s*\(|['"]RSA-OAEP(-256)?['"]|RSA_PKCS1_OAEP|PKCS1_OAEP|RSA_PKCS1_PADDING|rsa\.EncryptOAEP|rsa\.EncryptPKCS1v15|padding\.OAEP\s*\(/, note: 'RSA public-key encryption / key transport' },
  // Code-shaped only: a package name in quotes, an import, or a call. The bare word ECIES in prose,
  // docs copy or UI text is not ECIES in use.
  { id: 'kex.ecies', cls: 'kex', re: /['"](eciesjs|ecies|eccrypto|eth-crypto|ecies-geth|ecies-parity|@ecies\/[\w.-]+)['"]|\bfrom\s+(ecies|eciespy|coincurve\.ecies)\s+import\b|^\s*import\s+ecies\b|\becies\s*\.\s*(encrypt|decrypt|Encrypt|Decrypt|ImportECDSA|GenerateKey)\b|\/crypto\/ecies"|\buse\s+ecies\b|\becies::|\b(encryptWithPublicKey|decryptWithPrivateKey|encryptECIES|decryptECIES)\s*\(|\beccrypto\s*\.\s*(encrypt|decrypt)\b/, note: 'ECIES is ECDH-based public-key encryption' },
  { id: 'kex.py-ecdh', cls: 'kex', re: /X25519PrivateKey|X448PrivateKey|ec\.ECDH\s*\(|nacl\.public\.(Box|SealedBox|PrivateKey)|from\s+nacl\.public\s+import/, files: /\.py$/, note: 'Python X25519 / ECDH / PyNaCl public-key boxes' },
  { id: 'kex.go-ecdh', cls: 'kex', re: /"crypto\/ecdh"|curve25519\.X25519\s*\(|box\.Seal\s*\(|box\.SealAnonymous\s*\(/, files: /\.go$/, note: 'Go ECDH / NaCl box' },
  { id: 'kex.rust-ecdh', cls: 'kex', re: /x25519_dalek|\bcrypto_box::|\bp256::ecdh\b|\bk256::ecdh\b|diffie_hellman\s*\(/, files: /\.rs$/, note: 'Rust X25519 / ECDH' },
  { id: 'kex.pgp', cls: 'kex', re: /from\s+['"]openpgp['"]|require\(\s*['"]openpgp['"]\s*\)|openpgp\.encrypt\s*\(/, note: 'OpenPGP public-key encryption (RSA / ECDH by default)' },

  // ── tls: settings that block ML-KEM ───────────────────────────────────────
  { id: 'tls.legacy-version', cls: 'tls', re: /minVersion\s*:\s*['"]TLSv1(\.1)?['"]|secureProtocol\s*:\s*['"]TLSv1(_1)?_method['"]|PROTOCOL_TLSv1(_1)?\b|tls\.VersionTLS1[01]\b|ssl_protocols[^;\n]*TLSv1(\s|;|\.1)/, note: 'TLS 1.0 / 1.1 allowed' },
  { id: 'tls.curves-pinned', cls: 'tls', re: /ecdhCurve\s*:\s*['"]([^'"]+)['"]|CurvePreferences\s*:\s*\[([^\]]*)\]|ssl_ecdh_curve\s+([\w:+-]+)\s*;|set_ecdh_curve\s*\(\s*['"]([^'"]+)['"]/, note: 'TLS key-exchange groups pinned without X25519MLKEM768', check: (m: RegExpMatchArray) => !/MLKEM|mlkem|X25519MLKEM768|auto/i.test(m.slice(1).filter(Boolean).join(' ')) },

  // ── runtime: stacks that cannot speak ML-KEM ──────────────────────────────
  { id: 'runtime.node-image', cls: 'runtime', re: /^\s*FROM\s+(?:--platform=\S+\s+)?(?:\S+\/)?node:(\d+)(?:\.(\d+))?/im, files: /(^|\/)(Dockerfile[^/]*|[^/]*\.dockerfile)$/i, note: 'Node base image that bundles OpenSSL 3.0 (no ML-KEM; needs 22.20+, 24.5+ or 25+)', check: (m: RegExpMatchArray) => nodeVersionLacksMlkem(m[1], m[2]) },
  { id: 'runtime.node-pin', cls: 'runtime', re: /^\s*v?(\d+)(?:\.(\d+))?(?:\.\d+)*\s*$|^\s*(?:nodejs|node)\s+v?(\d+)(?:\.(\d+))?/m, files: /(^|\/)(\.nvmrc|\.node-version|\.tool-versions)$/, note: 'pinned Node version that bundles OpenSSL 3.0 (no ML-KEM; needs 22.20+, 24.5+ or 25+)', check: (m: RegExpMatchArray) => (m[1] ? nodeVersionLacksMlkem(m[1], m[2]) : nodeVersionLacksMlkem(m[3], m[4])) },
  { id: 'runtime.go-version', cls: 'runtime', re: /^go\s+1\.(\d+)/m, files: /(^|\/)go\.mod$/, note: 'Go below 1.24 (no X25519MLKEM768 default)', check: (m: RegExpMatchArray) => Number(m[1]) < GO_PQ_MINOR },
  { id: 'runtime.debian-old', cls: 'runtime', re: /^\s*FROM\s+(?:--platform=\S+\s+)?\S*[:-](bookworm|bullseye|buster|noble|jammy|focal|bionic)\b\S*/im, files: /(^|\/)(Dockerfile[^/]*|[^/]*\.dockerfile)$/i, note: 'base image distro ships OpenSSL 3.0 or older (no ML-KEM)', check: (_m: RegExpMatchArray, line: string) => !/\bnode:\d/.test(line) && !playwrightBundlesMlkem(line) },

  // ── sym: below the 256-bit level, or broken ───────────────────────────────
  { id: 'sym.aes128', cls: 'sym', re: /['"`]aes-?128-(gcm|cbc|ctr|cfb|ofb|ecb|ccm)['"`]|\bAES_128_|\bAES128GCM\b|\blength\s*:\s*128\s*[,}][^\n]*AES|AES[^\n]*\blength\s*:\s*128\b|algorithms\.AES128|\baes128gcm\b/i, note: 'AES-128 keeps 64-bit security against Grover; use AES-256' },
  // Cipher names are matched lower-case and without the bare two-letter
  // aliases ('bf', 'des'), which collide with country codes and other data.
  { id: 'sym.broken-cipher', cls: 'sym', re: /['"`](des-ede3?|des-ede3?-cbc|des-cbc|des-ecb|rc4|rc4-40|rc2-cbc|bf-cbc|bf-ecb|blowfish)['"`]|\bcreateCipher\s*\(|\bcreateDecipher\s*\(/, note: 'DES / RC4 / Blowfish, or createCipher (no IV, MD5 key derivation)' },
  { id: 'sym.weak-mac', cls: 'sym', re: /createHmac\s*\(\s*['"](md5|sha1)['"]|hmac\.new\([^)]*hashlib\.(md5|sha1)/i, note: 'HMAC over MD5 / SHA-1 (check it is not a vendor-mandated scheme)' },

  // ── sig: application-issued signatures (planned migration) ────────────────
  { id: 'sig.jwt-asym', cls: 'sig', re: /algorithms?\s*:\s*\[?\s*['"](RS|ES|PS)(256|384|512)['"]|\balg\s*:\s*['"](RS|ES|PS)(256|384|512)|\balg\s*:\s*['"]EdDSA['"]|setProtectedHeader\(\s*\{\s*alg\s*:\s*['"](RS|ES|PS|Ed)/, note: 'JWT / JWS signed with RSA, ECDSA or EdDSA' },
  { id: 'sig.lib-sign', cls: 'sig', re: /\bnacl\.sign(?:\.detached)?\s*\(|\b(?:ed25519|ed448|secp256k1|p256|p384|p521)\.sign(?:Async)?\s*\(/, files: /\.(m?[jt]sx?|cjs)$/, note: 'Ed25519 / ECDSA signature through tweetnacl or @noble/curves' },
  { id: 'sig.node-sign', cls: 'sig', re: /crypto\.sign\s*\(\s*(null|undefined|['"])|createSign\s*\(|generateKeyPairSync\s*\(\s*['"](ed25519|ec|rsa)['"]|subtle\.sign\s*\(\s*\{?\s*(name\s*:\s*)?['"](ECDSA|Ed25519|RSASSA|RSA-PSS)/, note: 'application signature with ed25519 / ECDSA / RSA' },

  // ── chain: fixed by the protocol, not the app ─────────────────────────────
  { id: 'chain.solana', cls: 'chain', re: /@solana\/web3\.js|@solana\/kit|solana_sdk|solana-sdk|anchor_lang|@coral-xyz\/anchor|^\s*from\s+solders[\s.]|\bKeypair\.(?:generate|fromSecretKey|fromSeed)\s*\(/, note: 'Solana ed25519 keys: post-quantum only through a Solana protocol change' },
  { id: 'chain.evm', cls: 'chain', re: /from\s+['"](ethers|viem|web3)(\/[\w/-]+)?['"]|require\(\s*['"](ethers|viem|web3)(\/[\w/-]+)?['"]\s*\)|\bethers\.Wallet\b|privateKeyToAccount\s*\(|^\s*from\s+(eth_account|web3)\s+import\b/, note: 'EVM secp256k1 keys: post-quantum only through a protocol change' },
  { id: 'chain.hd-wallet', cls: 'chain', re: /from\s+['"](bip39|@scure\/bip39|@scure\/bip32|bip32|ed25519-hd-key|micro-key-producer\/slip10\.js)['"]|require\(\s*['"](bip39|bip32|ed25519-hd-key)['"]\s*\)/, note: 'BIP-39 / BIP-32 / SLIP-10 wallet seed derivation for chain keys' },
];

// A deliberate, documented exception: `pq-allow: <reason>` on the line. Allowed hits are still
// reported, but they do not count toward the verdict.
export const PQ_ALLOW = /pq-allow:\s*\S/;
// The same exception for a whole file (rule tables, test fixtures, probes that must speak classical
// crypto): `pq-allow-file: <reason>` in its first five lines.
export const PQ_ALLOW_FILE = /pq-allow-file:\s*\S/;

const LINE_RE = new WeakMap<Rule, RegExp>();
function lineRegex(rule: Rule): RegExp {
  let re = LINE_RE.get(rule);
  if (!re) {
    re = new RegExp(rule.re.source, rule.re.flags.replace("g", "").replace("m", ""));
    LINE_RE.set(rule, re);
  }
  return re;
}

/** Whether a repo-relative path is a source or config file the scanner reads. */
export function isScannablePath(relPath: string): boolean {
  if (!CODE_FILE.test(relPath) && !CONFIG_FILE.test(relPath)) return false;
  return !/\.min\.[cm]?js$|\.d\.ts$|\.map$|(^|\/)(package-lock|yarn\.lock|pnpm-lock)/.test(relPath);
}

export function looksMinified(text: string): boolean {
  const lines = text.split("\n");
  if (lines.length < 3 && text.length > 5000) return true;
  return text.length / Math.max(lines.length, 1) > 400;
}

/** Scan one file's text. `relPath` uses posix separators, relative to the repo root. */
export function scanText(relPath: string, text: string): CodeHit[] {
  const hits: CodeHit[] = [];
  const lines = text.split(/\r?\n/);
  const fileAllowed = lines.slice(0, 5).some((l) => PQ_ALLOW_FILE.test(l));
  for (const rule of RULES) {
    if (rule.files && !rule.files.test(relPath)) continue;
    if (!rule.files && !CODE_FILE.test(relPath) && !CONFIG_FILE.test(relPath)) continue;
    const re = lineRegex(rule);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length > 2000) continue;
      const m = line.match(re);
      if (!m) continue;
      if (rule.check && !rule.check(m, line)) continue;
      hits.push({ rule: rule.id, cls: rule.cls, line: i + 1, text: line.trim().slice(0, 200), note: rule.note, allowed: fileAllowed || PQ_ALLOW.test(line) });
    }
  }
  return hits;
}

// Points a class costs: the first unexcused finding, each further one, and the most the class can
// take. Key exchange carries the weight it has in the TLS rubric (45 of 100); chain keys cost nothing
// because no application can change them.
export const CLASS_PENALTY: Record<CodeClass, { first: number; each: number; max: number }> = {
  kex: { first: 35, each: 2, max: 50 },
  tls: { first: 15, each: 1, max: 20 },
  runtime: { first: 15, each: 1, max: 20 },
  sym: { first: 13, each: 1, max: 18 },
  sig: { first: 4, each: 1, max: 10 },
  chain: { first: 0, each: 0, max: 0 },
};
// A code base that still has something to fix cannot reach the A band, however few the findings.
export const FIX_SCORE_CAP = 79;

export interface CodeSummary {
  action: CodeAction;
  counts: Record<string, number>;
  score: number;
  grade: Grade;
}

/**
 * Collapse hits into a verdict and a grade. 'fix' when the code controls classical key
 * establishment, a TLS setting or runtime that blocks ML-KEM, or sub-256-bit symmetric crypto;
 * 'plan' when it only issues classical signatures; 'chain-only' when its only exposure is wallet
 * keys. The score starts at 100 and loses CLASS_PENALTY points per unexcused class: no findings or
 * chain keys only grade A+, classical signatures alone grade A, and anything to fix grades B+ or
 * lower.
 */
export function summarize(hits: Pick<CodeHit, "cls" | "allowed">[]): CodeSummary {
  const by: Record<string, number> = {};
  for (const h of hits) {
    const k = h.allowed ? "allowed" : h.cls;
    by[k] = (by[k] ?? 0) + 1;
  }
  let action: CodeAction = "none";
  if (by.kex || by.tls || by.runtime || by.sym) action = "fix";
  else if (by.sig) action = "plan";
  else if (by.chain) action = "chain-only";
  let score = 100;
  for (const cls of Object.keys(CLASS_PENALTY) as CodeClass[]) {
    const n = by[cls] ?? 0;
    if (!n) continue;
    const p = CLASS_PENALTY[cls];
    score -= Math.min(p.max, p.first + p.each * (n - 1));
  }
  score = Math.max(0, action === "fix" ? Math.min(score, FIX_SCORE_CAP) : score);
  return { action, counts: by, score, grade: gradeForScore(score) };
}

export const CLASS_LABELS: Record<CodeClass, string> = {
  kex: "Classical key exchange (harvest now, decrypt later)",
  tls: "TLS settings that block ML-KEM",
  runtime: "Runtime that cannot negotiate ML-KEM",
  sym: "Weak or sub-256-bit symmetric crypto",
  sig: "Classical signatures (plan ML-DSA)",
  chain: "Blockchain keys (protocol-level)",
};

export const ACTION_TEXT: Record<CodeAction, string> = {
  fix: "Needs fixes: the code controls classical key exchange, a TLS setting, a runtime or symmetric crypto that blocks post-quantum security.",
  plan: "Plan a migration: only classical signatures, which cannot be harvested. Move to ML-DSA on your schedule.",
  "chain-only": "Only blockchain wallet keys, which change only through a protocol upgrade.",
  none: "No classical public-key cryptography found in source or config.",
};

const CLASS_ORDER: CodeClass[] = ["kex", "tls", "runtime", "sym", "sig", "chain"];

/** Markdown report of a code scan, shared by the CLI, the API and the MCP tools. */
export function formatCodeScanMarkdown(
  title: string,
  result: { files: number; hits: FileHit[]; truncated?: boolean },
  maxPerClass = 15
): string {
  const { action, counts, score, grade } = summarize(result.hits);
  const out = [`## Post-quantum code scan: ${title}`, "", `**Grade ${grade} (${score}/100). Verdict: ${action}.** ${ACTION_TEXT[action]}`, "", `Scanned ${result.files} source and config files.${result.truncated ? " The file limit was reached, so the scan is partial." : ""}`];
  for (const cls of CLASS_ORDER) {
    const hits = result.hits.filter((h) => h.cls === cls && !h.allowed);
    if (!hits.length) continue;
    out.push("", `### ${CLASS_LABELS[cls]} (${hits.length})`);
    for (const h of hits.slice(0, maxPerClass)) out.push(`- \`${h.file}:${h.line}\` ${h.note}: \`${h.text.replace(/`/g, "'")}\``);
    if (hits.length > maxPerClass) out.push(`- ...and ${hits.length - maxPerClass} more`);
  }
  if (counts.allowed) out.push("", `${counts.allowed} finding(s) marked \`pq-allow\` were excluded from the verdict.`);
  return out.join("\n");
}
