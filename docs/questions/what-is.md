# What is ArchSutra AI?

<!-- summary: ArchSutra AI is an open-source architecture audit. It pairs portable Agent Skills for an AI coding assistant with a command-line tool that r -->

ArchSutra AI is an open-source architecture audit. It pairs portable Agent Skills for an AI coding assistant with a command-line tool that runs offline and cites a file and line for each finding. The command-line tool does not call a model. Skills use the model already inside the coding assistant. A clean report is not proof of safety.

Updated 2027-01-01.

## Numbers

| Case | Files scanned | Truncated |
|---|---|---|
| small | 201 | no |
| medium | 1001 | no |
| at default limit | 5000 | yes |
| over limit (20k files, truncated) | 5000 | yes |

## Sources

- [Getting started](../guides/getting-started.md)
