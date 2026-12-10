# Turn on post-quantum TLS: X25519MLKEM768 by stack

Hybrid X25519MLKEM768 key exchange protects today's traffic against "harvest now,
decrypt later". It is a configuration change, not a migration: clients that do not
support it keep using X25519. Check the result at
[postquantumready.dev](https://postquantumready.dev) or with
`npx post-quantum-ready yourdomain.com`.

## The rule of thumb

Any TLS stack built on **OpenSSL 3.5+** or **Go 1.24+**
offers X25519MLKEM768 by default. Most "not post-quantum" results come from one of two things:

1. **An old TLS library** (OpenSSL 3.0 to 3.4, Node before 22.20 or 24.5, Go before 1.24).
2. **A pinned group list** that predates ML-KEM (`ssl_ecdh_curve`, `ecdhCurve`,
   `CurvePreferences`). A pin overrides the good default.

`npx post-quantum-ready code .` finds both in your repo.

## nginx

With OpenSSL 3.5 or newer, leave `ssl_ecdh_curve` unset (the OpenSSL default list
already starts with X25519MLKEM768), or put it first:

```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ecdh_curve X25519MLKEM768:X25519:prime256v1;
```

Check the linked library with `nginx -V 2>&1 | grep -o 'OpenSSL [0-9.]*'`. Debian bookworm
and Ubuntu 24.04 ship OpenSSL 3.0; Debian trixie and Ubuntu 26.04 ship 3.5.

## Node.js

Node 22.20+, 24.5+ and 25+ bundle OpenSSL 3.5, so the default group list includes
X25519MLKEM768. If you set `ecdhCurve`, include it:

```js
tls.createServer({ ecdhCurve: "X25519MLKEM768:X25519:P-256", minVersion: "TLSv1.2", key, cert });
```

Check with `node -p process.versions.openssl` (needs 3.5 or newer). In Docker, use
`node:24` (24.5+) or `node:22` (22.20+) images.

## Go

Go 1.24+ enables X25519MLKEM768 by default. If you set `CurvePreferences`, add it
first, or delete the setting:

```go
cfg := &tls.Config{CurvePreferences: []tls.CurveID{tls.X25519MLKEM768, tls.X25519, tls.CurveP256}}
```

Caddy and Traefik inherit this from Go: a release built with Go 1.24+ and no pinned curves is post-quantum by default.

## Cloudflare

Cloudflare offers X25519MLKEM768 to visitors by default and to origins automatically.
The common gap is the certificate: edge certificates issued by Google Trust Services
chain to a P-256 intermediate, which Chrome and Apple distrust on 2027-03-15. Under
**SSL/TLS > Edge Certificates**, set the Universal SSL certificate authority to
**Let's Encrypt** for an all-P-384 chain, and set **Minimum TLS Version** to 1.2.
Workers custom domains get their own Google-issued certificate; serving a Worker
through a zone route instead uses the zone's Universal SSL certificate.
postquantumready.dev grades A 96 with exactly this setup.

## Certificates: the 2027-03-15 P-256 distrust

Chrome, Edge and Apple stop trusting certificates issued by ECDSA P-256 CAs on
2027-03-15. The leaf key can stay P-256; what matters is the issuing CA's key. Choose
a CA whose intermediates are RSA or P-384, and automate renewal: lifetimes drop to 200
days in 2026, 100 in 2027 and 47 in 2029.

## Code, not just the wire

TLS is one place classical crypto lives. Application-level ECDH, X25519, NaCl boxes,
RSA-OAEP and ECIES encrypt data that can be recorded and decrypted later. Scan for it:

```bash
npx post-quantum-ready code .
```

or paste a public repo at [postquantumready.dev/code](https://postquantumready.dev/code).
