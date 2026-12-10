// pq-allow-file: fixtures that must contain the patterns the scanner flags.
// Post-quantum source scanner. Each rule's hits and near-misses are pinned here, and the directory
// walker and the GitHub tarball reader run end to end on a real temporary checkout.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { scanText, summarize, type CodeClass } from '@/lib/code-scan';
import { scanDirectory } from '@/lib/code-scan-fs';
import { parseRepo, readTar, scanTarEntries } from '@/lib/github-scan';

const scanRepo = scanDirectory;
const c = (cls: string) => ({ cls: cls as CodeClass, allowed: false });

const rules = (file: string, text: string) => scanText(file, text).map((h) => h.rule);

describe('kex rules (harvest now, decrypt later)', () => {
	it('flags nacl.box, sealed boxes and libsodium kx', () => {
		expect(rules('a.js', 'const c = nacl.box(msg, nonce, pk, sk);')).toContain('kex.nacl-box');
		expect(rules('a.ts', 'const kp = nacl.box.keyPair();')).toContain('kex.nacl-box');
		expect(rules('a.js', 'sodium.crypto_box_seal(m, pk)')).toContain('kex.sealed-box');
		expect(rules('a.js', 'sodium.crypto_kx_client_session_keys(a, b, c)')).toContain('kex.sodium-box');
	});
	it('flags ECDH in node:crypto, noble and WebCrypto', () => {
		expect(rules('a.js', "const e = crypto.createECDH('prime256v1');")).toContain('kex.node-ecdh');
		expect(rules('a.js', 'const s = x25519.getSharedSecret(priv, pub);')).toContain('kex.shared-secret');
		expect(rules('a.js', 'const k = sharedKey(mySecret, theirPublic);')).toContain('kex.shared-secret');
		// A cache-key helper named sharedKey is not key agreement.
		expect(rules('a.js', 'const shared = await cacheGet(sharedKey(mint));')).toEqual([]);
		expect(rules('a.ts', "await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey'])")).toContain('kex.webcrypto-ecdh');
	});
	it('flags RSA encryption and ECIES', () => {
		expect(rules('a.js', 'crypto.publicEncrypt(key, buf)')).toContain('kex.rsa-encrypt');
		expect(rules('a.ts', "{ name: 'RSA-OAEP', hash: 'SHA-256' }")).toContain('kex.rsa-encrypt');
		expect(rules('a.js', "import EthCrypto from 'eth-crypto';")).toContain('kex.ecies');
		expect(rules('a.js', "import { encrypt } from 'eciesjs';")).toContain('kex.ecies');
		expect(rules('a.py', 'from ecies import encrypt, decrypt')).toContain('kex.ecies');
		expect(rules('a.py', 'ct = ecies.encrypt(pk_hex, data)')).toContain('kex.ecies');
		expect(rules('a.go', 'import "github.com/ethereum/go-ethereum/crypto/ecies"')).toContain('kex.ecies');
		expect(rules('a.rs', 'use ecies::{encrypt, decrypt};')).toContain('kex.ecies');
		expect(rules('a.ts', 'const ct = encryptECIES(pub, msg);')).toContain('kex.ecies');
	});
	it('does not flag the word ECIES in prose, docs copy or UI text', () => {
		expect(rules('README.md', 'Detects classical key exchange: ECDH, X25519, RSA-OAEP, ECIES.')).toEqual([]);
		expect(rules('page.tsx', '<li>Classical key exchange: ECDH, X25519, NaCl boxes, RSA-OAEP, ECIES in JS and Go.</li>')).toEqual([]);
		expect(rules('content.ts', '- **fix**: classical public-key encryption (ECDH, X25519, RSA-OAEP, ECIES), TLS settings')).toEqual([]);
		expect(rules('a.py', '# ECIES is ECDH-based public-key encryption')).toEqual([]);
	});
	it('flags Python, Go and Rust key agreement only in their own languages', () => {
		expect(rules('a.py', 'from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey')).toContain('kex.py-ecdh');
		expect(rules('a.js', 'X25519PrivateKey')).not.toContain('kex.py-ecdh');
		expect(rules('a.go', 'import "crypto/ecdh"')).toContain('kex.go-ecdh');
		expect(rules('a.rs', 'use x25519_dalek::StaticSecret;')).toContain('kex.rust-ecdh');
	});
	it('does not flag symmetric secretbox or plain hashing', () => {
		expect(rules('a.js', 'nacl.secretbox(msg, nonce, key)')).toEqual([]);
		expect(rules('a.js', "crypto.createHash('sha256').update(x).digest()")).toEqual([]);
	});
});

