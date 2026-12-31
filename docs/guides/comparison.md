# Comparison

<!-- summary: ArchSutra next to other tools: what each one found on the same code, where the other tool is better, and a source for every fact. -->

Each tool below was read on its own page. The date is the day the fact was read. Counts come from `docs/proof/comparison/results.json`. Run time is reported and never blocks a change.

## Where others are better

- **Semgrep.** Semgrep ships a large registry of security and bug rules and lets you write custom rules in its own pattern syntax. ArchSutra has a fixed rule catalog and no rule language.
- **gitleaks.** gitleaks scans the whole git history for secrets, including values that were deleted later. ArchSutra scans the files on disk.
- **Trivy.** Trivy matches dependencies and container images against vulnerability databases and scans many infrastructure formats. ArchSutra has no vulnerability database; its advisory feed is optional and explicit.
- **CodeQL.** CodeQL follows data flow across functions with a query language. ArchSutra uses file and line heuristics and has no query language.
- **dependency-cruiser.** dependency-cruiser enforces import rules you write yourself, down to single modules, and draws the graph in several formats. ArchSutra checks built-in cycle and layer rules and does not take per-module rules.
- **archfit.** archfit scores each dependency against a declared module surface and records owner decisions. ArchSutra has no owner-decision record.
- **drift-analyzer.** drift-analyzer tracks pattern fragmentation and duplicate drift across commits. ArchSutra looks at the files as they are now.
- **archy.** archy keeps a trended health score and ranks refactor targets by complexity and churn. ArchSutra reports findings and does not rank files by churn.
- **MorphArch.** MorphArch walks git history and shows how the dependency graph changed over time. ArchSutra reads one snapshot.

## Measured overlap

Measured on 2026-12-31 with ArchSutra 0.8.9. A finding matches when both tools name the same file and the lines are within 2. A unique finding is unreviewed, so it is not evidence that one tool is right. Trivy counts are secret and misconfiguration findings. Vulnerability matching needs a downloaded database and is NOT_MEASURED. dependency-cruiser counts circular-dependency hits. An import that ends in .js and points at a .ts file may not resolve, so a cycle can be missed.

| Target | Tool | Found by both | ArchSutra alone | Other tool alone | ArchSutra ms | Other tool ms |
|---|---|---|---|---|---|---|
| fixtures/brownfield-monolith | Semgrep | 5 | 4 | 0 | 137 | 47482 |
| fixtures/brownfield-monolith | gitleaks | 0 | 9 | 0 | 137 | 1975 |
| fixtures/brownfield-monolith | Trivy | 3 | 6 | 0 | 137 | 6356 |
| fixtures/brownfield-monolith | dependency-cruiser | 0 | 9 | 0 | 137 | 3612 |
| fixtures/clean-service | Semgrep | 0 | 0 | 0 | 124 | 41004 |
| fixtures/clean-service | gitleaks | 0 | 0 | 0 | 124 | 1642 |
| fixtures/clean-service | Trivy | 0 | 0 | 0 | 124 | 6202 |
| fixtures/clean-service | dependency-cruiser | 0 | 0 | 0 | 124 | 2458 |
| sindresorhus/is@ebf76d9 | Semgrep | 0 | 1 | 3 | 230 | 42459 |
| sindresorhus/is@ebf76d9 | gitleaks | 0 | 1 | 0 | 230 | 1768 |
| sindresorhus/is@ebf76d9 | Trivy | 0 | 1 | 0 | 230 | 6566 |
| sindresorhus/is@ebf76d9 | dependency-cruiser | 0 | 1 | 0 | 230 | 2765 |

## Tools

