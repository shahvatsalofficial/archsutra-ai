# Comparison

<!-- summary: Honest overlap with other tools. Use them together. -->

| Tool | Best at | ArchSutra |
|---|---|---|
| Semgrep | Custom code rules, large rule ecosystem | Architecture map, skills, offline report |
| CodeQL | Deep semantic queries on supported languages | No query language; file:line heuristics |
| Trivy | Container and lockfile CVEs with a feed | `intel-sync` is optional and explicit |
| gitleaks | Secret history at scale | Secret checks plus redaction in the report |
| SonarQube | Quality gate server | No server; one HTML file |
| dependency-cruiser | Import rules you write | Built-in cycle and layer checks |

Measured numbers stay in [real-world evaluation](../handbook/14-real-world-evaluation.md). This table is not a bake-off score.