describe('tls rules', () => {
	it('flags TLS 1.0 / 1.1', () => {
		expect(rules('a.js', "tls.connect({ minVersion: 'TLSv1' })")).toContain('tls.legacy-version');
		expect(rules('a.py', 'ctx = ssl.SSLContext(ssl.PROTOCOL_TLSv1)')).toContain('tls.legacy-version');
		expect(rules('nginx.conf', 'ssl_protocols TLSv1 TLSv1.1 TLSv1.2;')).toContain('tls.legacy-version');
		expect(rules('a.js', "tls.connect({ minVersion: 'TLSv1.2' })")).toEqual([]);
	});
	it('flags a curve list that leaves out ML-KEM, not one that includes it', () => {
		expect(rules('a.js', "https.request({ ecdhCurve: 'X25519:P-256' })")).toContain('tls.curves-pinned');
		expect(rules('a.js', "https.request({ ecdhCurve: 'X25519MLKEM768:X25519' })")).toEqual([]);
		expect(rules('a.js', "https.request({ ecdhCurve: 'auto' })")).toEqual([]);
	});
});

describe('runtime rules', () => {
	it('flags Node images and pins without OpenSSL 3.5', () => {
		expect(rules('Dockerfile', 'FROM node:20-alpine')).toContain('runtime.node-image');
		expect(rules('docker/api.Dockerfile', 'FROM --platform=linux/amd64 node:18 AS build')).toContain('runtime.node-image');
		expect(rules('Dockerfile', 'FROM node:24-slim')).toEqual([]);
		expect(rules('.nvmrc', 'v20.11.0')).toContain('runtime.node-pin');
		expect(rules('.nvmrc', '24')).toEqual([]);
		expect(rules('.tool-versions', 'nodejs 18.19.0')).toContain('runtime.node-pin');
	});
	// Measured 2026-12-05 with process.versions.openssl in the official images:
	// 22.19.0 → 3.0.17, 22.20.0 → 3.5.2, 23.11.1 → 3.0.16, 24.4.1 → 3.0.16,
	// 24.5.0 → 3.5.1. A floating 22 or 24 tag resolves to an OpenSSL 3.5 build.
	it('accepts the Node lines that bundle OpenSSL 3.5 (22.20+, 24.5+, 25+)', () => {
		expect(rules('Dockerfile', 'FROM node:22-slim')).toEqual([]);
		expect(rules('Dockerfile', 'FROM node:22-bookworm-slim')).toEqual([]);
		expect(rules('Dockerfile', 'FROM node:22.20.0-alpine')).toEqual([]);
		expect(rules('Dockerfile', 'FROM node:24.5-slim')).toEqual([]);
		expect(rules('Dockerfile', 'FROM node:25-alpine')).toEqual([]);
		expect(rules('.nvmrc', '22')).toEqual([]);
		expect(rules('.nvmrc', 'v22.21.1')).toEqual([]);
	});
	it('flags pinned Node releases that still bundle OpenSSL 3.0', () => {
		expect(rules('Dockerfile', 'FROM node:22.19-slim')).toContain('runtime.node-image');
		expect(rules('Dockerfile', 'FROM node:23-alpine')).toContain('runtime.node-image');
		expect(rules('Dockerfile', 'FROM node:24.4.1-slim')).toContain('runtime.node-image');
		expect(rules('.nvmrc', 'v22.12.0')).toContain('runtime.node-pin');
		expect(rules('.tool-versions', 'nodejs 24.1.0')).toContain('runtime.node-pin');
	});
	it('does not judge a Node image by its distro: Node links its own OpenSSL', () => {
		expect(rules('Dockerfile', 'FROM node:24-bookworm-slim')).toEqual([]);
		expect(rules('Dockerfile', 'FROM node:22.20-bookworm')).toEqual([]);
	});
	// playwright:v1.60.0-jammy measured 2026-12-05: Node 24.15.0 with bundled
	// OpenSSL 3.5.5 completes an X25519MLKEM768-only handshake; jammy's system
	// OpenSSL 3.0.2 only serves apt and curl.
	it('does not flag Playwright images from v1.60, which ship a bundled-OpenSSL Node 24', () => {
		expect(rules('Dockerfile', 'FROM mcr.microsoft.com/playwright:v1.60.0-jammy')).toEqual([]);
		expect(rules('Dockerfile', 'FROM mcr.microsoft.com/playwright:v1.61.2-noble')).toEqual([]);
		expect(rules('Dockerfile', 'FROM mcr.microsoft.com/playwright:v1.45.0-jammy')).toContain('runtime.debian-old');
	});
	it('flags Go below 1.24 and old Debian / Ubuntu bases', () => {
		expect(rules('go.mod', 'go 1.21')).toContain('runtime.go-version');
		expect(rules('go.mod', 'go 1.24.2')).toEqual([]);
		expect(rules('Dockerfile', 'FROM python:3.11-slim-bookworm')).toContain('runtime.debian-old');
		expect(rules('Dockerfile', 'FROM python:3.13-slim-trixie')).toEqual([]);
		// Ubuntu 24.04 still ships OpenSSL 3.0.13.
		expect(rules('Dockerfile', 'FROM ubuntu:noble')).toContain('runtime.debian-old');
	});
});

