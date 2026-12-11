# Trust and assurance

<!-- summary: Every question a skeptical reader should ask, the evidence we have, and what is still open, with no rounding up. -->

An independent-style review of this project listed 15 gaps that stop people from trusting a young open-source tool. This page tracks each one. Status values: **Done** (evidence in the repository), **Partly** (some evidence, limits stated), **Pending** (cannot be done by the maintainer alone or needs a first run), **Not possible yet** (needs time or third parties).

| # | Gap | Status | Evidence and honest limits |
|---|---|---|---|
| 1 | Real-world accuracy | **Partly** | 52 public repositories, 98 labeled findings, three batches, precision with confidence intervals: [Real-world evaluation](14-real-world-evaluation.md). Single labeler, small samples, no recall on real code |
| 2 | Live proof in AI IDEs | **Pending** | Layouts checked against vendor docs on 2026-11-01; protocol and empty results log: [smoke tests](../compatibility/smoke-tests/README.md). Needs the owner or community with access to each IDE |
| 3 | Head-to-head comparison | **Pending** | Workflow and script ready ([`comparison.yml`](../../.github/workflows/comparison.yml), `scripts/compare.mjs`); first run needs the repository on GitHub with Actions. A plain-AI-prompt comparison is deliberately not offered (not reproducible) |
| 4 | CI confirmed on all platforms | **Partly** | Ubuntu and Windows pass (Node 20, 22, 24, plus Ubuntu on the newest Node). macOS is not in CI: GitHub cancelled those jobs before a runner started, and there is no Mac available to re-check. Dependabot is limited and grouped to stop queue floods |
| 5 | Signed releases, provenance, SBOM | **Partly** | From v0.2.0 the release workflow builds the tarball, two CycloneDX SBOMs, and `SHA256SUMS`, attests the tarball, and publishes npm with provenance when `NPM_PUBLISH` is true. Current release is `v0.4.0` (published 2026-12-10 with provenance; release run 48620424122). From v0.3.0 the release also uploads `archsutra-ai.intoto.jsonl`, the filename Scorecard counts. The 2026-12-07 run on `3bc7429` still scored Signed-Releases 0 because that file was not on the release assets yet. `v0.1.2` and `v0.1.3` were published from a laptop: no npm provenance, no `v0.1.3` tag, and `0.1.3` `gitHead` is `4a7ab27` (a commit whose `package.json` is still 0.1.2) |
| 6 | OpenSSF Scorecard | **Partly** | Public score **7.2 / 10** on 2026-12-07 for commit `8dd6a08` (Scorecard v5.7.0, measured 2026-12-07T19:02:03Z). Earlier public scores **6.3 / 10** on `3bc7429` and **5.7 / 10** on `06c87c4`. The 7.2 result is not 10. Maintained is 0 until 2027-01-28 because the repository was created 2026-10-30. Contributors is 0. Code-Review is 0. Fuzzing is 0 on this run. Pinned-Dependencies is 9. CII-Best-Practices is 5 (passing badge). Branch-Protection is 3. Ruleset `26719045` keeps 0 required approvals so the only admin can merge. `vatsalshah-ai` has write, not admin. Semgrep stays version-pinned: a hash file would add `mcp` 1.29.0, which has GHSA-qx49-fqc8-xw99. |
| 7 | Pinned install and pinned actions | **Done** | README and user guide show tag-pinned `npx` usage; every GitHub Action in all workflows is pinned to a commit SHA with a version comment, kept fresh by Dependabot |
| 8 | Performance data | **Done** | [Benchmarks](../proof/benchmarks.md) (synthetic, 200 to 20 000 files) and real-repository timings in `docs/proof/realworld/results*.json`. Found and fixed a gap: added a total-bytes budget and cache cap so memory is bounded |
| 9 | Test coverage | **Done** | 2026-12-08, all of `dist/` (20 files): 88.46% lines, 84.45% branches, 90.55% functions ([report](../proof/coverage.txt)). An older stored figure of 92.38% lines counted 10 files and left out `mcp.js` and `scaffold.js`. CI fails under 85% lines, 78% branches, or 85% functions |
| 10 | Third-party review | **Not possible yet** | No external review exists. Added: pinned CodeQL, Scorecard, DCO, `security.txt`, ReDoS and hostile-input tests, and an open invitation in [SECURITY.md](../../SECURITY.md). Counts as done only after someone independent reports |
| 11 | Accessibility audit | **Partly** | axe-core on 19 pages x 2 themes: 0 violations after fixing 3 found issues; 22 contrast checks pass ([accessibility](../proof/accessibility.md)). No screen-reader test; no formal conformance claim |
| 12 | Project maturity signals | **Not possible yet** | Added governance, support, templates, CODEOWNERS, [good-first-issue backlog](../community/good-first-issues.md), Discussions. Stars, users and track record take time and cannot be manufactured |
| 13 | Trademark clearance | **Pending** | Informal checks recorded, no formal search: [name clearance](../legal/trademark-and-name-clearance.md). Needs an attorney |
| 14 | Contribution policy | **Done** | DCO adopted ([DCO.md](../../DCO.md)) with a CI check that every PR commit is signed off |
| 15 | Lawyer review | **Pending** | Review-ready brief prepared: [legal review brief](../legal/legal-review-brief.md). Owner must engage counsel |

## What a reader can verify in five minutes

1. `git clone` and `npm ci && npm test` (116 tests).
2. `node scripts/realworld.mjs report holdout2` reproduces the headline accuracy table from the committed samples and labels.
3. Read ten labels in `docs/proof/realworld/labels-holdout2.json` and open the cited lines.
4. `npm ls --omit=dev` shows no runtime dependencies.
5. Check the Actions page for the matrix, CodeQL and (after first run) Scorecard.

## Claims we deliberately do not make

- No certification of security, compliance or accuracy.
- No claim that "no findings" means "no problems".
- No claim of support in any AI IDE beyond "files written in the documented layout".
- No Scorecard number, star count or user count.
- No comparison win against other scanners.

## What would change these statuses

| To reach | Needs |
|---|---|
| Gap 2 Done | A passing smoke-test row per host |
| Gap 3 Done | One run of the comparison workflow, results reviewed by a human |
| Gap 4 Done | A green run of the full matrix on the latest commit |
| Gap 5 Done | Push a version tag; verify the attestation with `gh attestation verify` |
| Gap 6 Done | Scorecard run completes; link the public result |
| Gap 10 Done | An independent security review or audit report |
| Gap 13 and 15 Done | An attorney's written clearance and document review |
