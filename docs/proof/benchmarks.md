# Benchmarks

<!-- summary: Speed, memory, precision and fixture recall, written from committed data files with sample sizes and limits. -->

Written by `scripts/build-benchmarks.mjs` from the data files in this folder. Current package: `archsutra-ai@0.8.9`.

## Speed and memory on synthetic repositories

Measured on `archsutra-ai@0.8.1` on 2026-12-16: win32 10.0.26300, 14 CPU, 31 GB RAM, Node v24.15.0. Report only: no pull request fails on speed.

| Case | Files generated | Files scanned | Truncated | Time (ms) | Peak memory (MB) |
|---|---|---|---|---|---|
| small | 200 | 201 | no | 1861 | 72 |
| medium | 1000 | 1001 | no | 3692 | 106 |
| at default limit | 5000 | 5000 | yes | 31005 | 173 |
| over limit (20k files, truncated) | 20000 | 5000 | yes | 31987 | 243 |

## Precision on real repositories

A finding is valid when it is a real instance of its rule, and actionable when it is worth acting on.

| Batch | Date | Repositories | Labeled findings | Precision | 95% interval | Actionable | 95% interval |
|---|---|---|---|---|---|---|---|
| tuning | 2026-11-01 | 24 | 48 | 50% | 36% to 64% | 29% | 18% to 43% |
| holdout | 2026-11-01 | 14 | 29 | 69% | 51% to 83% | 34% | 20% to 53% |
| holdout2 | 2026-11-01 | 14 | 21 | 95% | 77% to 99% | 52% | 32% to 72% |

The first batch drove the fixes, so later batches, on repositories not used for tuning, are the better guide. One person labeled every finding. Method and per-rule numbers are in the [real-world evaluation](../handbook/14-real-world-evaluation.md).

## Labeled findings still reported

Of 64 findings labeled valid, 59 were still reported (92%), measured on 2026-11-01.

## Fixture recall

This is recall on committed fixtures with planted issues. It is **not** real-world recall.

| Measure | Result | Sample | 95% interval | Floor that blocks a pull request |
|---|---|---|---|---|
| Recall | 100% | 13 planted issues | 77% to 100% | 100% |
| Precision | 100% | 13 reported | 77% to 100% | 100% |

## Not measured

- Recall on real code: NOT_MEASURED.
- Speed on real repositories for the current version: NOT_MEASURED.
- macOS: NOT_MEASURED.
- Precision of rules added after the real-repository study: NOT_MEASURED.

## Limits

Synthetic files are uniform, so real repositories differ. A scan stops at fixed file, size and time limits and says when it did. Samples are small. The committed Scorecard floor is 7.6.