describe('sym, sig and chain rules', () => {
	it('flags AES-128 and broken ciphers, not AES-256', () => {
		expect(rules('a.js', "crypto.createCipheriv('aes-128-gcm', key, iv)")).toContain('sym.aes128');
		expect(rules('a.ts', "subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt'])")).toContain('sym.aes128');
	});
	it('does not read the AES-GCM tag length as a 128-bit key', () => {
		expect(rules('a.ts', "subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, data)")).not.toContain('sym.aes128');
		expect(rules('a.ts', "subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); // tagLength: 128")).not.toContain('sym.aes128');
		expect(rules('a.js', "crypto.createCipheriv('aes-256-gcm', key, iv)")).toEqual([]);
		expect(rules('a.js', "crypto.createCipher('aes192', pw)")).toContain('sym.broken-cipher');
		expect(rules('a.js', "crypto.createCipheriv('des-ede3-cbc', key, iv)")).toContain('sym.broken-cipher');
		// Country codes are data, not ciphers.
		expect(rules('a.ts', "sahel: ['ML', 'NE', 'BF'], code: 'bf'")).toEqual([]);
		expect(rules('a.js', "crypto.createHmac('sha1', secret)")).toContain('sym.weak-mac');
	});
	it('classifies application signatures and chain keys separately', () => {
		expect(rules('a.js', "jwt.sign(payload, key, { algorithm: 'RS256' })")).toContain('sig.jwt-asym');
		expect(rules('a.js', "jwt.sign(payload, secret, { algorithm: 'HS256' })")).toEqual([]);
		expect(rules('a.ts', "import { Connection } from '@solana/web3.js';")).toContain('chain.solana');
		expect(rules('a.ts', "import { ethers } from 'ethers';")).toContain('chain.evm');
	});
	it('sees signatures and wallet keys made through tweetnacl, @noble and subpath imports', () => {
		expect(rules('a.js', 'const sig = nacl.sign.detached(msg, secretKey);')).toContain('sig.lib-sign');
		expect(rules('a.js', 'const sig = ed25519.sign(msg, priv);')).toContain('sig.lib-sign');
		expect(rules('a.js', 'const sig = await secp256k1.signAsync(hash, priv);')).toContain('sig.lib-sign');
		// Verifying is not issuing, and a post-quantum signature is the target, not a finding.
		expect(rules('a.js', 'ed25519.verify(sig, msg, pub)')).toEqual([]);
		expect(rules('a.js', 'const pq = ml_dsa65.sign(secretKey, msg);')).toEqual([]);
		expect(rules('a.ts', "import { privateKeyToAccount } from 'viem/accounts';")).toContain('chain.evm');
		expect(rules('a.py', 'from eth_account import Account')).toContain('chain.evm');
		expect(rules('a.ts', "import { mnemonicToSeedSync } from '@scure/bip39';")).toContain('chain.hd-wallet');
		expect(rules('a.js', 'const kp = Keypair.fromSecretKey(bytes);')).toContain('chain.solana');
		expect(rules('a.py', 'from solders.keypair import Keypair')).toContain('chain.solana');
	});
});

