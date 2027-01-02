# How does ArchSutra compare with other tools?

<!-- summary: Use the tools together. On the pinned copy of sindresorhus/is, Semgrep reported 3 findings that ArchSutra did not report. ArchSutra reported -->

Use the tools together. On the pinned copy of sindresorhus/is, Semgrep reported 3 findings that ArchSutra did not report. ArchSutra reported 1 finding that Semgrep did not report. Semgrep has a large rule registry and a pattern language. ArchSutra has a fixed catalog and no rule language. The comparison page shows rows where another tool found more.

Updated 2027-01-01.

## Numbers

| Target | Tool | Found by both | ArchSutra alone | Other tool alone |
|---|---|---|---|---|
| fixtures/brownfield-monolith | Semgrep | 5 | 4 | 0 |
| fixtures/brownfield-monolith | gitleaks | 0 | 9 | 0 |
| fixtures/brownfield-monolith | Trivy | 3 | 6 | 0 |
| fixtures/brownfield-monolith | dependency-cruiser | 0 | 9 | 0 |
| fixtures/clean-service | Semgrep | 0 | 0 | 0 |
| fixtures/clean-service | gitleaks | 0 | 0 | 0 |
| fixtures/clean-service | Trivy | 0 | 0 | 0 |
| fixtures/clean-service | dependency-cruiser | 0 | 0 | 0 |
| sindresorhus/is@ebf76d9 | Semgrep | 0 | 1 | 3 |
| sindresorhus/is@ebf76d9 | gitleaks | 0 | 1 | 0 |
| sindresorhus/is@ebf76d9 | Trivy | 0 | 1 | 0 |
| sindresorhus/is@ebf76d9 | dependency-cruiser | 0 | 1 | 0 |

## Sources

- [Comparison](../guides/comparison.md)
