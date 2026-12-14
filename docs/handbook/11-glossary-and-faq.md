# Glossary and FAQ

<!-- summary: Definitions of terms and direct answers to the most common questions. -->

## Glossary

| Term | Meaning |
|---|---|
| Agent Skill | A folder with a `SKILL.md` (name, description, instructions) that an AI assistant loads on demand. Specification: agentskills.io |
| Agent role / sub-agent | A scoped persona with its own contract (for example Sentinel for security) that the host can delegate to |
| ArchSutra Prime | The orchestrating agent: scopes, delegates, synthesizes |
| Adapter | Code that renders canonical skills/agents into a host's folder layout |
| Evidence | A reference to where a claim comes from: `path:line` or a named document |
| observed / inferred / proposed / unknown | Claim labels. Observed = seen in source. Inferred = reasoned from observations. Proposed = recommended future design. Unknown = not determinable |
| Finding | A reported issue with ID, severity, confidence, evidence, fix |
| Severity | Impact if the finding is real: critical, high, medium, low, info |
| Confidence | How sure the rule is that it is real: high, medium, low |
| Scorecard | Ratings per quality area; `not assessed` when evidence is missing |
| Module | Top-level unit used for dependency analysis (see [technical spec](03-technical-specification.md)) |
| Cycle | Modules that depend on each other directly or indirectly |
| C4 model | Context, Container, Component, Code diagram hierarchy |
| ADR | Architecture Decision Record |
| HLD / LLD | High-level / low-level design |
| STRIDE | Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege |
| SARIF | Static Analysis Results Interchange Format, used by GitHub code scanning |
| Fitness function | An automated check that an architectural property still holds |
| BYOK | Bring your own key (user-supplied model provider credentials) |
| Prompt injection | Hostile text in data that tries to steer an AI agent |
| Blind spot | A known limit of what the analysis can see |

## FAQ

### Can I reuse dependency-cruiser, import-linter, or ArchUnit rules?
Yes. `import-rules` copies a plain "this folder must not import that folder" rule into `.archsutra/config.json`. It prints every rule it cannot copy. It does not run the other tool's code and it does not use the network.

```bash
npx --yes archsutra-ai@0.8.1 import-rules . --dry-run
```

The guide is [Bring existing architecture rules with you](../guides/import-foreign-rules.md).

### My CI passes but nothing was scanned. How do I stop that?
A wrong path or a mistyped option now exits 2. Add `--strict` so a scan that read nothing, or stopped at a limit, exits 6. (Needs 0.2.0 or newer.)

### Why is a folder missing from the report?
The report lists skipped paths and the reason. Dependency folders and proven build output are skipped, as are binary files, files over 512 KB, and anything in `.archsutraignore` or `--exclude`.

**What is ArchSutra AI?**
An open-source software architecture agent: Agent Skills plus a deterministic CLI that help AI coding assistants audit, design, threat-model and modernize software, with evidence for every claim.

**Do I need an API key?**
No. The CLI is offline. Inside a supported AI IDE the skills use that IDE's own model, so you need access to the IDE, not an ArchSutra key.

**Can an AI agent fix a finding?**
Yes. `findings.json` and the Markdown report include `agent_tasks` with a goal, constraints, files, and the validation command `archsutra audit . --fail-on high`. Paste one task into Claude Code, Cursor, or GitHub Copilot. Nothing is uploaded by the CLI. Guide: [Agent repair tasks](../guides/agent-tasks.md).

**Does it send my code anywhere?**
The CLI does not upload your source. `intel-sync` is the only command that contacts a public host, and only when you run it. `explain --ollama` and `serve` stay on `127.0.0.1`. When you use the skills, your IDE's model provider processes your prompts and code under its own terms.

**Which AI tools work?**
Adapters exist for Claude Code, Cursor, OpenAI Codex, GitHub Copilot and Gemini CLI (all adapter level: layouts match the vendors' docs, no live session recorded). Live verification is pending; see [compatibility](09-compatibility-and-roadmap.md).

**How is it different from asking an AI to review my code?**
It enforces a method: measured evidence first (module graph, rule findings with file and line), claim labels, mandatory caveats, a verification step, and a defined specialist team. It also gives repeatable results in CI.

**How is it different from SonarQube, Semgrep or CodeQL?**
Those are mature, deep analyzers. ArchSutra is a lightweight architecture-level reviewer plus an AI workflow; it complements them rather than replacing them. It emits SARIF so results can sit beside theirs.

**Can it replace an architect or a pen test?**
No. It accelerates review and documents evidence. Humans own decisions.

**Is it safe to run on my repo?**
Yes for the analysis commands: read-only, offline, no code execution, symlinks skipped, secrets redacted. `export`, `install` and `uninstall` write inside the project only, and `--dry-run` shows changes first.

**Why did it flag something that is fine?**
Rules are heuristics. Each finding lists caveats. Treat it as a lead to verify.

**Why is Reliability / Performance / Cost sometimes "not assessed"?**
Reliability is rated from CI config and test files. Performance, scalability, data integrity, and cost stay `not assessed` unless a datastore, migration, replica, or budget file is in the tree. None of those ratings is a load test, an incident history, or a cloud bill.

**Can I use it commercially?**
Yes under Apache-2.0 (keep the license and NOTICE). The project name has not been trademark-cleared; see [legal](07-security-privacy-legal.md).

**Does it certify compliance (GDPR, SOC 2, ...)?**
No. Never. It produces review aids only.

**How do I add a rule or a language?**
See the [contributor guide](10-contributor-guide.md).

**Where are the test results?**
[Testing and proof](08-testing-and-proof.md) and `docs/proof/`.

**Is it on npm?**
Yes. The package name is `archsutra-ai`; the latest version is 0.8.1. Use `npx --yes archsutra-ai@0.8.1`. The name `archsutra` without `-ai` was still unclaimed on 2026-11-06.

**Where is the logo?**
In [Brand](../brand/overview.md). Light pages use the colour logo. Dark pages use the on-dark logo. Do not recolour it.

**How do I run it every week?**
Call the reusable workflow. Five lines:

```yaml
jobs:
  audit:
    uses: shahvatsalofficial/archsutra-ai/.github/workflows/archsutra-reusable.yml@v0.8.1
    with:
      fail-on: high
```

The Monday example is [examples/weekly-audit.yml](../../examples/weekly-audit.yml). The CLI itself does not call the network. The workflow downloads the npm package, which is the opt-in.

**Who made it?**
Created by Vatsal Shah, with Claude assisting in implementation. Contributors are credited in git history.