describe('pq-allow', () => {
	it('marks a documented exception as allowed and keeps it out of the verdict', () => {
		const hits = scanText('seal.js', 'const s = x25519.getSharedSecret(a, b); // pq-allow: seals an on-chain wallet key\n');
		expect(hits.map((h) => [h.rule, h.allowed])).toEqual([['kex.shared-secret', true]]);
		expect(summarize(hits).action).toBe('none');
		expect(summarize(hits).counts).toEqual({ allowed: 1 });
	});
	it('needs a reason after the marker', () => {
		const hits = scanText('seal.js', 'const s = x25519.getSharedSecret(a, b); // pq-allow:\n');
		expect(hits[0].allowed).toBe(false);
		expect(summarize(hits).action).toBe('fix');
	});
});

describe('summarize', () => {
	it('ranks fix over plan over chain-only', () => {
		expect(summarize([c('chain'), c('sig')]).action).toBe('plan');
		expect(summarize([c('chain')]).action).toBe('chain-only');
		expect(summarize([c('sig'), c('runtime')]).action).toBe('fix');
		expect(summarize([]).action).toBe('none');
	});
});

describe('grade', () => {
	const n = (cls: Parameters<typeof c>[0], k: number) => Array.from({ length: k }, () => c(cls));
	it('grades clean code and chain-only code A+', () => {
		expect(summarize([])).toMatchObject({ score: 100, grade: 'A+' });
		expect(summarize(n('chain', 40))).toMatchObject({ score: 100, grade: 'A+' });
	});
	it('grades classical signatures alone A, however many there are', () => {
		expect(summarize([c('sig')])).toMatchObject({ score: 96, grade: 'A' });
		expect(summarize(n('sig', 30))).toMatchObject({ score: 90, grade: 'A' });
	});
	it('keeps anything that needs fixing out of the A band', () => {
		for (const cls of ['kex', 'tls', 'runtime', 'sym'] as const) {
			const { action, score, grade } = summarize([c(cls)]);
			expect(action).toBe('fix');
			expect(score).toBeLessThanOrEqual(79);
			expect(grade.startsWith('A')).toBe(false);
		}
	});
	it('charges more for more findings, capped per class', () => {
		expect(summarize([c('kex')]).score).toBe(65);
		expect(summarize(n('kex', 3)).score).toBe(61);
		expect(summarize(n('kex', 100)).score).toBe(50);
		expect(summarize([...n('kex', 100), ...n('tls', 100), ...n('runtime', 100), ...n('sym', 100)])).toMatchObject({ score: 0, grade: 'F' });
	});
	it('does not count pq-allow exceptions', () => {
		expect(summarize([{ cls: 'kex', allowed: true }, c('sig')])).toMatchObject({ action: 'plan', grade: 'A' });
	});
});

