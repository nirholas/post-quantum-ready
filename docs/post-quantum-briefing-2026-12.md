# Post-quantum briefing: the December 2026 NSA advisory and everything around it

A sourced reading of the NSA's 2026-12-02 post-quantum advisory (PP-26-4956),
how experts read it, the lattice research news that landed the same week, the
standards and government timelines, and what browsers, CAs, standards bodies
and platform vendors did in 2025 and 2026. Collected 2026-12-03, extended
2026-12-10. The NSA and CNSS sites block automated fetches, so their documents
were read from supplied copies of the press release, the advisory, the CNSA 2.0
FAQ v2.2 and NIST IR 8547.

Use it with the [live scanner](https://postquantumready.dev) (your TLS),
the [code scanner](https://postquantumready.dev/code) (your source) and the
[deadline timeline](https://postquantumready.dev/research) (machine-readable at
`/api/v1/research`).

## 1. What happened

On 2026-12-02 three US documents came out together:

1. **NSA press release**, "NSA Advises Immediate Transition to Post-Quantum
   Cryptography to Protect National Security Systems". It tells owners,
   operators and vendors of National Security Systems (NSS) to accelerate the
   move to post-quantum cryptography (PQC) immediately. The trigger: "Frontier
   SI companies have engaged with the U.S. government to responsibly disclose
   recent discoveries that impact the security of some cryptographic systems
   currently in use." It names no company and no algorithm.
   https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/
2. **NSA Cybersecurity Advisory PP-26-4956**, "Immediate Actions to Push Toward
   Post-Quantum" (7 pages, Ver 1.0, December 2026). Six ordered actions,
   summarised in section 2 below. It sets no new deadline.
   https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF
3. **Joint statement from ONCD, NSA and CISA**, "Joint Statement on Recent
   Advances in Cryptographic and Cybersecurity Capabilities". Key line: "Our
   current assessment, in consultation with these technology companies, is that
   recent SI advances do not present an immediate and widespread threat to that
   cryptography." It ties the push to Executive Order 14412.
   https://www.cisa.gov/news-events/news/joint-statement-recent-advances-cryptographic-and-cybersecurity-capabilities

Same day, eight companies including Anthropic published a joint statement
backing the US guidance:
https://www.anthropic.com/news/joint-statement-post-quantum-cryptography

The NSA press release also points to its **Post-Quantum Cryptography Resource
Hub** (https://www.nsa.gov/Cybersecurity/Post-Quantum-Cybersecurity-Resources/).
The hub restates that CNSA 2.0 is the NSS algorithm suite under CNSSP 15
(released 2025-03-04), points to the CNSA 2.0 FAQ for timelines, and says NSA
does not recommend quantum key distribution or other "quantum cryptography" for
NSS. The hub itself states no dates; the 2027 and 2030 dates quoted in press
coverage come from the FAQ (section 5).

## 2. The advisory's six actions (PP-26-4956)

Header as printed: "PP-26- 4956 | December 2026 Ver 1.0". The purpose line says
NSA issues it as part of its "cybersecurity and super intelligence (SI)
missions", the same "SI" wording as the press release. One citation is
inconsistent: reference [3] is titled "Strategy for Migrating to Automated PQC
Discovery and Inventory Tools", but its URL is the 2023 CISA/NSA/NIST
"Quantum-Readiness" factsheet listed in section 5.

The actions are ordered "to emphasize quick wins with the broadest reach first":

1. **Inventory where cryptography is used.** TLS, IPsec, SSH, PKI, code
   signing, Wi-Fi, identity credentials. Record the algorithm per system and
   flag anything outside CNSA 2.0 or CNSA 1.0, naming "DSA, elliptic curves
   other than P-384 or P-521 for ECDH or ECDSA, EdDSA, deprecated
   Diffie-Hellman groups, pairing-based cryptography."
2. **Move TLS to 1.3 with approved profiles.** Enable PQC where available;
   hybrid key exchange per RFC 10024 is explicitly allowed. Remove weaker
   curves and deprecated DH groups. TLS 1.2 with CNSA 1.0 where 1.3 is
   impossible.
3. **Stand up PQC certificate authorities and roots of trust.** Interim roots at
   RSA-3072 (2048 for legacy) or P-384.
4. **Replace certificates, PKI and code signing.** Reissue certificates on
   deprecated algorithms, re-sign software and firmware, remove old trust
   anchors, track owners.
5. **Update software and firmware to enable PQC**, then configure products to
   use only the approved profile ("Do not leave non-PQC defaults in place").
6. **Triage what cannot be upgraded.** Mitigation plan per system, isolation,
   and live traffic detection for residual weak cryptography.

Appendix algorithms:

- **CNSA 2.0** (CNSSP 15, March 2025): AES-256, ML-KEM-1024 (FIPS 203),
  ML-DSA-87 (FIPS 204), SHA-384/512; LMS and XMSS for firmware and software
  signing (SP 800-208); SHA3-384/512 for internal hardware integrity only.
- **CNSA 1.0** (CNSSP 15, October 2016), the interim fallback: AES-256, ECDH
  and ECDSA on P-384, SHA-384, DH and RSA at 3072 bits or more.

## 3. How to read it: the expert analysis

The documents name no broken algorithm, so the reading matters.

- **Filippo Valsorda, "What to Make of the NSA Advisory" (2026-12-02, marked
  hastily drafted).** Reads the advisory's exclusion of every curve except
  P-384 and P-521 as calling out P-256 and Curve25519 (X25519 and Ed25519).
  Because the trigger is AI-disclosed discoveries with no mention of a quantum
  computer, he concludes "this is a classical attack." His summary: 256-bit
  curves "are likely broken or significantly weaker than we thought"; RSA and
  P-384 "might be fine as an interim solution"; "ML-DSA and ML-KEM are doing
  fine and it's what we need to move to ASAP." Recommends X25519MLKEM768 for TLS,
  ML-DSA for private PKI, and OpenSSH 10.6 with `ssh-mldsa44-ed25519` keys.
  https://words.filippo.io/nsa-advisory/
- **VentureBeat (Louis Columbus, 2026-12-02).** Reports Valsorda's reading,
  notes NSA has not confirmed it, and confirms the advisory "sets no new
  deadline."
  https://venturebeat.com/security/nsa-cites-ai-discoveries-in-encryption-warning-as-a-cryptographer-says-the-threat-may-not-require-quantum-computers
- **Bitsight (2026-12-03), the cautious counter-reading.** Calls the advisory's
  list of non-approved algorithms "a checklist for the inventory, not a claim
  that any of them are broken." Practical advice: CBOM-style inventory, TLS 1.3
  with X25519MLKEM768, private PKI and code signing first, vendor roadmaps.
  https://www.bitsight.com/blog/what-the-nsa-post-quantum-pqc-advisory-means-for-security-teams

Both readings lead to the same actions; they differ on urgency for signatures
and classical-only key exchange on 256-bit curves. Planning for the stricter
reading costs little: hybrid ML-KEM is already a configuration change.

## 4. The lattice research behind part of the news

Anthropic released four lattice-cryptography papers on 2026-11-30, found by an
internal Claude research model. None of the government documents names
Anthropic, and the link between this research and the "discoveries" in the NSA
release is not established.

- **Cryptography Incident Review Group (CIRG), "Initial Assessment of
  Anthropic's Findings on Lattice Cryptography" (2026-11-30).** The lead result
  is "a quantum, quasi-polynomial-time algorithm for attacking certain
  module-lattice problems." Against ML-KEM and ML-DSA it "requires vastly more
  computation than the best previously known attacks" (2^1000 quantum operations
  is "far below its cost" for ML-KEM-512 and ML-DSA-44). No classical
  improvement on any mainstream lattice scheme. Expects the attack to be
  improved. Recommends continuing the PQC transition, choosing the highest
  security level, using hybrids, and designing for crypto-agility. It does not
  mention elliptic curves or RSA. https://cirg.org/statements/1/
- Lean 4 formalization of the results, as linked by CIRG:
  https://github.com/anthropics/formal-math/tree/main/lattices
- Secondary coverage: Quantum Computing Report
  (https://quantumcomputingreport.com/anthropic-publishes-ai-discovered-quasi-polynomial-quantum-algorithm-for-structured-lattices/),
  The Record (https://therecord.media/anthropic-quantum-cryptographic-attack-not-a-threat).

Takeaway: ML-DSA and ML-KEM remain the target. Prefer the highest parameter
set (ML-KEM-1024, ML-DSA-87) and keep hybrids.

## 5. Standards, policy and timelines

US policy:

- **Executive Order 14412**, "Securing the Nation Against Advanced
  Cryptographic Attacks", signed 2026-06-22, 91 FR 38483. Federal high-value
  assets and high-impact systems move to PQC key establishment by
  **2030-12-31** and PQC signatures by **2031-12-31**. CISA publishes minimum
  elements of a cryptographic bill of materials within 270 days (about
  2027-03-19). FAR rule requiring covered contractors to use FIPS (including PQC
  FIPS) by 2030-12-31.
  https://www.whitehouse.gov/presidential-actions/2026/06/securing-the-nation-against-advanced-cryptographic-attacks/
- **NIST IR 8547 (final, October 2026)**, "Transition to Post-Quantum
  Cryptography Standards", approved 2026-10-21, doi 10.6028/NIST.IR.8547. NIST
  will "deprecate and ultimately remove quantum-vulnerable algorithms from its
  standards by 2035, with high-risk systems transitioning much earlier."
  https://csrc.nist.gov/pubs/ir/8547/final
  - **Signatures:** ECDSA (112 bits of security or more), EdDSA (128 or more)
    and RSA (112 or more) are deprecated after 2030 and disallowed after 2035.
  - **Key establishment:** finite-field and elliptic-curve DH and MQV, and RSA
    key transport, follow the same 2030 deprecation and 2035 disallowance. This
    replaces the earlier SP 800-57 plan to disallow 112-bit public-key schemes
    on 2031-01-01.
  - **Symmetric and hashes:** 112-bit symmetric standards are disallowed in
    2030, and SHA-1 is disallowed in FIPS modules after 2030.
  - **Defaults:** ML-KEM-768 is the recommended general-purpose parameter set.
    ML-DSA-87 is security category 5. HQC and FN-DSA (FALCON) FIPS are in
    development.
  - **Hybrids:** hybrid key establishment is FIPS-validatable when one
    component is approved (SP 800-56C, SP 800-227). Dual signatures are
    accommodated when one component is approved.
  - **Related federal dates:** OMB M-26-15 (2026-06-24) sets the 2030 and 2031
    high-value-asset deadlines. EO 14306 with M-26-15 requires TLS 1.3 support
    by 2030-01-02. The next SP 800-52 revision will cover hybrid key exchange.
    NIST's NCCoE runs a migration practice-guide project.
- **CISA, NSA and NIST, "Quantum-Readiness: Migration to Post-Quantum
  Cryptography" (2023-08-21)**: roadmap, inventory, vendor engagement.
  https://www.cisa.gov/resources-tools/resources/quantum-readiness-migration-post-quantum-cryptography
- **NSA, "The Commercial National Security Algorithm Suite 2.0 and Quantum
  Computing FAQ", v2.2** (U/OO/6072712-26, PP-26-3194, October 2026), the FAQ
  the advisory and the hub cite:
  https://media.defense.gov/2022/Sep/07/2003071836/-1/-1/0/CSI_CNSA_2.0__FAQ_v2.2.PDF
  - **Timeline.** From 2027-01-01, CNSA 2.0 is required in all new NSS
    acquisitions, and new deployments are expected to comply. During 2027 NIAP
    stops accepting products that have not begun the transition, and no new NSS
    product should ship a burned-in root of trust that is not
    quantum-resistant. From late 2027 NIAP begins archiving partially
    quantum-resistant and quantum-vulnerable certificates. By 2030-12-31,
    equipment that cannot support CNSA 2.0 is phased out and encryption is
    quantum-resistant by default. From 2031-12-31, CNSA 2.0 is mandated. The
    overall goal is NSM-10's 2035 target. In October, two months before the
    advisory, the FAQ said NSA did "not anticipate any changes" to these
    timelines. Unlike earlier versions, v2.2 has no per-category table.
  - **Signing.** For firmware and software signing, LMS with SHA-256/192 is
    preferred; the multi-tree variants HSS and XMSS^MT are not allowed.
    SLH-DSA is not approved for NSS. ML-DSA is approved for software signing
    (for example distributed signing), while LMS and XMSS are urged now for
    firmware.
  - **ML-DSA details.** HashML-DSA is not allowed. Pre-hashing goes through
    the "external mu" mode defined in the IETF "CNSA 2.0 Profile for
    Certificates and CRLs" draft. FN-DSA will not be added, nor anything from
    NIST's additional-signature on-ramp.
  - **Hashes and KDFs.** SHA-3 is allowed only for internal hardware integrity.
    SHA-256 and SHA-3 are not allowed as the PRF in DRBGs or key derivation
    within CNSA 2.0 (SHA-384/512 are).
  - **Hybrids and PKI.** Hybrid key establishment is not required, and only
    NSA-identified hybrids count as compliant (the IKEv2 example combines CNSA
    1.0 key establishment with ML-KEM-1024). For PKI, NSA wants a parallel PKI
    rather than composite certificates.
  - **Interim and legacy.** P-384 and RSA-3072 are the interim algorithms.
    Smaller curves have been deprecated in NSS since 2016, and the 2025 CNSSP 15
    revoked the remaining exemptions (eight years of waivers ended).
  - **Out of scope.** Cryptocurrencies are not NSS, and their communities make
    their own determinations. There is no generally approved solution yet for
    blockchains or threshold signatures.
  - Also cites NSPM-12 (2026-06-12). The FAQ refers to "NISTIR 8647", a typo
    for NIST IR 8547.
- **CNSS Policy 15**, "Use of Public Standards for Secure Information Sharing",
  2025-03-04 (prior version 2016-10-20), which makes CNSA 2.0 binding for NSS;
  and **CNSS Policy 11** (acquisition of IA products), also 2025-03-04. Both are
  on https://www.cnss.gov/CNSS/issuances/Policies.cfm, which needs a DoD root
  certificate to load.

Algorithm standards (NIST):

- FIPS 203, ML-KEM (2024-08-13): https://csrc.nist.gov/pubs/fips/203/final
- FIPS 204, ML-DSA (2024-08-13): https://csrc.nist.gov/pubs/fips/204/final
- FIPS 205, SLH-DSA (2024-08-13): https://csrc.nist.gov/pubs/fips/205/final
- SP 800-208, LMS and XMSS (2020-10): https://csrc.nist.gov/pubs/sp/800/208/final
- NIST PQC project news (HQC selected 2025-03; additional signatures round 3
  2026-05): https://csrc.nist.gov/projects/post-quantum-cryptography

Protocols (IETF):

- **RFC 10024**, "Post-Quantum Traditional (PQ/T) Hybrid Key Agreement
  Mechanisms for TLS 1.3" (Proposed Standard, August 2026). Groups:
  X25519MLKEM768 (0x11EC, recommended), SecP256r1MLKEM768 (0x11EB),
  SecP384r1MLKEM1024 (0x11ED, the CNSA 2.0 strength).
  https://datatracker.ietf.org/doc/rfc10024/
- **draft-becker-cnsa2-tls-profile**, "Commercial National Security Algorithm
  (CNSA) Suite 2.0 Profile for TLS 1.3", latest revision -06. The advisory
  spells it "tlsprofile" without the hyphen, which is why its link 404s (and
  why a datatracker search for "cnsa" can miss it). Individual submission with
  no IETF standing. Requires ML-KEM-1024 for key establishment and ML-DSA-87
  for signatures, with TLS 1.3 only; -06 adds a DTLS 1.3 section using
  ML-KEM-1024 (codepoint 0x0202). Note this is pure ML-KEM-1024, not the
  SecP384r1MLKEM1024 hybrid.
  https://datatracker.ietf.org/doc/draft-becker-cnsa2-tls-profile/
  Sibling profiles: SSH (https://datatracker.ietf.org/doc/draft-becker-cnsa2-ssh-profile/)
  and IPsec (https://datatracker.ietf.org/doc/draft-guthrie-cnsa2-ipsec-profile/,
  extra IKE_INTERMEDIATE exchange with ML-KEM-1024). The CNSA 1.0 profile for
  TLS and DTLS is RFC 9151.

Allied guidance:

- **ASD's ACSC, CISA and NSA, "Post-quantum questions to ask your vendors"**
  (ASD first published 2026-07-16; joint version November 2026). Vendor-neutral
  questions organised by ASD's LATICE phases.
  https://www.cyber.gov.au/business-government/secure-design/quantum/post-quantum-questions-to-ask-your-vendors
  (full PDF: https://www.cyber.gov.au/sites/default/files/2026-11/Post-quantum%20questions%20to%20ask%20your%20vendors%20%28November-2026%29.pdf;
  NSA's copy, dated 2026-11-04: https://media.defense.gov/2026/Nov/04/2004022835/-1/-1/0/POST_QUANTUM_QUESTIONS_TO_ASK_YOUR_VENDORS.PDF)
- **UK NCSC, "NCSC advises urgent action on migration to post-quantum
  cryptography" (2026-12-02).** Backs the NSA advisory and keeps the UK
  timeline: highest-priority actions done "by 1st January 2031" (the wider NCSC
  timeline is discovery and planning by 2028, full migration by 2035).
  https://www.ncsc.gov.uk/news/ncsc-advises-urgent-action-on-migration-to-post-quantum-cryptography

## 6. Browser, standards, industry and further agency guidance (collected 2026-12-10)

This section covers everything credible that landed in 2025 and 2026: browser root
programs and CAs (which set the only hard dates), IETF standards, further
agency texts, and what the large platform vendors did. "Verified" sources were
opened on 2026-12-10; "secondary" means only coverage or search results were
reachable.

### Hard dates from browsers and CAs

- **Chrome distrusts chains through an ECDSA P-256 CA from 2027-03-15**
  ([blog.google](https://blog.google/security/keeping-https-connections-safe-in-chrome/),
  2026-12-03, verified). Edge and WebView2 follow on the same date
  ([blogs.windows.com](https://blogs.windows.com/msedgedev/2026/12/04/post-quantum-certificate-changes-coming-to-microsoft-edge/),
  2026-12-04, verified); Windows reportedly removes P-256 roots on 2027-02-23
  (secondary). Apple follows on the same date for every iOS and macOS client,
  apps included: Apple Root Program policy v2.1
  ([github.com/apple/apple-root-program](https://github.com/apple/apple-root-program/commit/cd39a393402bfaab4c14a982fffab7a03e223b62),
  2026-12-10, verified) bans P-256 subordinate CAs now, bans a P-256 CA key
  signing subscriber certificates from 2027-01-15, and blocks every P-256 CA
  certificate in its store on 2027-03-15 whatever the leaf key. A P-256 leaf
  is still allowed. Google Trust Services changed its
  issuing-CA defaults to match
  ([developers.google.com](https://developers.google.com/public-key-infrastructure/updates/december2026-issuing-ca-defaults)).
- **Chrome Quantum-resistant Root Program**
  ([policy](https://googlechrome.github.io/chromerootprogram/cqrp/policy/),
  secondary). Chrome will not add PQ X.509 to its main store; a separate store
  holds Merkle Tree Certificate CAs, rollout targeted for Q3 2027, issued over
  ACME with ARI.
- **Shorter certificate lifetimes: CA/Browser Forum SC-081v3**
  ([cabforum.org](https://cabforum.org/working-groups/server/ballots/)): 200
  days now, 100 days from 2027-03-15, 47 days from 2029-03-15. Let's Encrypt
  moves to 64-day certificates from 2027-02-10
  ([letsencrypt.org](https://letsencrypt.org/2026/10/07/64-day-certs)) and
  recommends P-384 or RSA-3072 keys
  ([letsencrypt.org](https://letsencrypt.org/2026/12/03/crypto-algorithms),
  2026-12-03, verified).
- **Mozilla** ([blog.mozilla.org](https://blog.mozilla.org/en/mozilla/post-quantum-transition/),
  2026-12-03, verified): 52 percent of Firefox handshakes are already hybrid
  PQ; no hard date.

### IETF standards now published

- **RFC 10024** (August 2026): the hybrid TLS groups X25519MLKEM768,
  SecP256r1MLKEM768 and SecP384r1MLKEM1024. **RFC 9846** (July 2026) replaces
  RFC 8446 as TLS 1.3.
- **RFC 9964** (May 2026): ML-DSA in JOSE and COSE. Key type `AKP`, algorithm
  names `ML-DSA-44/65/87`, the private key is the 32-byte seed only, and
  signing uses the empty context.
- **RFC 9881 and 9882** (October 2025): ML-DSA in X.509 and CMS. **RFC 10042**
  (August 2026): hybrid ML-KEM for SSH.

### Further agency texts

- **NIST will revise SP 800-52 (TLS)**
  ([csrc.nist.gov](https://csrc.nist.gov/News/2026/nist-will-revise-tls-guidelines),
  2026-11-19, verified). TLS 1.2 becomes optional, and RSA key exchange,
  static DH and SHA-1 suites are deprecated. AEAD only, PQC added.
- **NIST's revised deprecation timeline**, promised in its 2026-12-03 statement,
  was not published as of 2026-12-10.
- **OMB M-26-15** (2026-06-24, PDF unread, secondary): agencies on TLS 1.3 by
  2030, key establishment migrated by end 2030, signatures by end 2031, all by
  2035. It asks for an automated inventory feeding a central CBOM. **EO 14412**
  follow-ons: a FAR rule on contractor FIPS compliance due about 2026-12-19,
  and CISA/NIST CBOM minimum elements due about 2027-03-19 (secondary).
- **CISA, NSA and FBI, 2026 Minimum Elements for an SBOM**
  ([cisa.gov](https://www.cisa.gov/resources-tools/resources/2026-minimum-elements-software-bill-materials-sbom),
  2026-07-29, verified).
- **UK NCSC, "Using TLS to protect data" v1.2**
  ([ncsc.gov.uk](https://www.ncsc.gov.uk/guidance/using-tls-to-protect-data),
  2026-12-02, verified). It recommends hybrid X25519MLKEM768 and keeping
  ECDSA or RSA certificates until PQ authentication is standardised.
- **ENISA, impact of AI on PQC**
  ([enisa.europa.eu](https://www.enisa.europa.eu/news/impact-of-ai-on-post-quantum-cryptography),
  2026-12-07, verified): crypto-agility, hybrids and a CBOM. **EUCC Agreed
  Cryptographic Mechanisms v3** (2026-12-03): ML-KEM only in hybrid, and RSA
  from 3000 bits (secondary).
- **Australia, ASD ISM December 2026** (secondary). New products should support
  ML-DSA-87, ML-KEM-1024, SHA-384 and AES-256 by 2030, with a transition plan
  by end 2026.
- **Canada, ITSP.40.111 v5**
  ([cyber.gc.ca](https://www.cyber.gc.ca/en/guidance/cryptographic-algorithms-unclassified-protected-protected-b-information-itsp40111),
  effective 2026-05-29, verified). RSA must be 3072 bits or more by end 2030.
  EdDSA and ECDSA without a PQ companion should be phased out by end 2035;
  it is the first national text that names EdDSA.
- **NIST SP 800-63-4** ([pages.nist.gov](https://pages.nist.gov/800-63-4),
  July 2025, verified): syncable passkeys count as phishing-resistant.
  **NIST SP 800-108 Rev 1** draft (key derivation) takes comments until
  2026-12-18.

### What the platform vendors did

- **Node.js security release, 2026-12-07**
  ([nodejs.org](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)):
  24.24.0, 22.24.0 and 26.15.0 fix HIGH-severity issues in `createPublicKey`,
  `verify`, `encapsulate` and TLS.
- **Google Cloud.** Cloud KMS ML-DSA signing is GA at SOFTWARE protection
  only, with HSM-backed PQ planned for 2028
  ([release notes](https://docs.cloud.google.com/kms/docs/release-notes),
  [roadmap](https://cloud.google.com/blog/products/identity-security/pqc-in-plaintext-google-clouds-post-quantum-cryptography-roadmap)).
  ML-KEM and X-Wing KEMs are also available. Load balancer SSL policies
  gained a post-quantum key exchange field (`DEFAULT`, `ENABLED`,
  `DEFERRED`; [docs](https://docs.cloud.google.com/load-balancing/docs/ssl-policies-concepts)).
- **Cloudflare**
  ([pq is still safe](https://blog.cloudflare.com/pq-is-still-safe/),
  [automatic origin key exchange](https://blog.cloudflare.com/automatic-key-exchange-for-origins/),
  [PQ origin authentication](https://blog.cloudflare.com/post-quantum-authentication-to-origins/),
  [Project Quantum Leap](https://blog.cloudflare.com/project-quantum-leap/)).
  Cloudflare now uses hybrid PQ to origins automatically, and Workers expose
  ML-KEM and ML-DSA.
- **AWS** KMS ML-KEM is GA in HSM
  ([aws.amazon.com](https://aws.amazon.com/about-aws/whats-new/2026/10/kms-ml-kem-post-quantum/)).
  **Microsoft** set a 2029 internal target, and its PQC APIs are GA
  ([microsoft.com](https://www.microsoft.com/en-us/security/blog/2026/06/30/microsoft-advances-quantum-safe-security-as-the-risk-timeline-shifts/)).
  **Apple** OS 26 negotiates hybrid PQ TLS by default
  ([WWDC25](https://developer.apple.com/videos/play/wwdc2025/314/)).
  **Meta** published a migration-levels framework
  ([engineering.fb.com](https://engineering.fb.com/2026/04/16/security/post-quantum-cryptography-migration-at-meta-framework-lessons-and-takeaways/)).
  **Vercel** serves inbound PQ and is moving to Node 24
  ([vercel.com](https://vercel.com/blog/vercels-response-to-the-nsa-guidance-on-post-quantum-cryptography)).
- **Joint industry statement**, 2026-12-02
  ([openai.com](https://openai.com/index/joint-statement-post-quantum-cryptography/)).
  An Anthropic and OpenAI statement of 2026-12-05 builds on it.
- **GitHub drops `ssh-rsa` (SHA-1) signatures and DH-GEX on 2027-01-13**
  ([changelog](https://blog.github.com/changelog/2026-09-22-security-improvements-for-ssh/)).
- **Python and Ubuntu runtimes.** Ubuntu 26.04 ships OpenSSL 3.5
  ([ubuntu.com](https://ubuntu.com/blog/ubuntu-post-quantum-cryptography)),
  `nvidia/cuda:*-ubuntu26.04` images exist, and Python `cryptography` 48 adds
  ML-KEM and ML-DSA
  ([Trail of Bits](https://blog.trailofbits.com/2026/06/30/shipping-post-quantum-cryptography-to-python/)).
