# Trust centre

One page that gathers what is proven about ArchSutra AI today. Not a certification. Not a compliance claim.

| Signal | State (2026-12-17) |
|---|---|
| npm package | `archsutra-ai@0.8.6` with provenance on the Release workflow |
| GitHub release | Tag `v0.8.6` with tarball, CycloneDX SBOMs, `SHA256SUMS`, `archsutra-ai.intoto.jsonl` |
| Tests | 151 tests on Ubuntu and Windows; macOS is not in CI |
| Coverage | Full `dist/` run on 2026-12-08: 93.69% lines, 87.58% branches, 92.50% functions. Not re-run for 0.8.3 |
| Rules | 101 catalog ids; `archsutra rules list \| show \| test` |
| Offline | `--offline` / `ARCHSUTRA_OFFLINE=1`; only `intel-sync` opens a socket |
| Scorecard | **7.5 / 10** (2026-12-29). Floor: [`docs/proof/scorecard-floor.json`](../proof/scorecard-floor.json), raise-only. The workflow fails if the overall score or any check drops. OpenSSF Best Practices: passing. Gold is not claimed and not being pursued. Not claimed as 8+ |
| Branch protection | Ruleset on `main`: PR required, required checks, no force-push, no delete |
| Dependabot | Open Dependabot PRs cleared when this release lands (setup-node + dev-deps with `qs` override) |
| Security contact | [SECURITY.md](../../SECURITY.md) — private GitHub advisories |
| Support | [SUPPORT.md](../../SUPPORT.md) — latest 0.x only |
| Governance | [GOVERNANCE.md](../../GOVERNANCE.md) — ladder, cadence, succession |
| Community | [good-first-issues](../community/good-first-issues.md), [add-a-rule](../community/add-a-rule-in-30-minutes.md), [CONTRIBUTORS.md](../../CONTRIBUTORS.md) |
| Funding | `.github/FUNDING.yml` → GitHub Sponsors (`shahvatsalofficial`). OpenCollective and grants not set up |
| Independent audit | Not done. Scope: [independent-audit-scope.md](../assurance/independent-audit-scope.md) |

## Network behaviour

See [CLI reference](06-cli-reference.md) for the per-command table. Every command except `intel-sync` opens no socket.

## Known limits

- Scorecard Code-Review depends on someone else approving pull requests. Required approving reviews stay off (one maintainer lock-out risk), so it can fall; the run then goes red.
- Funding programmes and an independent pen-test are not claimed.
- `bug-report` writes a local redacted bundle only; it never uploads.

## Report a problem

1. Security: GitHub private advisory (see SECURITY.md).
2. Bug / false positive: issue forms under `.github/ISSUE_TEMPLATE/`.
3. Local evidence: `archsutra bug-report --output ./archsutra-bug-report`, inspect the folder, then attach if you want.
