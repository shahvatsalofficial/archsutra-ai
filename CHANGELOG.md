# Changelog

All notable changes follow [Semantic Versioning](https://semver.org/).

## Unreleased

### What changed for you

- Fixed: `audit` now reports GitHub Actions workflow findings. Versions 0.8.7 to 0.8.9 did not, so a dangerous workflow could pass the gate. You may see new findings after upgrading.
- Guides and the README are easier to find and to read from search results and AI assistants.
- `llms.txt` and `llms-full.txt` give current facts and limits in plain text.
- HTML reports work with the keyboard: scrollable tables and code can be focused.
- A release is published only from a commit on `main` that passed the checks.
- Diagrams on the documentation site show without any third-party script, and one Architecture page covers every module.
- The comparison page shows where other tools are better, with a source and a date for each fact.
- Short question pages answer what people ask before they install. The FAQ, the README and the AI files use the same text.

### Repository

- FAQ answers come from one file. A check fails on a long answer, a missing date, hype wording, or a number that is not in a data file. (OSC-132)

- The comparison page is written from data files. A weekly job measures pinned tools and opens a pull request with the counts. (OSC-2016)
- The Benchmarks page is written from data files; fixture precision and recall floors block a pull request. Speed numbers were measured again on 0.8.9. (OSC-2015)
- Auto release can read a large merge commit without failing on the default `gh` output buffer. (OSC-2014)

- `npm run check:architecture` compares the module table with `src/` and checks every diagram is drawn. (OSC-2017)

- Repository About text, topics and release notes are kept as files and checked. (OSC-134)

- Documentation SEO: short unique titles and descriptions, sitemap with canonical addresses, 404 page, application and breadcrumb structured data, sample pages kept out of search, and `npm run check:seo` on every pull request. (OSC-133)

- AI-readable files from one facts file: `llms.txt` and `llms-full.txt` on Pages, a Markdown copy linked from every page, an install section in `AGENTS.md` and a report-only visibility check. (OSC-6)

- `Delivery rules` check: no macOS job, no human gate, `vatsalshah-ai` requested, no live check and at most 10 minutes per required job. (OSC-2020)

- Release is guarded: tag must match `package.json`, be on main and have passed CI and `ci-gate`. A version raise merged to a green main is tagged and published by `auto-release.yml`. `npm run release:prepare <version>` updates every pin. (OSC-2014)
- Auto release waits on a push to main until CI and `ci-gate` pass. The safety net starts the same workflow when a bot merge skipped the push. The workflow does not use `workflow_run`. (OSC-2014)

### Added
- Checks for the Docker image (build, run, scan for new fixable High findings), the installers on Windows and Linux, a second secret scanner, and the built docs (internal links, anchors, axe at 390 and 1440 px). Pages deploys only a commit that passed them.

### Fixed
- Accessibility of the docs site and HTML reports: contrast, keyboard access to scrollable tables and code, search and file input labels. Two broken anchors. The checked-in sample reports now give scrollable tables and diagrams a keyboard focus stop, so the docs axe check can pass.
- After-merge safety net: a scheduled sweep dispatches missing CI on `main`, and after a red bot commit stops auto-merge and opens a revert pull request. `npm run maintain` is the manual path. A release needs green CI on the tagged commit.

### Changed
- With a GitHub App, GitHub Actions patch and minor updates (pinned `uses:` lines only, commit matching its tag) and Docker base digest or patch updates can merge by themselves. Majors, release and auto-merge workflows and ruleset files never do.
- Dependabot groups hold patch and minor updates only. With a GitHub App, a behind update branch is refreshed and conflicts get a rebase request; being behind no longer adds `needs-human`, and a green pull request loses the label.
- Branch protection files: review comments no longer block merging, a CodeQL code scanning rule blocks errors and High or worse alerts, and Dependabot, secret scanning and private reporting settings are listed. `apply-ruleset` is a dry run unless `--apply` is given.
- The CI gate reads its script and list from the base branch. Removing a check needs a reason in `.github/rulesets/ci-gate-removals.json`; `check:gate-list` fails when the list and the workflow jobs differ.

### Fixed
- Required checks no longer block safe pull requests: the speed gate only reports, the SARIF schema and validator are pinned in the repository, and npm audit and OSV run on `main` and weekly (one issue per advisory). Dependency review still blocks what a pull request adds.

## 0.8.9 - 2026-12-30

### Fixed
- Go module edges come only from `import` statements and blocks, not from any quoted string with a `/`. Thanks @Shubham-Mohite7.

## 0.8.8 - 2026-12-30

### Fixed
- C# module edges now include `global using`, `using Alias = Namespace;` and `global::` names. Thanks @Shubham-Mohite7.

## 0.8.7 - 2026-12-30

### Security
- Fixed CodeQL findings: two slow path checks, a slow version-string regex, and two check-then-use file races in `import-rules`.
- Development only: `minimatch` raised to 11.0.25 (GHSA-p9q2-3w37-w9wr). The published package has no runtime dependencies.

### Repository
- Scorecard floor raised to 7.6.
- One required check (`ci-gate`), rulesets kept as code with a drift check, a stricter Dependabot policy with a `needs-human` label and weekly summary, immutable releases, SHA pinning required for actions.

## 0.8.6 - 2026-12-29

### Fixed
- Java and Kotlin module cycles are found through class-level imports such as `import com.x.beta.B;`. All-caps package segments stay part of the package. Thanks @jay23606.

### Repository
- Repository only: Dependabot npm patch and minor updates auto-merge after the required checks pass.

## 0.8.5 - 2026-12-29

### Changed
- `AS-IAC-001` reads Kubernetes `Service` and `Ingress` ports. Public 80 and 443 are allowed; on an Ingress only admin and database backend ports are flagged. Thanks @Shubham-Mohite7.
- `AS-CI-001` also reads a quoted `on` key and braced `refs/pull/...` checkouts. `AS-CI-005` and `AS-CI-006` accept uppercase commit SHAs. Thanks @Shubham-Mohite7.
- Module cycles are found through Rust `use crate::module::Item` imports. Thanks @jay23606.
- Development dependencies and pinned GitHub Actions updated. `fast-check` stays on 4 because 5 drops Node 20.

## 0.8.4 - 2026-12-18

### Changed
- Docs site FAQ is one list shell with chevron motion and height animation, not separate cards.
- Landing finding anatomy is responsive HTML (notes stack on narrow viewports). Guide SVG puts callouts under the card so labels no longer clip.
- Accordion and anatomy hover transitions respect `prefers-reduced-motion`. Mobile breakpoints tightened for hero, stats, and teaching figure.

### Limits
- The CLI behavior is the same as 0.8.3.
- The marketing page on shahvatsal.com was not updated.
- Homebrew, Scoop, and winget manifests name `0.8.4` and remain unsubmitted drafts. Installer hashes are still placeholders.

## 0.8.3 - 2026-12-18

### Added
- Docs site cookie consent banner. After Accept, the site loads Google Tag Manager (`GTM-K44GTC7B`) and Google Analytics 4 (`G-1H89J940PF`). Reject keeps those tags off. The CLI still collects nothing.

### Changed
- Privacy handbook and legal brief name the docs-site analytics and the consent gate.

### Limits
- The CLI behavior is the same as 0.8.2.
- Tags load only after Accept. Ads and ad personalization stay denied.
- The marketing page on shahvatsal.com was not updated.
- Homebrew, Scoop, and winget manifests name `0.8.3` and remain unsubmitted drafts. Installer hashes are still placeholders.

## 0.8.2 - 2026-12-17

### Changed
- The docs home says 101 audit rules. The compatibility roadmap marks shipped work through 0.8.2 and lists the gaps that are still open.
- Pages that had no HTML are on the docs site: ADR-0002, the architecture-risk note, the independent-audit scope, the add-a-rule guide, the 2026-11-07 layout check, the three evaluation summaries, the brand file list, and the sample overview.
- The brand kit favicon is `docs/brand/svg/favicon.svg`. A `data:` icon was counted as a broken link.
- Handbook pages that still said 116 or 117 tests now say 150. The 2026-12-08 coverage figures were not remeasured.

### Limits
- The CLI behavior is the same as 0.8.1.
- The synthetic benchmark was not re-run. Those rows stay the 0.8.1 measurement.
- The marketing page on shahvatsal.com was not updated.
- Homebrew, Scoop, and winget manifests name `0.8.2` and remain unsubmitted drafts. Installer hashes are still placeholders.

## 0.8.1 - 2026-12-15

### Fixed
- `AS-DK-005` checks the final Dockerfile stage. A `HEALTHCHECK` in an earlier stage no longer hides a missing `HEALTHCHECK` on the image that ships. The finding points at the final `FROM` line.

### Changed
- The handbook suppression section shows the `suppress.json` fields, expiry, and how `.archsutraignore` differs from a suppression.

### Limits
- The marketing page on shahvatsal.com was not updated in this release.
- Homebrew, Scoop, and winget manifests name `0.8.1` and remain unsubmitted drafts. Installer hashes are still placeholders.

## 0.8.0 - 2026-12-15

### Added
- `agent_tasks` in `findings.json` and `audit-report.md`. Each task has `goal`, `constraints`, `files`, and `validation`.
- Findings schema `1.2.0`. Older `1.0.0` and `1.1.0` files still validate without `agent_tasks`.
- Guide: `docs/guides/agent-tasks.md` (Claude Code, Cursor, GitHub Copilot). Example workflow: `examples/agent-tasks.yml`.
- Validation command is always `archsutra audit . --fail-on high`. Offline. No telemetry.

### Limits
- The marketing page on shahvatsal.com was not updated in this release.

## 0.7.0 - 2026-12-15

### Added
- `import-rules` copies plain forbidden-folder rules from dependency-cruiser, import-linter, and ArchUnit into `.archsutra/config.json`.
- Rules that are regular expressions, function calls, unknown contract types, or allow-lists are listed as not copied. The source files are not executed.
- Guide: `docs/guides/import-foreign-rules.md`. Example workflow: `examples/import-rules.yml`. CI runs the command on `fixtures/foreign-rules` with `--dry-run`.

## 0.6.0 - 2026-12-14

### Added
- Config file `.archsutra/config.json`: preset, module depth, boundaries, cycle budget, path aliases, and literal custom rules.
- Commands: `config`, `paths`, `readiness`, `comment`, `living`, `compliance`, `fix`, `hotspots`, `portfolio`, `arch-diff`, `trackers`, `plugin`, `serve`, `explain`, `demo`, `completions`, `skills-eval`, `study`, `lsp`.
- Import edges for PHP, Ruby, Swift, and Dart, plus TypeScript aliases from the config file.
- Rules `AS-AGT-001` through `AS-PLG-001` (101 catalog ids). Intra-file taint is `AS-TNT-001` and is not inter-procedural.
- Local Ed25519-signed plugin packs. No network registry.
- Loopback `serve` and loopback `explain --ollama`. `--offline` refuses the model call.
- Dockerfile, Node API (`dist/api.js`), and maintainer manifests for Homebrew, Scoop, and winget. Those manifests are not submitted upstream. No single executable.
- `--changed-since`, `--cache`, `--progress`, `--apply`. `NO_COLOR` selects plain text. Unknown commands suggest a near match. `--json` errors include `AS-E001`.
- Compliance table with a column for controls a static scan cannot show. Not a certification.
- Perf gate on the brownfield fixture (`docs/proof/perf-budget.json`).

### Changed
- Reliability is rated from CI and test files. Performance, scalability, data integrity, and cost stay `not assessed` unless a static hint is present. A hint is not a benchmark or a bill.
- Scorecard floor stays 7.2. It was not lowered.

## 0.5.0 - 2026-12-14

### Changed
- HTML reports never load the Mermaid CDN. Diagrams are inline SVG. CSP is `connect-src 'none'`. High-contrast toggle. Severity-by-category table. Up to 40 evidence rows per finding.
- README is a short pitch, 60-second start, role paths, comparison, and honest limits.
- Docs site: mobile tab bar, first-15-minutes, playbooks, comparison, troubleshooting, local findings playground (no upload).

### Added
- `--plain` and `--lang en|hi|gu|es|de|ja`. Unknown language is `AS-E002`.

## Unreleased

- Documentation SEO: short unique titles and descriptions, sitemap with canonical addresses, 404 page, application and breadcrumb structured data, sample pages kept out of search, and `npm run check:seo` on every pull request. (OSC-133)

- AI-readable files from one facts file: `llms.txt` and `llms-full.txt` on Pages, a Markdown copy linked from every page, an install section in `AGENTS.md` and a report-only visibility check. (OSC-6)

- `Delivery rules` check: no macOS job, no human gate, `vatsalshah-ai` requested, no live check and at most 10 minutes per required job. (OSC-2020)

- Release is guarded: tag must match `package.json`, be on main and have passed CI and `ci-gate`. A version raise merged to a green main is tagged and published by `auto-release.yml`. `npm run release:prepare <version>` updates every pin. (OSC-2014)

### CI
- OpenSSF Scorecard job writes JSON and fails when the overall score or any check drops below [`docs/proof/scorecard-floor.json`](docs/proof/scorecard-floor.json) (floor 7.2 on `7910068`). A higher result prints a notice to raise the floor. Not a product release.

## 0.4.2 - 2026-12-13

### Changed
- Dev dependencies: `@stryker-mutator/core` 10.1.1, `fast-check` 4.11.0. Override `qs` to `^6.17.2` so OSV stays clean (stryker 10 otherwise pulled vulnerable `qs@6.15.1`).
- Pin `actions/setup-node` to `8fccf151…` (v7.2.0) across workflows; workflow pin test updated.
- Install / reusable workflow / docs / `llms.txt` pins move to `0.4.2`.

### Added
- Community: `docs/community/add-a-rule-in-30-minutes.md`, `CONTRIBUTORS.md`, Discussion announcement template, monthly release cadence note.
- Sustainability: succession / funding section in `GOVERNANCE.md` (Sponsors live; OpenCollective and grants still unset).
- Assurance: `docs/assurance/independent-audit-scope.md` linked from `SECURITY.md` and the trust centre. Independent audit itself is still not done.

## 0.4.1 - 2026-12-12

### Added
- `bug-report` writes a local redacted bundle (`bug-report.json` + README) under `--output`. Absolute paths and secret-shaped tokens are stripped. Nothing is uploaded.
- Trust centre page [`docs/handbook/17-trust-centre.md`](docs/handbook/17-trust-centre.md). GitHub Sponsors button via `.github/FUNDING.yml`.
- Rule catalog metadata: optional ASVS, maturity, since-version, good/bad examples, false-positive notes. `rules show` uses `ALL_CLASSIFICATION` so pack rules (DB/CI/cloud) print CWE/OWASP. Contributor ladder written in `GOVERNANCE.md`.

### Fixed
- Corrupt findings/baseline JSON exits with a usage error instead of an uncaught parse crash.

## 0.4.0 - 2026-12-10

### Added
- Intel core ([ADR-0002](docs/decisions/ADR-0002-signed-offline-intel-bundles.md)). `intel-sync` builds a bundle from OSV, CISA KEV, FIRST EPSS and endoflife.date for your own lockfiles and stack. It is the only command that opens a socket, prints every URL first, and `--offline` refuses it. `--sign` writes a DSSE envelope. `intel-verify` and `intel-status` check signature, SHA-256, age, expiry and replay. `audit --intel`, `inventory --intel` read the file offline. A bad bundle yields one info finding (`AS-INT-003`), never a clean result.
- Dependency matching for npm (package-lock, yarn, pnpm), PyPI (requirements, Pipfile.lock, poetry/uv), Go, Cargo, RubyGems, Composer, NuGet, Maven and GitHub Actions `uses:`. Findings `AS-INT-001` (known vulnerable, KEV and EPSS aware), `AS-INT-002` (known malicious), `AS-INT-004` (could not be matched), `AS-SUP-004` (no integrity or non-registry source), `AS-SUP-005` (install scripts), `AS-SUP-006` (near-miss of a popular name).
- `sbom` (CycloneDX 1.6, SPDX 2.3), `licenses` (class and policy verdicts, exit 1 on deny), `notice`, and `inventory` (runtimes, databases, base images, frameworks, end-of-life status, ICS calendar). `AS-EOL-001` reports a pinned version past end-of-life, and only from a bundle.
- CI/CD and container pack: 26 rules (16 `AS-CI-*`, 6 `AS-DK-*`, 4 `AS-DC-*`) for workflows, Dockerfiles and compose files. `scripts/measure-cicd.mjs` prints fire counts on real files so false positives can be read, not guessed.
- Database pack (`AS-DB-001`..`008`) and cloud pack (`AS-CLD-001`..`008`) for SQL, connection strings and cloud configuration. Secrets v2 (`AS-SEC-018`) checks 15 provider token formats offline, redacts every match, scans `.ipynb` files, and reads `.archsutra/secret-allowlist.json`. Each allowlist entry must carry a reason.
- `publish-check` lists publishable files that hold secrets or sensitive file names and prints a revoke guide per provider. `brief` lists new and resolved findings since the last run and appends `.archsutra/history.jsonl`. `vex` writes OpenVEX 0.2.0 statements from intel matches. `ask` answers from local findings, packages and stack without a network call.
- The rule catalog lists all 86 rules.
- Stryker mutation testing on the tested ranges of `dist/redact.js` and `dist/heuristics.js` with a break threshold of 70% (local run scored 95.83%). Quality job `Mutation score floor` enforces it. Property tests cover redaction, `safeJoin`, and `compileGlob`. Golden snapshots cover findings JSON, SARIF, Markdown, and HTML. A 100-repo canary list lives in `docs/proof/canary/repos.txt`. `npm run canary` checks the list and proves a deliberately broken `AS-SEC-004` fails the finding-delta gate. macOS stays out of CI.
- `--offline` and `ARCHSUTRA_OFFLINE=1` refuse a later socket, DNS lookup, HTTP request, or `fetch`. The Quality job `Air-gapped audit` runs `audit --offline` inside a network namespace. The handbook lists every command as opening no socket. An air-gapped install is the packed tarball with `npm install --offline`.
- `audit --sign` and `export --sign` sign a statement: tool version, rule-set SHA-256, intel bundle `not-shipped` and its SHA-256, repo commit when git answers, time, and the SHA-256 of each report file. `verify-report` prints those fingerprints. `sign <file>` still signs the raw file bytes. This is not a Sigstore attestation.
- Report writes use a temp file in the same directory, then rename, under an exclusive lock. A foreign file still stops the run before any write. A corrupt `architecture-register.json` still fails closed.
- `--offline` writes HTML that does not load Mermaid from `cdn.jsdelivr.net`. The diagram source stays in the page. The default stays networked.
- `rules list`, `rules show <id>`, and `rules test`. `rules test` checks every shipped id against `docs/handbook/12-rule-catalog.md` in both directions and fails on any gap.
- `sign <file> --key <private.pem>` and `verify-report <file.dsse.json> --key <public.pem>` write and check a local Ed25519 DSSE envelope. `audit --output <dir> --sign <private.pem>` and `export --sign <private.pem>` sign `findings.json`. This is not a Sigstore or release attestation. A missing or non-Ed25519 key exits 2.
- Biome checks `src/` for `noExplicitAny` in the quality workflow (`npm run lint`).
- `npm run repeat-build` compiles twice and requires the `dist/` bytes to match. Two local runs of `tsc` on 2026-12-08 produced the same hash.

### Changed
- Coverage quoted in the README and handbook is the full `dist/` run from 2026-12-10: 93.69% lines, 87.58% branches, 92.50% functions, 116 tests passing. The handbook facts table says 86 rules and 116 tests.
- Install examples pin `archsutra-ai@0.4.0`.
- The quoted public Scorecard is **7.2 / 10** on commit `8dd6a08` (2026-12-07T19:02:03Z). Maintained, Contributors, Code-Review, and Fuzzing are 0.

### Fixed
- UTF-8 BOM no longer shifts line 1. UTF-16 text is scanned with a BOM and without one when the bytes are UTF-16. A NUL that is not UTF-16 stays binary. Walk paths stay forward-slash, including a path longer than 260 characters when the operating system allows the file. On a case-insensitive disk, `Readme.md` and `README.md` are one file. A line longer than 2000 characters skips the line-rule regular expressions so a backtracking pattern cannot hang. Secret checks on that line still run. Every shipped line, secret, credential, SQL, and shell pattern is tested against a 1 MB line. Report excerpts strip terminal control sequences. HTML text was already escaped.
- The weekly audit no longer uses `npx`. On Linux, npm selected the bin name `archsutra` and exited 127 (issue 26, run 47888977154). The reusable workflow packs `archsutra-ai@<version>` and runs `dist/cli.js` with `node`.

## 0.3.0 - 2026-12-07

### Added
- `fast-check` property test. OpenSSF Scorecard counts that library as fuzzing. `scripts/fuzz.mjs` still runs in CI.
- The release workflow writes `archsutra-ai.intoto.jsonl` from the signed GitHub attestation and uploads it. Scorecard looks for that filename.
- Semgrep in the comparison workflow stays at `semgrep==1.183.0`. A hash-pinned requirements file was not committed: it pulls `mcp` 1.29.0, and dependency review fails that package for GHSA-qx49-fqc8-xw99.

### Changed
- Install examples pin `archsutra-ai@0.3.0`.
- `fixtures/brownfield-monolith` base image is digest-pinned. AS-SUP-003 stays covered by the unit test that builds a temp Dockerfile. The fixture's expected set is 11 rules.
- The packed-install job records the tarball's sha512 integrity and runs `npm ci`.
- Public Scorecard for commit `3bc7429` on 2026-12-07 is 6.3. Maintained, Contributors, and Code-Review are 0. This version does not turn on required approving reviews, and it does not claim a score of 10.

## 0.2.4 - 2026-12-07

### Added
- Approved logo and brand kit from the owner's Drive folder, committed under `docs/brand/`. README, the docs site header, favicon, web manifest, and social card use those files. The brand page is [Brand](docs/brand/overview.md).
- Reusable workflow `.github/workflows/archsutra-reusable.yml`. A Monday workflow opens or updates one issue when the audit fails. Copy [examples/weekly-audit.yml](examples/weekly-audit.yml).

### Changed
- Docs site accent is Arch Indigo `#4338CA` on light and Lilac `#A5B4FC` on dark, from the brand kit.
- Install examples pin `archsutra-ai@0.2.4`.

## 0.2.3 - 2026-12-04

### Fixed
- A link in a rendered Markdown report that contained text such as `&lt;` was unescaped twice.

### CI
- Cleared the open CodeQL alerts. CodeQL no longer analyses the deliberately vulnerable `fixtures/`.

## 0.2.2 - 2026-12-03

Two fixes found by the new fuzzing and history checks, and more CI checks.

### Fixed
- A glob with many stars (in `.archsutraignore`, `--exclude` or a suppression) could keep a scan busy for minutes.
- `--history` reported a line that only names a private-key header.

### CI
- New Security workflow (dependency review, npm audit and signatures, OSV, actionlint, zizmor, secret scan of full history) and Quality workflow (coverage gate, packed-package install, fuzzing). CodeQL also analyses workflows with the security-and-quality queries.

## 0.2.1 - 2026-12-01

Documentation only. The CLI behavior is the same as 0.2.0.

### Documentation
- README said 36 tests. The suite is 52 passed, 0 failed (2026-12-01, Node v24.15.0, Windows 11). The proof file already had 52. The badge and the evidence table did not.
- README roadmap marked the Go, Java, Kotlin, C#, and Rust import graph, and the suppression and baseline gate, as not done. Both shipped before 0.2.0.
- Handbook known-gaps heading still said v0.1.3. Suppression and MCP text now match 0.2.0.
- `llms.txt` still said version 0.1.4.
- Install examples pin `archsutra-ai@0.2.1`.

## 0.2.0 - 2026-12-01

Trust fixes from a deep review, a gate that fails only on new problems, wider secret and code rules, and a working MCP server.

### Upgrading from 0.1.5
- The overview report is now `overview.md`. Update links that point at the generated `README.md`.
- Report commands stop (exit 2) instead of overwriting a file they did not create. Unknown options and missing paths also exit 2, so check CI scripts.
- A first `drift` against a 0.1.5 baseline shows previously hidden locations as added. Create a new baseline with `archsutra baseline create`.
- New rules and secret formats can raise new findings. Their precision has not been measured on real repositories.

### Added
- `baseline create|update`, `audit --fail-on-new`, `exitReason` in JSON, `suppressions` command; suppressions accept a fingerprint or a glob and record an owner.
- More than 60 provider secret formats, credential files, `--history`.
- Rules AS-SEC-009 to AS-SEC-017; multi-line SQL; CWE and OWASP class on findings.
- `--include`, `--exclude`, `.archsutraignore`, `--respect-gitignore`, `--no-score`; scorecard shows rule count and confidence.
- Skipped paths and per-folder coverage in reports; declared workspaces define modules.
- SARIF: `%SRCROOT%`, CWE taxonomy, suppressions. CI validates SARIF and uploads it to code scanning.
- `scripts/docs-lint.mjs` runs in CI; MCP server guide.
- Rules AS-SEC-007 (unsafe deserialization) and AS-SEC-008 (weak hash). `--strict` (exit 6), `--max-files`, `--max-bytes`, `--time-budget`, `mcp --root`.

### Changed
- Findings schema is 1.1.0; 1.0.0 files are still read.
- A scan that hits a limit now samples every folder instead of stopping alphabetically. `bin`, `build`, `out`, `obj`, `target` are scanned unless they are proven output.
- The overview report is `overview.md`, not `README.md`. `--output` always needs a value.
- Scorecard says `no findings` instead of `strong`; three or more low findings give `adequate`. AS-AI-001 is `info`.
- `#NNN` in a finding ID counts within its rule. Compared with a 0.1.5 baseline, previously hidden locations show up as added once.
- Not yet re-measured: precision on the 52-repository corpus with the new rules.

### Fixed
- Report commands overwrote existing files such as your `README.md`. They now stop (exit 2) unless the file was generated by ArchSutra; `--force` backs it up first.
- `mcp` answered only after stdin closed and used the wrong framing. It is now a streaming newline-delimited JSON-RPC server limited to `--root`.
- A missing path or a mistyped option exited 0. Both now exit 2.
- Secrets in comments, tests, docs, or on lines containing "example" were skipped. More providers, connection strings and PGP or encrypted key blocks are detected.
- `model.eval()` was reported as code execution. f-string SQL was missed.
- Only 10 locations per rule were kept. All are in JSON and SARIF now; `drift` compares one location at a time; a path suppression hides only that path.
- SARIF now has the tool version, fingerprints, `security-severity`, rule help, and keeps repository-level findings.
- The checked-in sample report was regenerated from the wrong folder and showed no findings. Restored.

### Documentation
- New "Start here" section on the docs site and in the repository: Get started in 5 minutes, seven real-world scenarios (legacy monolith, CI gate with baseline, architecture choice, AI agent threat model, board report, leaked key, strangler migration), How it works in pictures (seven diagrams), Reading and triaging a report, CI recipes, Cheat sheet, Evidence at a glance. Command output in the guides is real; anything illustrative is labeled.
- Charts (`docs/assets/charts/*.svg`) are generated from the proof data by `scripts/build-charts.mjs`: precision by batch and by rule, sample findings by severity, scan time, coverage, pipeline, finding anatomy.
- Site: redesigned landing page, search, callouts, figures, a hosted copy of the real sample report (`/sample-report/`).

### Documentation corrections
- Docs now match the registry and CI. `archsutra-ai` is on npm (`0.1.2`, `0.1.3`). Homepage stats are 31 tests and Ubuntu plus Windows. OpenSSF Scorecard **5.7 / 10** (2026-11-06) is quoted with the failing checks. Install examples pin `archsutra-ai@0.1.3` because the `v0.1.2` tag has no `archsutra-ai` bin.
- Recorded the release split: no `v0.1.3` git tag, npm `0.1.3` `gitHead` is `4a7ab27`, no npm provenance. Next publish has to be `0.1.4` or later, from Actions.

## 0.1.5 - 2026-11-16

First release that is tagged and published by the release workflow, so the GitHub release, the SBOM and checksums, the build attestation and the npm tarball come from one run of the same commit.

### Changed
- The npm publish step in the release workflow runs only when the repository variable `NPM_PUBLISH` is `true`. The `v0.1.5` run showed the GitHub release as failed because npm answered 404 (no trusted publisher yet) even though the release assets and attestation were created.
- Version only. The code is the same as `0.1.4`, which was published to npm by hand from commit `2a27f6f` with no git tag and no npm provenance. `0.1.4` cannot be replaced, so the next version carries the provenance.
- Pinned CodeQL actions to v4.39.3.

## 0.1.4 - 2026-11-07

### Added
- `.archsutra/suppress.json` hides a finding when `rule`, `path`, and `reason` match. A row without a reason is ignored. A row whose `expires` date is past is ignored.
- Import edges for Go, Java, Kotlin, C#, and Rust by matching an import suffix to a module directory.
- `drift` and `compare` diff two `findings.json` files, or a project against `--baseline`. `--fail-on` applies to added findings. `compare` does not run Semgrep.
- `review`, `design`, `threat-model`, `modernize`, and `cost` write an evidence starter. Sections the scanner cannot decide stay `unknown`. Exit code 3 is unused.
- `archsutra mcp` speaks MCP on stdio. Tools: `archsutra_audit`, `archsutra_map`, `archsutra_drift`.

### Changed
- Release workflow publishes `npm publish --provenance --access public` after the GitHub release. This needs an npm trusted publisher for `release.yml`. `0.1.3` is not republished.

## 0.1.3 - 2026-11-06

### Fixed
- `npx archsutra-ai` on Windows. The package name and the command name differed, so Windows tried to run `archsutra` and failed with "is not recognized". The package now also installs a command named `archsutra-ai`.

### Removed
- macOS GitHub Actions workflow. GitHub cancelled those jobs before a runner started (no steps ran), which left a failed check. CI is Ubuntu and Windows only.

## 0.1.2 - 2026-11-06

Reports a person can open, and a CI split so a missing macOS runner does not fail the main workflow.

### Added
- `archsutra audit --output <dir>` writes the full report set. Every human report is both Markdown and HTML: `audit-report.md` / `audit-report.html`, `current-state.md` / `current-state.html`, `index.html` / `README.md`, plus JSON and SARIF.
- `archsutra map --output <dir>` writes `current-state.md` and `current-state.html`.
- `archsutra html <file.md>` renders a narrative Markdown report (design, threat model, modernization, verification) to a self-contained HTML page. Repository text is escaped. `javascript:` and `data:` links are not turned into links.
- Skills and agents tell the assistant to save that pair of files instead of leaving the report only in chat.

### Changed
- macOS was taken out of the main CI matrix after GitHub cancelled those jobs before a runner started.

## 0.1.1 - 2026-11-01

Trust, accuracy and supply-chain release.

### Changed (behavior)
- Audit precision fixes driven by a hand-labeled evaluation on 52 public repositories (baseline precision 50%; 69% and 95% on repositories not used for tuning). Rules now ignore comments and docstrings, vendored and minified files, data tables, dummy credentials, test-named files, development-tooling Dockerfiles, data-file imports and the root pseudo-module in cycles, and public 80/443 listeners. Shell `exec` is reported under dynamic execution, not SQL. JWT `verify=False` is no longer reported as TLS.
- Scans are now also bounded by total bytes (120 MiB) and the text cache is capped.
- Gemini CLI adapter promoted to `adapter` (path confirmed in vendor docs); Cursor adapter now also writes `.cursor/agents`.

### Changed (tooling)
- Upgraded to the latest toolchain: TypeScript 7.0.2 (`tsconfig` now sets `types: ["node"]`), `@types/node` 26, Mermaid 12.3.0 (pinned CDN version for diagrams in the docs site and HTML reports). All 30 tests pass on Node 24 and 26.
- **Agents brought up to the plugin agent standard**: every agent now has a "Use this agent when ..." description with typical triggers and exclusions, `model`, `color`, read-only `tools`, a second-person prompt, and Process and Edge cases sections. `archsutra verify` validates all of this (`validateAgent`), and the Claude adapter writes `name`, `description`, `tools`, `model`, `color`.

### Added
- **HTML reports.** `export` now writes every report as both Markdown and a self-contained HTML page (`index.html`, `audit-report.html`, `current-state.html`) with severity cards, a severity filter, collapsible findings, light/dark themes, print styles and a Content-Security-Policy; `audit` and `map` accept `--format html`. All repository-derived text is escaped (tested).
- Real-world evaluation harness, labels, summaries and a labeled-recall check (`scripts/realworld.mjs`, `scripts/labeled-recall.mjs`, `docs/proof/realworld/`).
- Benchmarks, coverage report, contrast checks, axe-core accessibility audit, ReDoS and hostile-input tests (30 tests).
- Workflows: release (tarball, CycloneDX SBOMs, checksums, provenance attestation), OpenSSF Scorecard, manual tool comparison; all actions pinned to SHAs; DCO check; coverage job.
- Governance, support, DCO, CODEOWNERS, issue templates, `security.txt`, good-first-issue backlog.
- Handbook chapters 13 to 16, name-clearance record, legal review brief, live smoke-test protocol.

## 0.1.0 - 2026-10-31

Initial release by Vatsal Shah.

- 5 portable skills: architecture-audit, architecture-design, architecture-modernization, threat-modeling, architecture-verification.
- 12 agent role contracts led by ArchSutra Prime.
- Deterministic CLI: `init`, `doctor`, `map`, `audit`, `verify`, `export`, `install`, `uninstall`, `hosts`.
- Audit rules for secrets, private keys, env files, injection sinks, TLS, IaC, containers, lockfiles, cycles, layering, CI, tests, docs, LLM-to-exec co-location.
- Outputs: Markdown, Mermaid, JSON (schema v1.0.0), SARIF 2.1.0.
- Host adapters: Claude Code, Cursor, Codex, Copilot (adapter level), Gemini CLI (experimental). Not yet smoke-tested in live hosts.

### Added after initial release (still 0.1.0)

- Labeled fixtures (`fixtures/`), evaluation script and test; real sample outputs in `examples/`; captured proof in `docs/proof/`.
- Handbook (12 documents) with generated HTML documentation site, sitemap, structured data.
- Legal and trust files: NOTICE, THIRD_PARTY_NOTICES, CITATION.cff, CodeQL, Dependabot, Pages workflow.
- Expanded README with proof, legal, FAQ and sample output.
