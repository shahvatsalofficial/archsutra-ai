# Compatibility and roadmap

<!-- summary: Per-host support levels, what is verified, and the milestone plan with acceptance tests. -->

## 1. Support levels

| Level | Meaning |
|---|---|
| native | Host loads ArchSutra directly; verified in a live session |
| adapter | Files are written to the vendor-documented layout; **not yet smoke-tested live** |
| manual | Copy/paste fallback |
| experimental | Layout unconfirmed for the current host release |
| unsupported | Not supported |

## 2. Host matrix (0.8.9)

| Host | Level | Skills path | Agents path | Verified | Not verified |
|---|---|---|---|---|---|
| Claude Code | adapter | `.claude/skills/<name>/SKILL.md` | `.claude/agents/<name>.md` | file generation; idempotent install; frontmatter | live discovery |
| Cursor | adapter | `.cursor/skills/<name>/SKILL.md` | `.cursor/agents/<name>.md` | file generation; frontmatter keys | live discovery |
| OpenAI Codex | adapter | `.agents/skills/<name>/SKILL.md` + `AGENTS.md` block | none | file generation | live discovery |
| GitHub Copilot | adapter | `.github/skills/<name>/SKILL.md` | `.github/agents/<name>.agent.md` | file generation; only `description`, `tools` | live behavior |
| Gemini CLI | adapter | `.gemini/skills/<name>/SKILL.md` | none | file generation; path confirmed in vendor docs (2026-11-01) | live discovery; the docs announce Antigravity CLI as successor |

All five layouts were checked against the vendors' current documentation on 2026-11-01 (see [smoke tests](../compatibility/smoke-tests/README.md)). Cursor, Copilot and Gemini also read `.agents/skills`, and Cursor and Copilot read `.claude/skills`: install **one** host per project to avoid duplicates. Layouts change; confirm against current docs.

## 3. Operating systems and runtimes

| Platform | Status |
|---|---|
| Ubuntu (latest), Node 20, 22, 24, and the newest Node | CI passes |
| Windows (latest), Node 20, 22, and 24 | CI passes |
| macOS | not in CI. GitHub cancelled macOS jobs before a runner started (no steps ran). No Mac is available to re-check. v0.1.0 did pass on Node 20 and 22 before those cancellations |

## 4. Language support in analysis

| Language | Detected | Import graph | Notes |
|---|---|---|---|
| TypeScript, JavaScript | yes | yes (relative imports and config aliases) | dynamic imports may be missed |
| Python | yes | yes (absolute imports matching a module) | relative imports not graphed |
| Java, Kotlin, C#, Go, Rust | yes | yes (import path suffix matched to a module directory) | stdlib imports that do not match a module are ignored; DI is not graphed |
| PHP, Ruby, Swift, Dart | yes | yes (require, require_relative, or import) | dynamic require and DI are not graphed |

Line-based security rules apply to all recognised source extensions where noted in the [rule catalog](12-rule-catalog.md).

## 5. Roadmap

| Milestone | Scope | Acceptance test |
|---|---|---|
| v0.1 (done) | Skills, agents, CLI, adapters, CI, docs | `npm test` green; fixtures match expected rules. The written acceptance said 3 OS. macOS left CI in 0.1.3 after GitHub cancelled those jobs before a runner started |
| v0.1.1 (released) | Real-world evaluation and precision fixes, pinned actions, release/SBOM/attestation workflow, Scorecard, DCO, accessibility audit, coverage, benchmarks, governance | See [Trust and assurance](13-trust-and-assurance.md) |
| v0.1.2 (released, git tag) | Dual-file reports (Markdown and HTML) for the audit set and for narrative skill output | `audit --output` writes both formats; `html <file.md>` renders narrative pages. GitHub release has SBOM, checksums, and 2 attestations. Bin name is only `archsutra` |
| v0.1.3 (on npm and on `main`, no git tag) | Second bin `archsutra-ai` so Windows `npx` runs; macOS workflow removed; creator URL `https://shahvatsal.com` | npm `bin` lists both commands. npm `gitHead` is `4a7ab27`, not the docs commit. No Actions provenance |
| 0.1.4 (done) | Suppression file, Go/Java/Kotlin/C#/Rust import suffixes, drift, compare, evidence starters, MCP stdio | Tests cover each. npm `0.1.4` was published by hand from commit `2a27f6f` and has no provenance |
| 0.2.0 (done) | Safe report output, strict arguments, working MCP server, baseline gate, wider secret and code rules, SARIF, docs lint | Tests cover each. Real-repository precision for rules added here was not measured again |
| 0.2.1–0.2.4 (done) | Docs corrections, brand kit, reusable weekly workflow | Brand files live under `docs/brand` |
| 0.3.0 (done) | Release uploads `archsutra-ai.intoto.jsonl`. `fast-check` is what Scorecard counts as fuzzing | The release workflow writes that filename |
| 0.4.0–0.4.2 (done) | Offline intel, SBOM, licenses, inventory, CI/CD and container rules, database and cloud packs, `publish-check`, `brief`, `vex`, `ask`, trust centre | `rules test` matches the catalog. The independent audit is not done |
| 0.5.0 (done) | HTML reports use inline SVG. No Mermaid CDN. `--plain` and `--lang` | CSP is `connect-src 'none'` |
| 0.6.0 (done) | 101 catalog rules, config and fitness checks, PHP/Ruby/Swift/Dart import edges, loopback `explain --ollama` and `serve` | `docs-lint` checks the rule count. Homebrew, Scoop, and winget manifests are drafts and are not submitted |
| 0.7.0 (done) | `import-rules` copies plain folder rules and does not execute foreign configs | CI runs `--dry-run` on `fixtures/foreign-rules` |
| 0.8.0 (done) | `agent_tasks` in the findings JSON and Markdown report. Schema 1.2.0 | Older `1.0.0` and `1.1.0` files still validate |
| 0.8.1 (done) | `AS-DK-005` checks the final Dockerfile stage | A multi-stage fixture covers it. `HEALTHCHECK NONE` stays quiet |
| 0.8.2 (done) | Docs home says 101 audit rules. This roadmap matches the changelog through 0.8.2. Pages that had no HTML are on the docs site | `node scripts/docs-lint.mjs` exits 0 |
| 0.8.3 (done) | Docs-site cookie consent. After Accept, Google Tag Manager and Google Analytics 4 load. Reject keeps them off | `node --test test/site-consent.test.mjs` |
| 0.8.4 (done) | Docs FAQ shell, responsive finding anatomy, accordion and hover motion, mobile-first polish | Spot-check home FAQ and finding anatomy at 360px; `node --test test/site-consent.test.mjs` |
| 0.8.5 (done) | Port-aware Kubernetes exposure check, quoted `on` and braced refs in `AS-CI-001`, uppercase SHAs, Rust `use crate::` cycles | `npm test` |
| 0.8.6 (done) | Java and Kotlin package cycles from class-level imports | `npm test` |
| 0.8.7 (done) | CodeQL fixes: slow path checks and two file races | `npm test` |
| 0.8.8 (done) | C# global and aliased using directives in the import graph | `npm test` |
| 0.8.9 (done) | Go edges only from import statements and blocks | `npm test` |

