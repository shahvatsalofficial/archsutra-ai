# Benchmarks (synthetic repositories)

<!-- summary: Synthetic scan time and memory on the current release, plus the open issues and gaps this timing run does not close. -->

Measured on `archsutra-ai@0.8.1` at 2026-12-16T14:18:05.145Z.

Environment: win32 10.0.26300, 14 CPU (Intel(R) Core(TM) Ultra 7 155U), 31 GB RAM, Node v24.15.0. Reproduce: `node scripts/bench.mjs`.

Cache is off. This is the default audit, not `--cache`. Each size runs in a fresh process.

| Case | Files generated | Files scanned | Truncated | Time (ms) | Peak RSS (MB) |
|---|---|---|---|---|---|
| small | 200 | 201 | false | 1861 | 72 |
| medium | 1000 | 1001 | false | 3692 | 106 |
| at default limit | 5000 | 5000 | true | 31005 | 173 |
| over limit (20k files, truncated) | 20000 | 5000 | true | 31987 | 243 |

Synthetic files are uniform, so real repositories differ. The earlier real-repository timings stay in `docs/proof/realworld/results.json` (52 repositories, measured before 0.6.0). They were not re-run for this version. The scan is bounded by design (5000 files, 512 KiB per file, 120 MiB total, 15 s traversal). The over-limit case shows truncation is reported rather than silent.

## What this version adds since the 2026-11-30 table

The previous published table was timed on 2026-11-30, before the releases below. This table is a new run of the same script on the current package. A faster or slower row is this laptop on this day, not a promise for CI.

- **0.6.0.** 101 catalog rules, config and fitness checks, optional scan cache (off in this run), and a perf gate on the brownfield fixture.
- **0.7.0.** `import-rules` copies plain folder rules from dependency-cruiser, import-linter, and ArchUnit. It does not execute those files.
- **0.8.0.** `agent_tasks` in the JSON and Markdown report (goal, constraints, files, validation). Offline.
- **0.8.1.** `AS-DK-005` checks the final Dockerfile stage. A `HEALTHCHECK` in an earlier stage no longer hides a missing check on the image that ships.

## Open issues this benchmark does not close

These GitHub issues are still open. A green timing row does not close them.

| Issue | Why this page does not close it |
|---|---|
| [#40](https://github.com/shahvatsalofficial/archsutra-ai/issues/40) Claude Code smoke test | No live IDE session in this repo |
| [#41](https://github.com/shahvatsalofficial/archsutra-ai/issues/41) Cursor smoke test | No live IDE session in this repo |
| [#42](https://github.com/shahvatsalofficial/archsutra-ai/issues/42) Screen-reader pass of the docs site | Not run |
| [#43](https://github.com/shahvatsalofficial/archsutra-ai/issues/43) Codex smoke test | No live IDE session in this repo |
| [#44](https://github.com/shahvatsalofficial/archsutra-ai/issues/44) Copilot smoke test | No live IDE session in this repo |
| [#45](https://github.com/shahvatsalofficial/archsutra-ai/issues/45) Gemini or Antigravity smoke test | No live IDE session in this repo |
| [#46](https://github.com/shahvatsalofficial/archsutra-ai/issues/46) to [#49](https://github.com/shahvatsalofficial/archsutra-ai/issues/49) Go, Java/Kotlin, C#, Rust graphs | Issue still open. A timing row does not prove the fixture |
| [#51](https://github.com/shahvatsalofficial/archsutra-ai/issues/51) Baseline UX docs | Docs task, not a speed result |
| [#52](https://github.com/shahvatsalofficial/archsutra-ai/issues/52), [#54](https://github.com/shahvatsalofficial/archsutra-ai/issues/54), [#55](https://github.com/shahvatsalofficial/archsutra-ai/issues/55) | Issues still open. Related rules exist; the named fixtures are not what this table measures |
| [#56](https://github.com/shahvatsalofficial/archsutra-ai/issues/56), [#57](https://github.com/shahvatsalofficial/archsutra-ai/issues/57) | Accuracy study not extended |
| [#58](https://github.com/shahvatsalofficial/archsutra-ai/issues/58) Translate the README summary | Not done |

## Gaps that remain

- Real-repository speed in `docs/proof/realworld/` was not measured again on 0.8.1 or 0.8.2. The synthetic rows above are the current speed evidence.
- Rules added after the 52-repository study are not in that precision table. Recall on real code is not measured.
- macOS is not in CI. Scorecard floor stays 7.2. Gold is not claimed.
- `HEALTHCHECK NONE` still counts as a healthcheck instruction, so `AS-DK-005` stays quiet on it.
- Homebrew, Scoop, and winget manifests name this version and stay unsubmitted drafts.
- The shahvatsal.com ArchSutra page was not updated for 0.6.0 through 0.8.2.
- There is no 1,000-repository crawl, no hired audit, and no single executable.