| Tool | Setup | Works offline | Licence | Measured |
|---|---|---|---|---|
| Semgrep | pip install semgrep==1.183.0, then semgrep scan --config p/default | No for the default rules: the p/default rules are downloaded from the Semgrep registry. | LGPL-2.1 (Community Edition engine) | yes |
| gitleaks | Download the release binary, then gitleaks dir <path> | Yes. Rules are built in and a directory scan needs no network. | MIT | yes |
| Trivy | Download the release binary, then trivy fs --scanners secret,misconfig <path> | Yes for the counts on this page: secret and misconfiguration checks are built in. Vulnerability matching needs a database and is NOT_MEASURED here. | Apache-2.0 | yes |
| CodeQL | Install the CodeQL CLI, create a database, then run a query suite | Yes after the CLI and query packs are downloaded. | CodeQL CLI terms: free for open-source and research use; other use needs a GitHub Advanced Security license | NOT_MEASURED: A CodeQL run builds a database per language and needs a runner sized for that. The scheduled job does not install it yet. |
| dependency-cruiser | npm install dependency-cruiser@18.9.1, then depcruise with the committed circular-dependency rule | Yes. | MIT | yes |
| archfit | See the project page | NOT_MEASURED | Apache-2.0 | NOT_MEASURED: Verified to exist on 2026-12-31. Not installed in the scheduled job yet. |
| drift-analyzer | pip install drift-analyzer, then drift analyze | Yes for the deterministic core, per its project page | MIT | NOT_MEASURED: Verified to exist on 2026-12-31. Not installed in the scheduled job yet. |
| archy | pip install archy | Its HTML export is described as offline | MIT | NOT_MEASURED: Verified to exist on 2026-12-31. Not installed in the scheduled job yet. |
| MorphArch | npm install -g morpharch | NOT_MEASURED | MIT | NOT_MEASURED: Verified to exist on 2026-12-31. Not installed in the scheduled job yet. |

## Sources

- Semgrep: The Semgrep Community Edition engine is licensed under LGPL 2.1. [source](https://docs.semgrep.dev/licensing), read 2026-12-31.
- gitleaks: gitleaks is published under the MIT license. [source](https://github.com/gitleaks/gitleaks/blob/HEAD/LICENSE), read 2026-12-31.
- gitleaks: gitleaks dir scans a directory without git history. [source](https://github.com/gitleaks/gitleaks/blob/master/README.md), read 2026-12-31.
- Trivy: Trivy is published under the Apache License 2.0. [source](https://github.com/aquasecurity/trivy/blob/main/LICENSE), read 2026-12-31.
- Trivy: trivy fs scans a local filesystem and can emit JSON. [source](https://github.com/aquasecurity/trivy/blob/main/docs/guide/references/configuration/cli/trivy_filesystem.md), read 2026-12-31.
- CodeQL: The CodeQL CLI is free for open-source analysis and research; other use requires a GitHub Advanced Security license. [source](https://docs.github.com/en/code-security/codeql-cli/getting-started-with-the-codeql-cli/about-the-codeql-cli), read 2026-12-31.
- dependency-cruiser: dependency-cruiser is published under the MIT license. [source](https://github.com/sverweij/dependency-cruiser/blob/main/LICENSE), read 2026-12-31.
- dependency-cruiser: dependency-cruiser can emit its dependency graph as JSON. [source](https://github.com/sverweij/dependency-cruiser/blob/main/doc/cli.md), read 2026-12-31.
- archfit: archfit checks a change against module boundaries declared in .archfit.yaml. [source](https://github.com/coupling-dev/archfit), read 2026-12-31.
- drift-analyzer: drift-analyzer reports cross-file structural drift with deterministic signals and no language model. [source](https://pypi.org/project/drift-analyzer/), read 2026-12-31.
- archy: archy builds a module graph, detects import cycles and enforces layer rules from archy.yaml. [source](https://github.com/tarun-bandi/Archy), read 2026-12-31.
- MorphArch: MorphArch scans git history, builds dependency graphs and shows drift in a terminal UI. [source](https://github.com/onplt/morpharch), read 2026-12-31.

Use the tools together. This page is not a score.
