# State of architecture risk

This page is the method. It is not a finished study of 1,000 public repositories.

## What you can run

`archsutra study <directory>` audits up to 12 child folders on this machine and writes a CSV. It does not clone repositories and it does not open a socket.

## What was not run

A crawl of 1,000 public repositories was not run for this release. Publishing findings about other people's repositories needs a review for leaked secrets and a disclosure path. Do not point the tool at clones you do not have the right to scan.

## How a later study should work

1. Clone only repositories whose license allows the scan, into a directory you control.
2. Run `archsutra study` or one `archsutra audit` per repository with `--offline`.
3. Strip excerpts that still look like secrets before publishing the CSV.
4. Report counts, not exploit steps.
5. Keep the raw tree private.

The checked-in accuracy note is `docs/proof/accuracy-budget.json`. The older 52-repository review is `docs/handbook/14-real-world-evaluation.md`. Both say how small the labeled set is. Neither is a bake-off against Semgrep, CodeQL, Trivy, or gitleaks.
