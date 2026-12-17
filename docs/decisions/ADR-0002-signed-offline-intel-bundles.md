# ADR-0002: Signed, offline intel bundles with one explicit sync command

- Status: accepted
- Date: 2026-12-10
- Deciders: Vatsal Shah

## Context

ADR-0001 keeps the CLI deterministic and offline. Users also want to know whether a dependency has a published advisory, whether a package is known malicious, and whether a runtime is past end-of-life. That data lives on the network and changes daily. An audit that quietly fetches it breaks the offline promise, makes results differ between two runs on the same commit, and sends package names to third parties without the user choosing to.

## Options

1. Fetch advisories during `audit`. Simple, but no longer offline or reproducible, and it leaks the dependency list on every run.
2. Ship a vulnerability database inside the npm package. Offline, but stale on release day and large.
3. Build a bundle with one explicit command, store it as a file, and let every other command read that file.

## Decision

Option 3.

- `intel-sync` is the only command that opens a socket. It prints each URL before contacting it, sends package names and versions only to `api.osv.dev`, and `--offline` refuses it.
- The bundle (`archsutra-intel/1`) holds OSV advisories for the project's own packages, the CISA KEV ids that match, FIRST EPSS scores, and endoflife.date cycles for the stack found. Every source and its licence is listed inside the file.
- `--sign <private.pem>` wraps the bundle in a DSSE envelope. `intel-verify` and every reader (`audit --intel`, `inventory --intel`) check signature, SHA-256, age (7 days warns), expiry, and a sequence floor against replay.
- A bundle that is missing, unsigned when a key was given, tampered, expired, or replayed produces one `AS-INT-003` info finding and no vulnerability findings. It never degrades to a silent pass, and absence of a bundle never reads as clean.
- A lockfile entry with a version the matcher cannot compare is reported as unmatched (`AS-INT-004`), not as safe.
- All code lives flat in `src/` as `intel-*.ts` and `pack-cicd.ts`. The self-audit treats each directory as a module, and sub-directories created an import cycle.

## Consequences

- Positive: `audit` stays offline and reproducible for a given bundle. The audit statement records the bundle SHA-256. A team can sync in one place and ship the signed file to air-gapped machines.
- Negative: results are only as fresh as the last sync. Reachability is a hint (an import of the package), not a call-graph proof, and findings say so.
- Not covered by this ADR: cloud, database, secrets-v2, exposed-key response, MCP ask, and VEX. Those packs shipped in 0.4.0. This ADR does not specify them.
- Revisit when a signed upstream bundle exists, or when a user needs a call-graph reachability engine.
- Amendment 2026-12-14 (0.6.0): `explain --ollama` fetches `http://127.0.0.1` only, and `serve` listens on `127.0.0.1`. Neither contacts an advisory feed. `--offline` refuses both. `intel-sync` remains the only command that contacts a public host.
- Related decision in a sibling product: [PramanaSutra AI ADR 0001, offline intel boundary](https://github.com/shahvatsalofficial/pramanasutra-ai/blob/main/docs/decisions/0001-intel-offline-boundary.md). PramanaSutra reads a bundle file and checks an Ed25519 signature you supply, and has no sync command. It is a separate bundle format and not Sigstore. This link records the relationship. It does not make the two formats interchangeable.
