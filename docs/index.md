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

ArchSutra AI is an open-source architecture audit. It pairs portable Agent Skills for an AI coding assistant with a command-line tool that runs offline and cites a file and line for each finding. The command-line tool does not call a model. Skills use the model already inside the coding assistant. A clean report is not proof of safety.

Is ArchSutra AI free to use?

Yes. ArchSutra AI is published under the Apache-2.0 license, and the package price is 0. You do not create an account, and the command-line tool does not ask for a key. An AI coding assistant may still charge for its own model under that vendor's terms. The license text ships with the package.

Does the audit run offline?

Yes. The default audit reads the files on disk and makes no network call. The intel-sync command is the exception: it downloads a public advisory feed, and it runs when you ask for it. The explain command can talk to a local model. The serve command listens locally. The offline flag refuses those three commands.

Does ArchSutra send my code anywhere?

The command-line tool does not upload your source. It writes reports on your machine. There is no telemetry in the tool. When you use the skills, your coding assistant sends prompts and code to its own model provider, under that provider's terms. ArchSutra does not add a second upload. Read those terms before you paste private code.

How does ArchSutra compare with other tools?

Use the tools together. On the pinned copy of sindresorhus/is, Semgrep reported 3 findings that ArchSutra did not report. ArchSutra reported 1 finding that Semgrep did not report. Semgrep has a large rule registry and a pattern language. ArchSutra has a fixed catalog and no rule language. The comparison page shows rows where another tool found more.

How do I install ArchSutra AI?

Run the audit with npx and the package name, pointed at the repository you want to read. To copy the skills into a project, use the install command and name the host: Claude Code, Cursor, Codex, Copilot, or Gemini. The install writes inside that project. Pin the package version in CI so a release does not change the command unreviewed.

What are the limits of an ArchSutra audit?

The audit uses heuristics. No findings does not mean no problems. A scan stops at fixed limits and says when it truncated the file list. On the synthetic benchmark, the case at the default limit scanned 5000 files and reported that it truncated. Speed on that page is a report from one machine. Recall on real code is not measured.

Do I need an API key?

No. The command-line audit does not ask for a key and does not call a hosted model. Inside a supported coding assistant, the skills use that assistant's own model, so you need access to the assistant, not an ArchSutra key. If the assistant cannot reach its model, the skills cannot run, and the command-line audit still can.

How accurate are the findings?

On repositories that were not used for tuning, 69 percent and then 95 percent of sampled findings were real instances of the rule. About half were judged worth acting on. The samples are small, and one person labeled every finding. Every label is published with the study. Rules added after that study are not in those percentages.

Which AI tools does it support?

Adapters exist for Claude Code, Cursor, OpenAI Codex, GitHub Copilot, and Gemini CLI. Each adapter copies skill files in the layout that vendor documents. A live session inside those products has not been run for this release. Support means the files are in place, not that a person watched the assistant follow them.

Does it certify security or compliance?

No. A report is a review aid. It does not certify security, privacy, or compliance, and it is not legal advice. Absence of findings is not proof that a weakness is absent. The name has not been cleared by a trademark professional. There is no independent security review and no lawyer review in this repository.

Can an AI agent fix a finding?

The JSON and Markdown reports include agent tasks. Each task names a goal, constraints, files, and a validation command. You can paste one task into Claude Code, Cursor, or GitHub Copilot, then run the validation command yourself. The command-line tool does not apply the fix and does not upload the task. The change still needs review.

Does it run on Windows?

Yes. The package supports Windows and Linux, and continuous integration runs the tests on both. Pin the package version when you run it, so the command name stays the one you reviewed. macOS is not in the test matrix. A Windows shell and a Linux shell both run the same audit command. Paths in a report use forward slashes.

Can the command print another language?

The lang flag can print a short banner in English, Hindi, Gujarati, Spanish, German, or Japanese. The report itself stays in English. The plain flag prints linear text for a screen reader or a narrow terminal. These flags change the command output. They do not translate the rule catalog, the handbook, or the HTML report.

How many audit rules are there?

The catalog lists 101 rules. Each rule has an identifier, a severity, and a note on what it looks for. A finding cites the rule and the file and line. You can fail a build on a severity you choose. A new rule needs a fixture that should fire and a clean file that should stay quiet.

What does an audit write?

An audit can write a report you open in a browser, plus Markdown, JSON, and SARIF. The HTML file is meant to be read without a server. Findings include a severity, a rule identifier, and evidence with a path and a line. The report also lists what the scan did not cover, including a truncated file list.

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
