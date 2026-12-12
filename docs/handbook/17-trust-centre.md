# Trust centre

One page that gathers what is proven about ArchSutra AI today. Not a certification. Not a compliance claim.

| Signal | State (2026-12-12) |
|---|---|
| npm package | `archsutra-ai@0.4.1` with provenance on the Release workflow |
| GitHub release | Tag `v0.4.1` with tarball, CycloneDX SBOMs, `SHA256SUMS`, `archsutra-ai.intoto.jsonl` |
| Tests | 116 tests on Ubuntu and Windows; macOS is not in CI |
| Coverage | Full `dist/` run: 93.69% lines, 87.58% branches, 92.50% functions |
| Rules | 86 catalog ids; `archsutra rules list \| show \| test` |
| Offline | `--offline` / `ARCHSUTRA_OFFLINE=1`; only `intel-sync` opens a socket |
| Scorecard | Last quoted public score **7.2 / 10** on `e845464`. Not claimed as 8+ |
| Branch protection | Ruleset on `main`: PR required, required checks, no force-push, no delete |
| Security contact | [SECURITY.md](../../SECURITY.md) — private GitHub advisories |
| Support | [SUPPORT.md](../../SUPPORT.md) — latest 0.x only |
| Governance | [GOVERNANCE.md](../../GOVERNANCE.md) |
| Funding | `.github/FUNDING.yml` points at GitHub Sponsors for `shahvatsalofficial`. OpenCollective and grants are not set up |
| Independent audit | Not done. Task stays open |

## Network behaviour

See [CLI reference](06-cli-reference.md) for the per-command table. Every command except `intel-sync` opens no socket.

## Known limits

- Scorecard Code-Review stays 0 while required approving reviews stay off (one maintainer lock-out risk).
- Funding programmes and an independent pen-test are not claimed.
- `bug-report` writes a local redacted bundle only; it never uploads.

## Report a problem

1. Security: GitHub private advisory (see SECURITY.md).
2. Bug / false positive: issue forms under `.github/ISSUE_TEMPLATE/`.
3. Local evidence: `archsutra bug-report --output ./archsutra-bug-report`, inspect the folder, then attach if you want.
