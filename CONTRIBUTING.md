# Contributing to ArchSutra AI

Thanks for helping. Attribution: the project was created by Vatsal Shah; every contributor is credited through git history and release notes.

## Setup

```bash
git clone https://github.com/shahvatsalofficial/archsutra-ai
cd archsutra-ai
npm ci
npm test
```

## Ground rules

1. The CLI stays deterministic, offline and read-only by default.
2. **Sign off every commit** (`git commit -s`): we use the [Developer Certificate of Origin](DCO.md). CI checks pull requests.
3. Every new audit rule needs: a seeded true-positive test, a false-positive test, a `caveats` text, and evidence with `file:line`. Validate it on real repositories when you can (see the [contributor guide](docs/handbook/10-contributor-guide.md) and [real-world evaluation](docs/handbook/14-real-world-evaluation.md)).
4. Never print secret values. Use `redact()`.
5. Do not claim host support you have not tested. Add a row to [docs/compatibility/smoke-tests/README.md](docs/compatibility/smoke-tests/README.md) with the exact host version and evidence.
6. Keep `SKILL.md` files concise (<500 lines); put detail in `references/`.
7. Do not commit real or realistic-looking secrets, even in tests. Build fixtures at runtime.
8. Do not add runtime dependencies without a maintainer decision (an ADR).
9. Claims about accuracy, security or compliance need evidence in the pull request.
10. Do not lower OpenSSF Scorecard. Keep Action SHA pins, Dependabot, SAST, signed releases, and `publish_results: true`. The job fails if a check drops below `docs/proof/scorecard-floor.json`. Raise that floor when a later public score is higher. Do not turn on required PR approvals (solo-maintainer lock-out).

## Add an agent specialization

Copy an existing file in `agents/` and follow the agent standard in the [contributor guide](docs/handbook/10-contributor-guide.md): trigger-style `description`, `model`, `color`, read-only `tools`, a second-person body, and the headings Purpose, When to invoke, Required inputs, Tools and policy, Process, Outputs, Quality criteria, Edge cases, Escalation. `archsutra verify .` enforces them.

## Add a host adapter

Add a `HostSpec` in `src/adapters.ts` with the documented paths, link the vendor docs, start as `experimental`, and add the host to the install roundtrip test.

## Report a false positive or a miss

Use the [false-positive template](https://github.com/shahvatsalofficial/archsutra-ai/issues/new?template=false_positive.md). Accepted reports become labeled examples and regression tests, with credit.

## Pull requests

Small, focused PRs. Run `npm test`, `npm run verify`, and for redaction or heuristic changes also `npm run mutation`. Pull requests also run the Checks workflow: Docker image build and scan, installers, gitleaks, and docs links plus axe. Describe what changed and how you verified it. Mutation score must stay at or above 70% on the ranges in `stryker.config.json`. Release candidates also run `npm run canary` (list + broken-rule self-check); a full 100-repo scan is `npm run canary:run`.

## Dependency updates

Dependabot opens them weekly. npm patch and minor updates merge by themselves once `ci-gate` is green (runtime dependencies: patch only). GitHub Actions patch and minor updates merge by themselves only with the GitHub App, when nothing but pinned `uses:` lines change and each commit matches its tag; Docker base images may change digest or patch version. Never by themselves: major versions, a new action or package, a deprecated package, or a change to `release.yml`, `auto-release.yml`, the auto-merge workflows or the ruleset files. A stuck one gets the `needs-human` label and one comment. You can merge, close or comment `@dependabot rebase` on any of them. To stop all automatic merging, set the repository variable `AUTOMERGE_ENABLED` to `false`.

## Manual path

Each command needs a signed-in `gh` with write access.

| To | Run |
|---|---|
| Merge a pull request | `npm run maintain -- merge <number>` |
| Close it | `npm run maintain -- close <number>` |
| Ask Dependabot to rebase it | `npm run maintain -- rebase <number>` |
| Revert a merged one | `npm run maintain -- revert <number>` |
| Stop auto-merge | `npm run maintain -- stop` |
| Restart auto-merge | `npm run maintain -- restart` |

A scheduled safety net checks the tip of `main`. If a bot commit turned it red, it opens an `Auto-merge stopped:` issue and a revert pull request (the pull request needs the GitHub App; without it that step is NOT_RUN). A person's commit is never reverted. When CI on the tip is green, the sweep starts `auto-release.yml`, because a bot merge starts no push workflow. No release is made unless CI is green for the tagged commit.

## Good first issues

See [docs/community/good-first-issues.md](docs/community/good-first-issues.md) and [add a rule in 30 minutes](docs/community/add-a-rule-in-30-minutes.md). Credit: [CONTRIBUTORS.md](CONTRIBUTORS.md).

## Delivery rules

`npm run check:delivery-rules` enforces these on every pull request. Write tasks and changes to the same list.

- No macOS runner in any workflow. CI is Windows and Linux.
- No human gate: 0 required approvals, no required code owner review or conversation resolution, no deployment environment on a required job.
- Request review from `vatsalshah-ai` (the `*` line of CODEOWNERS). Requested, not required.
- A required job runs no Lighthouse and no live URL or link check, and has `timeout-minutes` of 10 or less.
