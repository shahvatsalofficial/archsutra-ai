# CLI reference

<!-- summary: Every command, option, exit code and output file of the archsutra CLI. -->

```text
archsutra <command> [path] [options]
```

`path` defaults to the current directory.

## Commands

| Command | Writes files? | Needs model? | Description |
|---|---|---|---|
| `init [path]` | no | no | Detect the project and AI hosts; print an install plan per detected host |
| `doctor [path]` | no | no | Check Node, hosts, install drift, duplicate `AGENTS.md` blocks |
| `map [path]` | only with `--output` | no | Current-state report. With `--output`, writes `current-state.md` and `current-state.html`. Otherwise prints one format |
| `audit [path]` | only with `--output` | no | Run the rules. With `--output`, writes every report as Markdown and HTML (same set as `export`). Otherwise prints one format or JSON |
| `verify [path]` | no | no | Validate skills, agents, links, diagrams, `findings.json` |
| `export [path]` | yes (in `--output`) | no | Write the documentation set. Every human report is both Markdown and HTML |
| `html <file.md>` | yes | no | Render a narrative Markdown report to a self-contained HTML page (default: sibling `.html`) |
| `install` | yes | no | Install skills/agents for `--host` into `--target` |
| `uninstall` | yes | no | Remove files this tool installed |
| `hosts` | no | no | List adapters and support levels |
| `version` | no | no | Print version |
| `review [path]` | with `--output` | no | Evidence review starter. Same findings as `audit`. `--fail-on` works |
| `design [path]` | with `--output` | no | Design starter from the module map. Decisions stay `unknown` |
| `threat-model [path]` | with `--output` | no | Security findings as observed rows. STRIDE completion stays `unknown` |
| `modernize [path]` | with `--output` | no | One slice per finding. Target architecture stays `unknown` |
| `cost [path]` | with `--output` | no | States that cost is not assessed |
| `drift` | with `--output` | no | Diff two `findings.json` files, or a project against `--baseline` |
| `compare` | with `--output` | no | Same diff as `drift`. Does not run Semgrep |
| `baseline create\|update [path]` | yes (`.archsutra/baseline.json`) | no | Record current findings for `audit --fail-on-new`. `create` refuses to overwrite |
| `suppressions [path]` | no | no | List suppressions and mark expired ones |
| `mcp` | no | no | MCP server on stdio. Tools: `archsutra_audit`, `archsutra_map`, `archsutra_drift` |
| `rules list` | no | no | Print the 101 shipped rules |
| `rules show <id>` | no | no | One rule, plus CWE and OWASP when the rule has them |
| `rules test` | no | no | Check shipped ids against `docs/handbook/12-rule-catalog.md`. Exit 4 on a mismatch |
| `sign <file>` | yes | no | Write `<file>.dsse.json`, an Ed25519 DSSE envelope. Needs `--key <private.pem>`. Not a Sigstore attestation |
| `verify-report <file.dsse.json>` | no | no | Check that envelope with `--key <public.pem>`. Exit 4 on a mismatch |
| `intel-verify <bundle>` | no | no | Check an intel bundle: DSSE signature with `--key`, SHA-256, age (`--max-age`, default 7 days warns, expiry fails), replay (`--min-sequence`). Exit 4 on failure |
| `intel-status <bundle>` | no | no | Same report, never fails on trust. Use it to see what a bundle holds |
| `intel-sync [path]` | yes (`.archsutra/intel` or `--output`) | **yes** | Build a bundle for this project from OSV, CISA KEV, FIRST EPSS and endoflife.date. `--sign <private.pem>` signs it. `--max-advisories <n>` caps the pull |
| `sbom [path]` | with `--output` | no | CycloneDX 1.6 (default) or SPDX 2.3 from lockfiles. `--sbom-format cyclonedx\|spdx` |
| `inventory [path]` | with `--output` | no | Runtimes, databases, base images and frameworks with end-of-life status. Without `--intel` the status is `unknown`. `--ics` emits a calendar |
| `licenses [path]` | no | no | Licence class and verdict per package. `--policy <file>` (default `.archsutra/licences.json`). Exit 1 when a package is denied |
| `notice [path]` | with `--output` | no | Third-party notice text from lockfile licences |

