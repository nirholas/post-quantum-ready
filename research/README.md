# Post-quantum research and deadline tracker

This folder documents the research dataset behind post-quantum-ready. The data
itself lives in [`src/data/pq-research.json`](../src/data/pq-research.json), so
the site, the API, the MCP server and the CLI all read the same source.

Last updated: **2026-12-10**.

## What is in the dataset

| Field | Contents |
|---|---|
| `events` | Dated items: standards, browser and CA policy, government advisories, research, vendor defaults, and upcoming deadlines. Sorted by date. |
| `standards` | The documents a post-quantum migration is measured against (FIPS 203/204/205, RFC 10024, CNSA 2.0, CA/B Forum SC-081v3, Apple Root Program v2.1 and more). |
| `faq` | Plain-language answers to the questions people ask about post-quantum TLS. |

Each event carries:

- `date` (ISO 8601) and `approximate`: `true` when only the month, quarter or
  year is known, or the date is the end of a period ("by 2035").
- `actor`, `category` (`standard`, `browser`, `ca`, `policy`, `advisory`,
  `research`, `vendor`, `deadline`) and `jurisdiction` (`global`, `US`, `UK`,
  `EU`, `DE`, `CA`, `AU`).
- `summary`: what happened, in neutral terms.
- `action`: what a site or service operator should do about it.
- `sources`: each with `title`, `url`, `published` and `verified`.
  `verified: true` means the source itself was opened and read when the entry
  was written. `verified: false` means it was known only from secondary
  coverage or the primary site could not be fetched (for example `nsa.gov` and
  `cnss.gov` block automated clients); the summary says so where it matters.

## The dates that matter most

| Date | What happens |
|---|---|
| 2027-01-01 | CNSA 2.0 required in new US National Security System acquisitions |
| 2027-01-15 | Apple: a P-256 CA key may no longer sign subscriber certificates |
| 2027-03-15 | Chrome, Edge and Apple distrust every chain through a P-256 CA; certificate lifetime falls to 100 days |
| 2027 Q3 | Chrome's Merkle Tree Certificate root program targeted |
| 2029-03-15 | Certificate lifetime falls to 47 days |
| 2030-12-31 | Post-quantum key establishment for US federal high-value systems and EU high-risk systems |
| 2031-12-31 | Post-quantum signatures for US federal high-value systems; CNSA 2.0 mandated |
| 2035 | NIST disallows RSA, ECDSA, EdDSA and classical Diffie-Hellman |

## How the scanner uses it

- The 2027-03-15 P-256 CA cutoff and the Apple v2.1 milestones are scored in
  `src/lib/scoring.ts` (a P-256 CA scores 0 of 40 certificate points, and caps
  the grade at F after the cutoff).
- The `/research` page, the `/api/v1/research` endpoint and the MCP tool
  `get_pq_deadlines` serve this file.

## Corrections and additions

Open an issue or pull request with the change and a primary source. Entries
are kept to sources that are public, citable and about post-quantum migration
of TLS, PKI, SSH and signing. When a promised document lands (for example
NIST's revised deprecation timeline, announced 2026-12-03 and not yet
published on 2026-12-10), update the matching event and bump `updated`.
