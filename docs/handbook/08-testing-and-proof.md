# Testing and proof

<!-- summary: Test results, CI evidence, coverage, fixtures, sample outputs and what is not proven. Real-world accuracy is in its own chapter. -->

Trust should be earned with evidence you can re-run. Everything below is reproducible from a clean clone. For accuracy on real repositories see [Real-world evaluation](14-real-world-evaluation.md); for the register of open trust gaps see [Trust and assurance](13-trust-and-assurance.md).

## 1. Reproduce it yourself

```bash
git clone https://github.com/shahvatsalofficial/archsutra-ai
cd archsutra-ai
npm ci
npm test                       # builds, then runs 151 tests
npm run coverage               # line, branch, function coverage
node scripts/eval.mjs          # labeled-fixture precision / recall (regression suite)
node dist/cli.js verify .      # validates skills, agents, links, diagrams
node dist/cli.js audit .       # the tool audits itself
node scripts/bench.mjs         # synthetic performance benchmark
node scripts/contrast.mjs      # WCAG contrast of the docs site tokens
npm run mutation               # Stryker on redact and heuristics (break under 70%)
npm run canary                 # 100-repo list + broken-rule self-check
```

Mutation score target: **70%** break threshold on the tested ranges of `dist/redact.js` (`detectSecrets`, `redact`, `excerpt`) and `dist/heuristics.js` (`isVendoredPath`, `isMinified`, `plausibleSecretValue`) in `stryker.config.json`. The Quality job `Mutation score floor` enforces it. Canary list: [`docs/proof/canary/repos.txt`](../proof/canary/repos.txt) (100 repos). macOS is not in CI.

## 2. Automated test results

The suite is 151 tests. An earlier capture (57 tests, 57 passed) stays in [`docs/proof/test-results.txt`](../proof/test-results.txt).

Groups:

| Group | What it covers |
|---|---|
| Safety | secret redaction, path traversal, symlinks not followed, hostile file names, binary files, byte and file budgets, pathological long lines (ReDoS guard) |
| Mutation targets | focused redact and heuristics cases for Stryker |
| Golden snapshots | findings JSON, SARIF, Markdown, HTML for a planted `eval` fixture |
| Property | `fast-check` on redaction, `safeJoin`, and `compileGlob` |
| Analysis | module map, cycles, stack detection, seeded findings with evidence, clean project has no high findings |
| Precision regressions | each class of false positive found in the real-world evaluation has a test (comments, docstrings, dummy credentials, vendored files, shell vs SQL, public web ports, JWT `verify=False`, dev-tooling Dockerfiles) |
| Installer | idempotent install and uninstall for all hosts, conflict protection, backups, user-edited files kept, documented frontmatter only (Claude, Cursor, Copilot) |
| CLI | exit codes, JSON schema validity, `--fail-on`, export, dry-run, escaping output paths blocked |
| Quality gates | the repository's own skills, agents, links and diagrams verify; labeled fixtures give expected rules |

The symlink test returns early (passes without asserting) on systems where creating a symlink or junction is not permitted.

## 3. Coverage

`node --test --experimental-test-coverage --test-coverage-include=dist/**` on 2026-12-10: **93.69% lines, 87.58% branches, 92.50% functions** over all of `dist/` ([report](../proof/coverage.txt)). Details and weak spots: [Performance and quality metrics](16-performance-and-quality-metrics.md).

## 4. Continuous integration

Workflow: [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml). Matrix: Ubuntu and Windows x Node 20, 22, 24, plus Ubuntu on the newest Node = 7 test jobs; each runs `npm ci`, typecheck, tests, `verify`, a self-audit with `--fail-on high`, and a check that production dependencies are empty. Quality workflow: coverage floor, Biome `noExplicitAny` on `src/`, a second `tsc` that must match the first byte for byte, packed install, and the parser fuzzer. DCO sign-off runs on pull requests. The Checks workflow builds and scans the Docker image, runs the installers from a packed tarball on Windows and Ubuntu, runs gitleaks, and checks built docs links and axe at 390 px and 1440 px. Pages deploys only after tests, the link check and the accessibility check pass. Other workflows: CodeQL, OpenSSF Scorecard, docs-site deploy, tagged release, manual tool comparison.

History worth knowing: the first CI run **failed on Node 20** (a test glob unsupported there); the fix was committed and the matrix passed 6 of 6 on the v0.1.0 commit. Later macOS jobs never received a runner (no steps ran) and GitHub cancelled them. Those jobs are no longer in CI. CI is Ubuntu and Windows only. Check: https://github.com/shahvatsalofficial/archsutra-ai/actions

## 5. Labeled fixtures (regression suite, not accuracy)