describe('scanRepo', () => {
	const root = mkdtempSync(join(tmpdir(), 'pq-scan-'));
	afterAll(() => rmSync(root, { recursive: true, force: true }));

	it('scans source and config, and skips vendored and minified code', () => {
		mkdirSync(join(root, 'src'), { recursive: true });
		mkdirSync(join(root, 'node_modules/tweetnacl'), { recursive: true });
		mkdirSync(join(root, 'lib/forge-std'), { recursive: true });
		writeFileSync(join(root, 'src/seal.js'), 'export const seal = (m, n, pk, sk) => nacl.box(m, n, pk, sk);\n');
		writeFileSync(join(root, 'Dockerfile'), 'FROM node:20-slim\nCMD ["node", "src/seal.js"]\n');
		writeFileSync(join(root, 'node_modules/tweetnacl/nacl.js'), 'nacl.box = function () {};\n');
		writeFileSync(join(root, 'lib/forge-std/x.sol'), "string constant A = 'aes-128-gcm';\n");
		writeFileSync(join(root, 'src/bundle.min.js'), 'nacl.box(a,b,c,d);');
		const { hits } = scanRepo(root);
		expect(hits.map((h) => `${h.file}:${h.rule}`).sort()).toEqual(['Dockerfile:runtime.node-image', 'src/seal.js:kex.nacl-box']);
		expect(summarize(hits).action).toBe('fix');
	});
});

describe('GitHub tarball scan', () => {
  const root = mkdtempSync(join(tmpdir(), 'pq-tar-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('reads a real gzip tarball, strips the root folder and skips vendored code', () => {
    const top = join(root, 'owner-repo-abc123');
    mkdirSync(join(top, 'src/deep/' + 'x'.repeat(120)), { recursive: true });
    mkdirSync(join(top, 'node_modules/tweetnacl'), { recursive: true });
    writeFileSync(join(top, 'src/seal.js'), 'export const seal = (m, n, pk, sk) => nacl.box(m, n, pk, sk);\n');
    writeFileSync(join(top, 'src/deep/' + 'x'.repeat(120) + '/tls.js'), "tls.connect({ minVersion: 'TLSv1' })\n");
    writeFileSync(join(top, 'Dockerfile'), 'FROM node:20-slim\n');
    writeFileSync(join(top, 'node_modules/tweetnacl/nacl.js'), 'nacl.box = function () {};\n');
    const out = join(root, 'repo.tar.gz');
    const r = spawnSync('tar', ['-czf', out, '-C', root, 'owner-repo-abc123']);
    expect(r.status).toBe(0);
    const { files, hits } = scanTarEntries(readTar(gunzipSync(readFileSync(out))));
    expect(files).toBe(3);
    expect(hits.map((h) => `${h.file.replace(/x{120}/, 'LONG')}:${h.rule}`).sort()).toEqual([
      'Dockerfile:runtime.node-image',
      'src/deep/LONG/tls.js:tls.legacy-version',
      'src/seal.js:kex.nacl-box',
    ]);
  });

  it('parses the repository forms people paste', () => {
    expect(parseRepo('nirholas/post-quantum-ready')).toBe('nirholas/post-quantum-ready');
    expect(parseRepo('https://github.com/nirholas/post-quantum-ready.git')).toBe('nirholas/post-quantum-ready');
    expect(parseRepo('github.com/nirholas/post-quantum-ready/tree/main/src')).toBe('nirholas/post-quantum-ready');
    expect(parseRepo('github:a/b')).toBe('a/b');
    expect(parseRepo('not a repo')).toBeNull();
    expect(parseRepo('../etc/passwd')).toBeNull();
  });
});

describe('pq-allow-file', () => {
  it('allows every hit in a file marked in its first five lines, and only there', () => {
    const body = 'const ecdh = crypto.createECDH("prime256v1");\n';
    expect(scanText('a.js', `// pq-allow-file: probe\n${body}`).every((h) => h.allowed)).toBe(true);
    expect(scanText('a.js', `${'\n'.repeat(6)}// pq-allow-file: too late\n${body}`).some((h) => !h.allowed)).toBe(true);
  });
});

describe('tls.curves-pinned in prose', () => {
  it('ignores a sentence that names the nginx directive, still flags the directive', () => {
    expect(rules('a.ts', '"Set the ssl_ecdh_curve directive in nginx or Groups in OpenSSL."')).not.toContain('tls.curves-pinned');
    expect(rules('nginx.conf', 'ssl_ecdh_curve X25519:prime256v1;')).toContain('tls.curves-pinned');
    expect(rules('nginx.conf', 'ssl_ecdh_curve X25519MLKEM768:X25519;')).not.toContain('tls.curves-pinned');
  });
});