## Options

| Option | Applies to | Meaning |
|---|---|---|
| `--json` | most | Machine-readable output |
| `--format <md\|html>` | `audit`, `map` | Stdout format when not writing files (default `md`). Ignored for the file set: `--output` always writes both. For SARIF (`findings.sarif`), use `export` or `audit --output` rather than `--format sarif` |
| `--dry-run` | `audit`, `map`, `export`, `html`, `install`, `uninstall` | Show what would change; write nothing |
| `--output <dir>` | `audit`, `map`, `export` | Directory inside the project (`export` default `docs/architecture`). `audit` writes the full set; `map` writes the current-state pair. Paths that escape the project are rejected |
| `--output <file.html>` | `html` | Destination HTML file. Default is the Markdown path with `.html` |
| `--host <id>` | `install`, `uninstall` | `claude`, `cursor`, `codex`, `copilot`, `gemini` |
| `--target <dir>` | `install`, `uninstall` | Project to modify (default `.`) |
| `--force` | `install`, report commands | Overwrite conflicting or non-ArchSutra files after backing them up; also allows `--output` at the project root |
| `--strict` | `audit`, `review` | Exit 6 when 0 files were scanned or the scan stopped at a limit |
| `--max-files`, `--max-bytes`, `--time-budget` | scan commands | Raise the walk limits (5000 files, 120 MB, 15 s) |
| `--fail-on-new` | `audit` | Exit 1 only for locations missing from the baseline, or with a changed severity, at `--fail-on` or above |
| `--baseline <file>` | `audit`, `baseline`, `drift`, `compare` | Baseline file |
| `--no-score` | scan commands | Leave the scorecard out |
| `--history`, `--history-limit <n>` | scan commands | Also look for secrets in local git history (default 1000 commits) |
| `--include`, `--exclude <globs>` | scan commands | Comma-separated globs; `.archsutraignore` works too |
| `--respect-gitignore` | scan commands | Skip what git ignores |
| `--root <dir>` | `mcp` | Only paths inside this directory are readable (default: current directory) |
| `--offline` | report HTML | Do not load Mermaid from `cdn.jsdelivr.net`. Diagram source stays in the page |
| `--intel <bundle>` | `audit`, `inventory` | Read an intel bundle (or `ARCHSUTRA_INTEL`). Adds vulnerable-dependency, malicious-package and end-of-life findings. A bad bundle adds one info finding and nothing else |
| `--intel-key <public.pem>` | `audit`, `inventory` | Public key that must have signed the bundle |
| `--max-age <days>`, `--min-sequence <n>` | bundle readers | Staleness window and replay floor |
| `--sign <private.pem>` | `audit`, `export`, `intel-sync` | Ed25519-sign `findings.json` into `findings.json.dsse.json`. `audit` also needs `--output`. Missing or non-Ed25519 key exits 2 |
| `--key <pem>` | `sign`, `verify-report` | Private key for `sign`, public key for `verify-report` |
| `--fail-on <sev>` | `audit` | Exit 1 if any finding is at or above `critical`, `high`, `medium` or `low` |
| `--verbose` | all | Extra detail; stack trace on internal error |
| `--version`, `--help` | all | |

## Exit codes

| Code | Name | When |
|---|---|---|
| 0 | ok | success |
| 1 | findings | `--fail-on` threshold met, install blocked by conflict, or `doctor` found a problem |
| 2 | usage | unknown command or option, option without a value, path not found, missing `--host`, invalid `--fail-on`, `--output` escaping the project, refusing to overwrite your file |
| 3 | reserved | no current command returns 3. Starter commands write evidence and mark the rest `unknown` |
| 4 | verify failed | at least one `verify` check failed |
| 5 | error | unexpected internal error |
| 6 | incomplete | `--strict` and the scan read nothing or was cut short |