Two fixtures with expected rule IDs live in [`fixtures/`](../../fixtures/): `brownfield-monolith` (11 expected rules) and `clean-service` (none). Result: 11 of 11 found, 0 unexpected ([`docs/proof/eval-results.json`](../proof/eval-results.json)). **The fixtures were written together with the rules, so this proves the rules behave as designed, not that they are accurate on real code.** Real-world accuracy is measured separately in chapter 14.

## 6. Sample outputs (real, generated by the tool)

Generated from the `brownfield-monolith` fixture:

| Artifact | Link |
|---|---|
| Audit report | [`examples/brownfield-monolith/sample-output/audit-report.md`](../../examples/brownfield-monolith/sample-output/audit-report.md) |
| Current state with Mermaid diagrams | [`current-state.md`](../../examples/brownfield-monolith/sample-output/current-state.md) |
| Findings JSON (schema 1.1.0) | [`findings.json`](../../examples/brownfield-monolith/sample-output/findings.json) |
| SARIF 2.1.0 | [`findings.sarif`](../../examples/brownfield-monolith/sample-output/findings.sarif) |

Summary of that run: 11 findings (0 critical, 3 high, 7 medium, 1 low); Security `weak`; Reliability, Performance, Scalability, Data integrity and Cost `not assessed`.

## 7. Self-audit (dogfooding)

The tool audits its own repository in CI with `--fail-on high`; on the current commit it reports no findings. Dogfooding found two false-positive classes before release (rule text quoted in generated HTML/JSON, and flawed fixture manifests), and later the real-world evaluation found many more, all fixed with regression tests.

## 8. Other evidence

| Evidence | Where |
|---|---|
| Real-world precision on 52 repositories | [14 Real-world evaluation](14-real-world-evaluation.md), `docs/proof/realworld/` |
| Benchmarks | [`docs/proof/benchmarks.md`](../proof/benchmarks.md) |
| Accessibility audit (axe-core, 38 runs, 0 violations) | [`docs/proof/accessibility.md`](../proof/accessibility.md) |
| Host layouts checked against vendor docs | [Smoke tests](../compatibility/smoke-tests/README.md) |
| Supply chain controls | [15 Supply chain and release](15-supply-chain-and-release.md) |

## 9. Requirement-to-test map

| Requirement | Test |
|---|---|
| F-01 bounded walk | `walk skips node_modules, respects file limit ...`, `total-bytes budget ...` |
| F-01 symlinks | `walk does not follow symlinks` |
| F-05, F-06 map, cycles | `map detects modules, cycles and stack`, `module cycles ignore tests, data-file imports and the root pseudo-module` |
| F-10, F-11 rules, evidence | `audit finds seeded problems with evidence and redacted excerpts` |
| F-12 redaction | `redact masks secrets ...`, `audit finds seeded problems ...` (asserts no secret in JSON) |
| F-10 false positives | `audit on a clean small project ...`, `audit flags a provider key in a test file ...`, precision regression tests |
| F-14 fail-on | `cli: audit --json ... --fail-on` |
| F-20 to F-24 export | `cli: export writes files, honours --dry-run, blocks escaping --output` |
| F-30 to F-34 verify | `repository itself verifies`, `mermaid checker flags bad diagrams` |
| F-40 to F-43 install | `install/uninstall roundtrip ...`, `install refuses to overwrite ...`, `uninstall keeps files the user modified` |
| F-44 doctor | `cli: install blocked on conflict returns exit 1, doctor reports` |
| F-45 frontmatter | `copilot and claude agent profiles ...`, `cursor agent profile contains only documented keys` |
| F-55 model commands | `cli: version, help, unknown command, model-only command exit codes` |
| Robustness | `adversarial inputs ...`, `hostile file names and binary content ...` |

## 10. What is not proven

| Claim | Status |
|---|---|
| Skills are discovered and followed inside live Claude Code, Cursor, Codex, Copilot, Gemini CLI | **Not verified.** Layouts match vendor docs; no live session recorded ([protocol](../compatibility/smoke-tests/README.md)) |
| Accuracy on real-world repositories | **Measured with limits**: single labeler, small samples ([chapter 14](14-real-world-evaluation.md)) |
| Recall (finding everything that exists) | **Not measured** on real code |
| Mermaid diagrams render | Rendered and checked in a browser for the whole site; CI checks structure only |
| Performance on very large monorepos | Bounded by design; synthetic and real timings published, no kernel-scale benchmark |
| Independent security review | **None yet** |
| Any legal or regulatory compliance | **Not claimed** |

If you can verify one of these, please open a "Host smoke test report" or "False positive" issue.
