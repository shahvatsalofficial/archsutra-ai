# Independent audit scope (ready for hire)

<!-- summary: What a third-party auditor should cover, what is already hardened in-repo, and what is out of scope. Not an audit report. -->

Status: **scope document only**. No independent audit or pen-test has been performed. ClickUp task `14yh2xk1tg5` stays open until a report is published.

## Product under review

- Package: `archsutra-ai` (CLI + skills + agents)
- Language: TypeScript ESM, Node.js ≥ 20
- Runtime dependencies: none
- Network: only `intel-sync` opens a socket; `--offline` / `ARCHSUTRA_OFFLINE=1` refuses sockets

## In scope (priority order)

1. Path containment and writes: `src/fsutil.ts`, `src/adapters.ts`, install/uninstall, report atomic writes and locks.
2. Parsing of untrusted repository text: walk bounds, line-length skip, binary/UTF-16 handling, ReDoS budget.
3. Redaction and findings output: `src/redact.ts`, SARIF/HTML/Markdown/JSON exporters (no secret leakage).
4. Local crypto surfaces: Ed25519 report signatures, intel DSSE verify (not Sigstore).
5. Release pipeline: pinned Actions, npm provenance, SBOM/checksums, trusted publish.
6. Skills/agents install layout writers (host adapters).

## Already run before an auditor arrives

- CodeQL (JS/TS + Actions)
- OSV lockfile scan (fail on vuln)
- npm audit + registry signatures
- Dependency review (new vulnerable / copyleft)
- Fuzz jobs on untrusted text parsers
- Mutation score floor on redact/heuristics
- Air-gapped audit job
- Dogfood secret scan of git history

## Out of scope

- Findings the CLI reports about third-party apps (heuristic review aids)
- Guaranteeing absence of vulnerabilities in scanned repos
- macOS CI (not in matrix; document as untested)
- Trademark/legal opinions

## Deliverables expected from the auditor

1. Written scope confirmation and methodology.
2. Full report (public or dual public+private), including severity and reproduction.
3. Fix verification pass after maintainer patches.
4. Optional short public summary for the trust centre.

## How to engage

Owner applies through OSTIF, a funded OpenSSF/NLnet-style slot, or a paid firm. Contact: GitHub private advisory for vulnerabilities found during the engagement; otherwise open an issue linking the public report.