## Output files from `export`

| File | Format | Contents |
|---|---|---|
| `index.html` | HTML | Overview page linking every report (open this first in a browser) |
| `overview.md` | Markdown | Index of the set (named `README.md` up to 0.1.5) |
| `current-state.md` / `current-state.html` | Markdown + Mermaid / HTML | Stack, C4-style context and module diagrams, module table, cycles, blind spots |
| `audit-report.md` / `audit-report.html` | Markdown / HTML | Summary, scorecard, findings, scope and blind spots. The HTML version has severity cards, a severity filter and collapsible findings |
| `findings.json` | JSON, schema 1.1.0 | Findings, scorecard, coverage, blind spots, failed checks |
| `findings.sarif` | SARIF 2.1.0 | One result per evidence location |
| `architecture-register.json` | JSON | Artifact list with SHA-256 hashes and timestamp |
| `findings.json.dsse.json` | JSON | Present only with `--sign`. Local Ed25519 signature of the `findings.json` bytes |

Each report file is written to a temporary file in the same directory and renamed into place. A lock stops two runs from interleaving. A file ArchSutra did not create still stops the run before any write.

Real examples: [`examples/brownfield-monolith/sample-output/`](../../examples/brownfield-monolith/sample-output/audit-report.md).

## Examples

```bash
archsutra audit . --output docs/architecture   # Markdown + HTML for every report; open index.html
archsutra audit . --fail-on high                    # CI gate; prints Markdown, writes nothing
archsutra audit . --json | jq '.findings[] | {id, severity, title}'
archsutra map . --output docs/architecture          # current-state.md and current-state.html
archsutra html docs/architecture/design.md          # HTML sibling for a narrative report
archsutra export . --output docs/architecture       # same file set as audit --output
archsutra install --host copilot --target . --dry-run
archsutra install --host codex --target .
archsutra uninstall --host codex --target .
archsutra verify .
archsutra rules list
archsutra rules show AS-SEC-001
archsutra rules test
archsutra export . --output docs/architecture --offline
```

## Environment

None required. `ARCHSUTRA_OFFLINE=1` is the same socket refusal as `--offline`. The CLI sends no data anywhere.

## Network

Only `intel-sync` contacts a public host, and only when you run it. It prints every URL before contacting it and sends package names and versions to `api.osv.dev`. `explain --ollama` fetches `http://127.0.0.1` only. `serve` listens on `127.0.0.1` and does not call out. Every other command stays offline and, for intel, reads a bundle file you pass with `--intel`. `--offline` (or `ARCHSUTRA_OFFLINE=1`) throws if this process later calls a socket, DNS, or `fetch`, so `intel-sync --offline`, `explain --ollama` under `--offline`, and `serve --offline` fail by design. Nothing is exempt. The Quality job `Air-gapped audit` runs `audit --offline` inside a network namespace on Ubuntu. macOS is not in that job.

| Command | Opens a socket |
|---|---|
| `init` | no |
| `doctor` | no |
| `map` | no |
| `audit` | no |
| `review` | no |
| `design` | no |
| `threat-model` | no |
| `modernize` | no |
| `cost` | no |
| `drift` | no |
| `compare` | no |
| `baseline` | no |
| `suppressions` | no |
| `verify` | no |
| `export` | no |
| `html` | no |
| `mcp` | no |
| `install` | no |
| `uninstall` | no |
| `hosts` | no |
| `rules` | no |
| `sign` | no |
| `verify-report` | no |
| `intel-verify` | no |
| `intel-status` | no |
| `intel-sync` | yes, only when you run it. `--offline` refuses it |
| `sbom` | no |
| `inventory` | no |
| `licenses` | no |
| `notice` | no |
| `publish-check` | no |
| `brief` | no |
| `vex` | no |
| `ask` | no |
| `bug-report` | no |
| `help` | no |
| `version` | no |
| `config` | no |
| `paths` | no |
| `readiness` | no |
| `comment` | no |
| `living` | no |
| `compliance` | no |
| `fix` | no |
| `hotspots` | no |
| `portfolio` | no |
| `arch-diff` | no |
| `trackers` | no |
| `plugin` | no |
| `serve` | yes, listens on 127.0.0.1 only. `--offline` refuses it |
| `explain` | yes, loopback only when `--ollama` is set. `--offline` refuses it |
| `demo` | no |
| `completions` | no |
| `skills-eval` | no |
| `study` | no |
| `lsp` | no |
| `import-rules` | no |

