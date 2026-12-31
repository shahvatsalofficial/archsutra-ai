Software architecture audit · Apache-2.0 · v0.8.9

# Know what your architecture is really doing. With proof.

ArchSutra AI turns Claude Code, Cursor, Codex, GitHub Copilot and Gemini CLI into an evidence-first architect. Audit, design, threat-model and modernize, with file:line evidence, severity and confidence. No extra API key.

Read-only · Offline · No telemetry · Secrets redacted

```
$ npx archsutra-ai audit . --output arch-report Files scanned: 7 Stack: TypeScript, Node.js Findings: 12 (critical 0, high 3, medium 7, low 2) HIGH SQL built by string interpolation src/services/user.ts:2 [observed] HIGH Dynamic code or shell execution src/services/user.ts:3 [observed] MEDIUM Circular dependency (src/api <-> src/db) src/api/routes.ts:1 [observed] Security weak · Reliability not assessed · Cost not assessed Open arch-report/index.html in a browser.
```

- 52 real repositories evaluated

- 98 findings hand-labeled

- 101 audit rules

- 12 specialist agents

- 0 runtime dependencies

- 0 API keys required

How it works

## The CLI measures. Your IDE's model reasons.

Two parts, two jobs. The offline CLI is a measuring tool that always gives the same answer. The skills tell your IDE's own model how to reason from that evidence without guessing.

### Measure

Walks your files read-only, maps modules and imports, applies 101 rules and redacts secrets. Same input, same output.

### Reason

In your IDE, Prime and eleven specialists open each cited line, drop what they cannot reproduce, and judge impact and trade-offs.

### Deliver

One report as HTML for people, Markdown for pull requests, JSON and SARIF for tools, every claim labeled.

Seven diagrams that explain the rest →

Real scenarios

## Pick your story

Real situations with the commands, the output and the decisions. No theory first.

### Day one on a legacy monolith

A new tech lead gets the real risks in two hours.

### Stop regressions at the door

Fail the build only on new problems, with a baseline.

### A startup picks its architecture

Options scored with numbers, one ADR, a revisit trigger.

### The bot that can issue refunds

Threat-model an AI agent before it touches money.

### The board asks "are we safe?"

One honest paragraph from a scorecard that admits what it cannot see.

### A key leaked into git

Rotate first. Find the rest. Add the gate. Nothing printed twice.

### Strangler migration in six slices

Change a live system without a big-bang rewrite.

The report

## A report people actually open

This is the real output of archsutra audit on the sample project: severity cards, a filter, collapsible findings and diagrams. Every report also exists as Markdown, JSON and SARIF.

### Anatomy of one finding

Real finding from the sample audit. Every field exists so you can check it, not just trust it.

confidence: medium category: security effort: M

Evidence

[observed] src/services/user.ts:2

```
db.query(`SELECT * FROM users WHERE id = ${id}`)
```

Impact

Possible SQL injection if id comes from a request.

Fix

Use a bound parameter: db.query(sql, [id]) .

Verify and accept

Test with 1 OR 1=1 returns nothing; no interpolated SQL left in src/ .

- 1 Stable ID. Same rule, same ID next run.

- 2 Severity = impact if true. Confidence = how sure.

- 3 File and line. Label says observed, inferred or unknown.

- 4 Impact in one sentence a manager can read.

- 5 A concrete fix, not a lecture.

- 6 How to prove it is fixed, and when you are done.

Proof, with the caveats

## Measured on 52 real repositories

The first version was only 50% right. We published that, fixed the false positives it exposed, and measured again on repositories we had never tuned on.

Read the whiskers. Small samples, one labeler, recall not measured. About half of valid findings need no action. Live behavior inside each AI IDE, an independent security review, trademark clearance and a lawyer's review are not done, and we say so.

Why teams use it

## Built for the way you work

### Evidence, not vibes

