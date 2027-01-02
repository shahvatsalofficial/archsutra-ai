# What are the limits of an ArchSutra audit?

<!-- summary: The audit uses heuristics. No findings does not mean no problems. A scan stops at fixed limits and says when it truncated the file list. On  -->

The audit uses heuristics. No findings does not mean no problems. A scan stops at fixed limits and says when it truncated the file list. On the synthetic benchmark, the case at the default limit scanned 5000 files and reported that it truncated. Speed on that page is a report from one machine. Recall on real code is not measured.

Updated 2027-01-01.

## Numbers

| Case | Files scanned | Truncated |
|---|---|---|
| small | 201 | no |
| medium | 1001 | no |
| at default limit | 5000 | yes |
| over limit (20k files, truncated) | 5000 | yes |

## Sources

- [Benchmarks](../proof/benchmarks.md)