### Next

| Item | What is still open |
|---|---|
| Live IDE smoke tests per host | One issue-linked report per host (issues 40, 41, 43, 44, 45). The level stays `adapter` until that report exists |
| macOS in CI | Not added. No Mac is available. Do not add `macos-latest` to required jobs |
| 100+ findings, two labelers, a recall estimate | The published set is 98 findings by one labeler. Recall is not measured |
| Homebrew, Scoop, and winget submission | Drafts only. Installer hashes are placeholders |
| Independent audit | Scope only. No hired report |
| v1.0 | A stable CLI and schema contract. npm provenance already ships on tagged releases since 0.2.0. That existing provenance is not v1.0 |

Principles for all future work: default stays keyless and offline; every new capability ships with tests and a documented limitation; no support claim without a verification record.

## 6. Known gaps (0.8.9)

Still open:

- No live model session inside Claude Code, Cursor, Codex, Copilot, or Gemini CLI. `install` writes the five layouts and tests check the files. That is not proof the host loaded the skill. Screen-reader pass is not done (issue 42).
- The labeled set is 98 findings, one labeler. Recall is not measured. `comparison.yml` against Semgrep has not been run.
- macOS is not in CI.
- Homebrew, Scoop, and winget manifests are unsubmitted drafts. Hashes are placeholders. No single executable. No pushed container image.
- Independent audit is not done. The scope page is [independent-audit-scope.md](../assurance/independent-audit-scope.md).
- The marketing page on shahvatsal.com was not updated for 0.6.0 through 0.8.9.
- `HEALTHCHECK NONE` still satisfies `AS-DK-005`. The rule checks the final stage, and `NONE` counts as a check.
- Scorecard floor is 7.2. The last quoted public score is **7.2 / 10** on `7910068` (2026-12-13). This docs release did not remeasure it. Gold is not claimed. Required approving reviews stay off so one maintainer is not locked out. Code-Review stays 0 for that reason.
- v1.0 is not released. npm provenance on tagged releases has shipped since 0.2.0.
- Formal trademark search and lawyer review are not done. `NOTICE` states the Apache-2.0 license and that the name ArchSutra is not a registered trademark.
- `design`, `review`, `threat-model`, `modernize`, and `cost` write starters. Undecided sections stay `unknown`.
- No function-level analysis. Path aliases, dynamic import, and dependency injection can be missed.
- Coverage numbers quoted as 93.69% lines, 87.58% branches, and 92.50% functions are the 2026-12-08 `dist/` run. They were not re-run for 0.8.9. CI still fails under 85% lines, 78% branches, or 85% functions.
- Docs-site analytics load only after Accept. Reject keeps Google tags off. The CLI still collects nothing.

Closed since the old 0.2.0 gap list, so this page does not keep them open: the suppression file, the baseline gate, import edges for Go, Java, Kotlin, C#, Rust, PHP, Ruby, Swift, and Dart, MCP on stdio, SARIF, docs lint, the coverage floor, inline SVG with no Mermaid CDN, loopback `explain` and `serve`, 101 catalog rules, `import-rules`, `agent_tasks`, and the final-stage `HEALTHCHECK` check.
