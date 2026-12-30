<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/svg/logo-horizontal-dark.svg">
  <img src="docs/brand/svg/logo-horizontal-light.svg" alt="ArchSutra" height="64">
</picture>

# ArchSutra AI

**Find architecture risks in a repo, with `file:line` proof.** Offline CLI. No extra API key inside Claude Code, Cursor, Codex, Copilot, or Gemini CLI.

[![CI](https://github.com/shahvatsalofficial/archsutra-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/shahvatsalofficial/archsutra-ai/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Tests](https://img.shields.io/badge/tests-151%20passing-brightgreen)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/17645/badge)](https://www.bestpractices.dev/en/projects/17645)

</div>

## 60-second start

```bash
npx --yes archsutra-ai@0.8.8 audit . --output arch-report
```

Open `arch-report/audit-report.html`. Diagrams are inline SVG. Nothing is uploaded.

## Pick a path

| You are | Do this |
|---|---|
| Developer | `npx --yes archsutra-ai@0.8.8 audit . --output arch-report` |
| Tech lead | `npx --yes archsutra-ai@0.8.8 map . --output arch-map` |
| Security | `npx --yes archsutra-ai@0.8.8 audit . --fail-on high` |
| CTO | [Trust centre](https://shahvatsalofficial.github.io/archsutra-ai/handbook/17-trust-centre.html) |
| AI IDE | `npx --yes archsutra-ai@0.8.8 install --host cursor --target . --dry-run` |

GitHub Action: [reusable workflow](.github/workflows/archsutra-reusable.yml) at `v0.8.8`.

## What you get

- Map, audit, SARIF, HTML, baseline, drift.
- Optional intel (`intel-sync` contacts public advisory hosts). `explain --ollama` and `serve` stay on `127.0.0.1`.
- 101 rules. Zero runtime dependencies. Node 20+.

## Bring rules you already wrote

```bash
npx --yes archsutra-ai@0.8.8 import-rules . --dry-run
```

Copies plain forbidden-folder rules from dependency-cruiser, import-linter, and ArchUnit. Rules that are regular expressions, function calls, or allow-lists are listed under "Not copied" and left in the original tool. Nothing is executed and nothing is uploaded. Guide: [Bring existing architecture rules with you](docs/guides/import-foreign-rules.md).

## Hand a finding to an AI agent

```bash
npx --yes archsutra-ai@0.8.8 audit . --json > findings.json
```

Open `agent_tasks` in that file. Each task has a goal, constraints, files, and `archsutra audit . --fail-on high`. Paste one task into Claude Code, Cursor, or GitHub Copilot. Guide: [Agent repair tasks](docs/guides/agent-tasks.md).

## Compared with other tools

| Tool | Use it for | Use ArchSutra for |
|---|---|---|
| Semgrep / CodeQL | Deep custom or semantic rules | Architecture map and an offline report |
| Trivy / gitleaks | CVE feeds and secret history | Redacted findings plus skills in the IDE |
| SonarQube | A quality server | One HTML file, no server |

Detail: [comparison](docs/guides/comparison.md). Numbers: [evaluation](docs/handbook/14-real-world-evaluation.md).

## Honest limits

- Heuristics. No findings does not mean no problems.
- macOS is not in CI.
- Scorecard floor is 7.6 and only goes up. Not claimed as 8+ or 10. OpenSSF Best Practices: passing. Silver and Gold are not claimed.
- Not a certification. Legal text: [security and legal](docs/handbook/07-security-privacy-legal.md).

## How this repository protects itself

- `main` takes changes only through a pull request, with one required check, `ci-gate`, which waits for every test, lint and security check. The branch must be up to date and history stays linear.
- Release tags cannot be moved or deleted, and published releases cannot be edited.
- Safe Dependabot updates merge by themselves. Anything else waits for a person.
- An administrator can override only through a pull request; an issue is opened when `main` changes without a green `ci-gate`.
- The rules live in `.github/rulesets/`. `npm run check-repo-settings` compares them with the live repository.
- Review is requested from the code owners but not required: one maintainer would be locked out.

## FAQ

**Offline?** Yes, except `intel-sync`. `--offline` refuses a later socket.

**Safe to run?** Read-only by default. `install` writes only inside the project.

**Windows?** Pin `@0.8.8` so the `archsutra-ai` command exists.

**Agent fix?** Paste one `agent_tasks` block into Claude Code, Cursor, or Copilot. Re-run the validation command.

**False positive?** [Issue form](https://github.com/shahvatsalofficial/archsutra-ai/issues/new?template=false_positive.md).

**Languages?** `--lang en|hi|gu|es|de|ja` prints a short banner. Reports stay English. `--plain` is linear text.

**Where is the long handbook?** [Docs site](https://shahvatsalofficial.github.io/archsutra-ai/). [Playbooks](docs/guides/playbooks.md). [First 15 minutes](docs/guides/first-15-minutes.md). [Troubleshooting](docs/guides/troubleshooting.md). [Contributing](CONTRIBUTING.md).

Created by [Vatsal Shah](https://shahvatsal.com). Apache-2.0.