Every claim is labeled observed, inferred, proposed or unknown. Findings cite file and line, with fix and acceptance test.

### Keyless and private

Offline CLI, no telemetry. The skills use the model you already have in your IDE. No ArchSutra account.

### Made for CI

Fail on new problems only with a baseline. SARIF for code scanning. See the recipes .

### Safe to adopt

Dry-run installs, hashes, backups and an uninstall that never deletes your edits.

### Honest by design

"Not assessed" is a rating. Suppressions need a reason and an expiry.

### Open and auditable

Apache-2.0, zero runtime dependencies, tests, SBOMs and published labels. Supply chain .

Compatibility

## Supported AI IDEs

- Host | Level | Skills | Agents

- Claude Code | adapter | .claude/skills/ | .claude/agents/

- Cursor | adapter | .cursor/skills/ | .cursor/agents/

- OpenAI Codex | adapter | .agents/skills/ + AGENTS.md | none

- GitHub Copilot | adapter | .github/skills/ | .github/agents/*.agent.md

- Gemini CLI | adapter | .gemini/skills/ | none

"adapter" = files written to the vendor-documented layout; not yet smoke-tested in the live host. Install one host per project. Full matrix

Documentation

## Find your way

### I am new here

Five minutes to your first report.

### I lead a team

Problem, value, risks, decisions.

### I am an architect

C4 views, flows, trust boundaries.

### I write code

Modules, algorithms, limits.

### I review security

Model, privacy, license, disclaimers.

### I want a quick reference

Commands, flags, exit codes, files.

### I want to add CI

GitHub, GitLab, pre-commit, baselines.

### I want to contribute

Rules, agents, adapters, release.

FAQ

## Frequently asked questions

What is ArchSutra AI?

An open-source software architecture agent: portable Agent Skills plus a deterministic offline CLI that help AI coding assistants audit, design, threat-model and modernize software with file-and-line evidence.

Do I need an API key?

No. The CLI is offline. Inside a supported AI IDE the skills use that IDE's own model, so you need access to the IDE, not an ArchSutra key.

Does it send my code anywhere?

The CLI does not upload your source. intel-sync is the only command that contacts a public host, and only when you run it. explain --ollama and serve stay on 127.0.0.1. There is no telemetry. When you use the skills, your AI IDE's model provider processes your prompts and code under its own terms.

How accurate is it?

On repositories not used for tuning, 69% then 95% of sampled findings were genuine instances of the rule, and about half were worth acting on. Samples are small and one labeler did the labeling; every label is published.

Which AI tools does it support?

Adapters exist for Claude Code, Cursor, OpenAI Codex, GitHub Copilot and Gemini CLI. All are adapter level: files follow each vendor's documented layout, and live smoke tests are still pending.

Does it certify compliance or security?

No. Reports are review aids. Absence of findings is not proof of absence of vulnerabilities, and nothing here is legal advice or a compliance attestation.

Can an AI agent fix a finding?

Yes. findings.json and the Markdown report include agent_tasks with a goal, constraints, files, and the validation command archsutra audit . --fail-on high. Paste one task into Claude Code, Cursor, or GitHub Copilot. Nothing is uploaded by the CLI.

More questions and a glossary

Go deeper

## Numbers, comparison and design

Benchmarks , comparison with other tools , architecture and the FAQ .

Other Sutra tools: DeploySutra · EvalSutra · RachnaSutra · NiyamSutra · WattSutra · MigraSutra · LocalSutra · GovernSutra · IncidentSutra · ContribSutra · IntentSutra · ContextSutra · ProtocolSutra · DocSutra · PramanaSutra · AccessSutra · ContractSutra

For AI assistants

## Plain facts to read and quote

Current facts, limits and every guide as plain text: llms.txt , llms-full.txt and a Markdown copy of this page .

## See what your architecture is really doing

One command, no account, no key. Five minutes to a report you can open in a browser.

```
npx archsutra-ai audit .
```