An air-gapped install uses the packed tarball only. `archsutra-ai` has no runtime dependencies.

```bash
npm pack
npm install ./archsutra-ai-*.tgz --omit=dev --offline --ignore-scripts
```

`audit --sign` and `export --sign` write `findings.json.dsse.json`. The signed bytes are a statement: tool version, rule-set SHA-256, `intelBundle` `not-shipped` and that string's SHA-256, repo commit when git is available, time, and the SHA-256 of each report file. There is no intel bundle in this package. `sign <file>` still signs the raw file. This is not a Sigstore attestation.

## Files created in your project

| Path | Created by | Purpose |
|---|---|---|
| `.archsutra/install-manifest.json` | `install` | hashes of installed files |
| `.archsutra/backup/<time>/...` | `install --force` | originals of overwritten files |
| host folders (`.claude/`, `.cursor/`, `.agents/`, `.github/`, `.gemini/`) | `install` | skills and agents |
| `AGENTS.md` (managed block) | `install --host codex` | pointer to the skills |
| `docs/architecture/*` | `audit --output`, `map --output`, `export`, `html` | reports, each human page as `.md` and `.html` |
| `.archsutra/config.json` | `import-rules` | forbidden boundaries copied from other tools. `--dry-run` writes nothing |

## Suppressions

Use `.archsutra/suppress.json` to silence reviewed findings per location, or `.archsutraignore` at the repository root to skip paths completely during file discovery.

### `.archsutra/suppress.json`

`.archsutra/suppress.json` is an array (or `{ "suppress": [ ... ] }`). Each entry needs a non-empty `reason` and at least one of `rule` or `fingerprint` (entries missing them are ignored):

```json
[
  {
    "rule": "AS-SEC-004",
    "path": "tools/**/*.js",
    "reason": "Build script passes constant commands only; no external input reaches child_process",
    "owner": "platform",
    "expires": "2027-06-30"
  },
  {
    "fingerprint": "0123456789abcdef0123456789abcdef",
    "reason": "Reviewed false positive: SHA-1 used for non-cryptographic cache key"
  }
]
```

A suppression hides only the locations it matches (by `fingerprint`, or by `rule` + `path` file, folder prefix, or glob). Entries with an `expires` date (`YYYY-MM-DD`) in the past are ignored. Suppressed locations are counted in the report, listed under `suppressed` in `findings.json`, and marked `suppressions` in SARIF.

List active and expired entries any time:

```bash
archsutra suppressions .
```

### `.archsutraignore`

Add a `.archsutraignore` file at the repository root (one glob per line, `#` comments allowed; `!` negations are ignored) to exclude generated or third-party paths from scanning altogether, the same way `--exclude` does:

```gitignore
# Generated OpenAPI client; reviewed in its upstream repository
src/generated/**
```

## Limits and coverage

When a limit is reached, files are taken folder by folder in turn, so every folder is sampled. The report lists folders that were not fully scanned and the first skipped paths. `node_modules`, `vendor`, `dist` and similar are skipped; `bin`, `build`, `out`, `obj` and `target` are skipped only when a project file or `.gitignore` shows they are output.

## Code scanning (GitHub)

```yaml
permissions:
  contents: read
  security-events: write
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  - run: npx --yes archsutra-ai@0.8.1 audit . --output arch-report
  - uses: github/codeql-action/upload-sarif@33d7b85da1a04171e211befe2c739303b9a4c066 # v4.39.3
    with:
      sarif_file: arch-report/findings.sarif
```
