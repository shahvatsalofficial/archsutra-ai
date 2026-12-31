# Questions and short answers

<!-- summary: Short answers to the questions people ask before they install ArchSutra AI. -->

Updated 2027-01-01. Each answer comes from data/faq.json.

## What is ArchSutra AI?

ArchSutra AI is an open-source architecture audit. It pairs portable Agent Skills for an AI coding assistant with a command-line tool that runs offline and cites a file and line for each finding. The command-line tool does not call a model. Skills use the model already inside the coding assistant. A clean report is not proof of safety.

[Open this question](questions/what-is.md)

## Is ArchSutra AI free to use?

Yes. ArchSutra AI is published under the Apache-2.0 license, and the package price is 0. You do not create an account, and the command-line tool does not ask for a key. An AI coding assistant may still charge for its own model under that vendor's terms. The license text ships with the package.

[Open this question](questions/free.md)

## Does the audit run offline?

Yes. The default audit reads the files on disk and makes no network call. The intel-sync command is the exception: it downloads a public advisory feed, and it runs when you ask for it. The explain command can talk to a local model. The serve command listens locally. The offline flag refuses those three commands.

[Open this question](questions/offline.md)

## Does ArchSutra send my code anywhere?

The command-line tool does not upload your source. It writes reports on your machine. There is no telemetry in the tool. When you use the skills, your coding assistant sends prompts and code to its own model provider, under that provider's terms. ArchSutra does not add a second upload. Read those terms before you paste private code.

[Open this question](questions/data-leaves.md)

## How does ArchSutra compare with other tools?

Use the tools together. On the pinned copy of sindresorhus/is, Semgrep reported 3 findings that ArchSutra did not report. ArchSutra reported 1 finding that Semgrep did not report. Semgrep has a large rule registry and a pattern language. ArchSutra has a fixed catalog and no rule language. The comparison page shows rows where another tool found more.

[Open this question](questions/vs-rivals.md)

## How do I install ArchSutra AI?

Run the audit with npx and the package name, pointed at the repository you want to read. To copy the skills into a project, use the install command and name the host: Claude Code, Cursor, Codex, Copilot, or Gemini. The install writes inside that project. Pin the package version in CI so a release does not change the command unreviewed.

[Open this question](questions/install.md)

## What are the limits of an ArchSutra audit?

The audit uses heuristics. No findings does not mean no problems. A scan stops at fixed limits and says when it truncated the file list. On the synthetic benchmark, the case at the default limit scanned 5000 files and reported that it truncated. Speed on that page is a report from one machine. Recall on real code is not measured.

[Open this question](questions/limits.md)

## Do I need an API key?

No. The command-line audit does not ask for a key and does not call a hosted model. Inside a supported coding assistant, the skills use that assistant's own model, so you need access to the assistant, not an ArchSutra key. If the assistant cannot reach its model, the skills cannot run, and the command-line audit still can.

## How accurate are the findings?

On repositories that were not used for tuning, 69 percent and then 95 percent of sampled findings were real instances of the rule. About half were judged worth acting on. The samples are small, and one person labeled every finding. Every label is published with the study. Rules added after that study are not in those percentages.

## Which AI tools does it support?

Adapters exist for Claude Code, Cursor, OpenAI Codex, GitHub Copilot, and Gemini CLI. Each adapter copies skill files in the layout that vendor documents. A live session inside those products has not been run for this release. Support means the files are in place, not that a person watched the assistant follow them.

## Does it certify security or compliance?

No. A report is a review aid. It does not certify security, privacy, or compliance, and it is not legal advice. Absence of findings is not proof that a weakness is absent. The name has not been cleared by a trademark professional. There is no independent security review and no lawyer review in this repository.

## Can an AI agent fix a finding?

The JSON and Markdown reports include agent tasks. Each task names a goal, constraints, files, and a validation command. You can paste one task into Claude Code, Cursor, or GitHub Copilot, then run the validation command yourself. The command-line tool does not apply the fix and does not upload the task. The change still needs review.

## Does it run on Windows?

Yes. The package supports Windows and Linux, and continuous integration runs the tests on both. Pin the package version when you run it, so the command name stays the one you reviewed. macOS is not in the test matrix. A Windows shell and a Linux shell both run the same audit command. Paths in a report use forward slashes.

## Can the command print another language?

The lang flag can print a short banner in English, Hindi, Gujarati, Spanish, German, or Japanese. The report itself stays in English. The plain flag prints linear text for a screen reader or a narrow terminal. These flags change the command output. They do not translate the rule catalog, the handbook, or the HTML report.

## How many audit rules are there?

The catalog lists 101 rules. Each rule has an identifier, a severity, and a note on what it looks for. A finding cites the rule and the file and line. You can fail a build on a severity you choose. A new rule needs a fixture that should fire and a clean file that should stay quiet.

## What does an audit write?

An audit can write a report you open in a browser, plus Markdown, JSON, and SARIF. The HTML file is meant to be read without a server. Findings include a severity, a rule identifier, and evidence with a path and a line. The report also lists what the scan did not cover, including a truncated file list.
